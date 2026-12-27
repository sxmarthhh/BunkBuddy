-- BunkBuddy: open registration to verified Gmail accounts.
-- Run after the privacy upgrade (or the current setup.sql). Safe to reapply.
begin;
do $$
begin
 if to_regprocedure('public.buddy_v2(text,uuid,jsonb)') is null then
   raise exception 'Apply the BunkBuddy privacy upgrade first';
 end if;
 if to_regclass('buddy_private.suspensions') is null then
   create table buddy_private.suspensions (
     email text primary key check(email=lower(btrim(email))),
     user_id uuid references auth.users(id) on delete set null
   );
   -- Old revocations removed the membership row but left the profile.
   -- Only import those once. New Gmail profiles never need membership rows.
   insert into buddy_private.suspensions(email,user_id)
     select lower(u.email),u.id from auth.users u
     join buddy_private.profiles p on p.id=u.id
     left join buddy_private.members m on m.email=lower(u.email)
     where m.email is null and u.email is not null
     on conflict do nothing;
 end if;
end $$;
alter table buddy_private.suspensions enable row level security;
revoke all on buddy_private.suspensions from public,anon,authenticated;

-- Use the Google identity managed by Auth. Never trust editable user metadata,
-- a client-supplied email, or a matching suffix alone.
create or replace view buddy_private.verified_gmail as
 select u.id from auth.users u
 where u.email_confirmed_at is not null
   and lower(u.email) ~ '^[^@[:space:]]+@gmail[.]com$'
   and exists (
     select 1 from auth.identities i
     where i.user_id=u.id and i.provider='google'
       and lower(i.identity_data->>'email')=lower(u.email)
       and i.identity_data->>'email_verified'='true'
   );

-- Both the RPC and visible_to() use this same gate. Preserve existing members
-- and moderator roles. No automatic signup can assign a role.
create or replace view buddy_private.approved as
 select u.id,coalesce(m.moderator,false) as moderator,lower(u.email) as email
 from auth.users u
 left join buddy_private.members m on m.email=lower(u.email)
 where u.email_confirmed_at is not null
   and (u.banned_until is null or u.banned_until<now())
   and (m.email is not null or exists (
     select 1 from buddy_private.verified_gmail g where g.id=u.id
   ))
   and not exists (
     select 1 from buddy_private.suspensions s
     where s.email=lower(u.email) or s.user_id=u.id
   );
revoke all on buddy_private.verified_gmail,buddy_private.approved from public,anon,authenticated;

create or replace function public.buddy_v2(action text default 'read',target uuid default null,payload jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); admin_ok boolean; my_profile jsonb; other_profile jsonb; pair_id uuid; rel text;
 stamp_ms bigint:=floor(extract(epoch from clock_timestamp())*1000);
 result jsonb; val text:=payload#>>'{}'; subject_email text;
begin
 if me is null then raise exception 'Sign in first'; end if;
 select a.moderator into admin_ok from buddy_private.approved a where a.id=me;
 if action='delete' then
  update public.buddy_signal set revision=revision+1 where id in (
   select case when sender=me then recipient else sender end from buddy_private.links where me in(sender,recipient)
  );
  -- Deleting an account leaves a moderator suspension on the address.
  delete from buddy_private.members where email=(select lower(email) from auth.users where id=me and email_confirmed_at is not null);
  delete from auth.users where id=me;
  return 'true';
 end if;
 if admin_ok is null then
  if action='read' then
   return jsonb_build_object('allowed',false,'suspended',exists(
    select 1 from auth.users u join buddy_private.suspensions s
      on s.user_id=u.id or s.email=lower(u.email)
    where u.id=me and u.email_confirmed_at is not null
   ));
  end if;
  raise exception 'Account unavailable';
 end if;
 -- Incoming targets are public handles, except for the opaque report key on resolve.
 if target is not null and action <> 'resolve' then
  select p.id into target from buddy_private.profiles p where p.buddy_id=target;
  if target is null then raise exception 'Profile unavailable';end if;
 end if;
 select p.info into my_profile from buddy_private.profiles p where p.id=me;
 if action='profile' then
  if not buddy_private.valid_profile(payload) then raise exception 'Check your profile fields and photo size';end if;
  insert into buddy_private.profiles(id,info) values(me,payload-'id') on conflict(id) do update set info=excluded.info;
  insert into public.buddy_signal(id) values(me) on conflict do nothing;
  update public.buddy_signal set revision=revision+1 where id in (
   select case when sender=me then recipient else sender end from buddy_private.links where me in(sender,recipient)
  );
  if not (payload->>'visible')::boolean then
   delete from buddy_private.links where not accepted and me in(sender,recipient);
  end if;
  return 'true';
 end if;
 if my_profile is null then
  if action='read' then return '{"allowed":true,"me":null}'; end if;
  raise exception 'Create your profile first';
 end if;
 if action='read' then
  with people as materialized (
    select v.id,pr.buddy_id,v.relation,v.pair,buddy_private.card(v.info,v.relation='connected') card
    from buddy_private.visible_to(me) v join buddy_private.profiles pr on pr.id=v.id
  )
  select jsonb_build_object(
   'allowed',true,'admin',admin_ok,'me',my_profile||jsonb_build_object('id',me),
   'seen',(select seen from buddy_private.profiles where id=me),
   'people',coalesce((select jsonb_agg(card||jsonb_build_object('id',buddy_id)) from people),'[]'),
   'saved',coalesce((select jsonb_agg(people.buddy_id) from buddy_private.marks join people on people.id=other_id where owner_id=me and kind='save'),'[]'),
   'blocked',coalesce((select jsonb_agg(p.buddy_id) from buddy_private.marks m join buddy_private.profiles p on p.id=m.other_id where owner_id=me and kind='block'),'[]'),
   'links',coalesce((select jsonb_object_agg(buddy_id,relation) from people where relation is not null),'{}'),
   'events',coalesce((select jsonb_agg(jsonb_build_object('id',e.buddy_id,'text',e.note,'at',e.stamp) order by e.id desc) from
     (select ev.*,people.buddy_id from buddy_private.events ev join people on people.id=ev.other_id where owner_id=me order by ev.id desc limit 30) e),'[]'),
   'chats',coalesce((select jsonb_object_agg(p.buddy_id,(
    select coalesce(jsonb_agg(jsonb_build_object('text',n.body,'mine',n.author=me,'at',n.sent) order by n.id),'[]')
    from (select * from buddy_private.notes where pair=p.pair order by id desc limit 100) n
   )) from people p where p.relation='connected'),'{}'),
   'suspendedProfiles',case when admin_ok then coalesce((
     select jsonb_agg(distinct p.buddy_id)
     from buddy_private.suspensions s join auth.users u on u.id=s.user_id or lower(u.email)=s.email
     join buddy_private.profiles p on p.id=u.id
   ),'[]') else '[]' end,
   'reports',case when admin_ok then coalesce((select jsonb_agg(jsonb_build_object('key',r.id,'id',p.buddy_id,'reason',r.reason)) from buddy_private.reports r join buddy_private.profiles p on p.id=r.subject),'[]') else '[]' end
  ) into result;
  return result;
 end if;
 if action='seen' then
  update buddy_private.profiles set seen=stamp_ms where id=me;
 elsif action in ('suspend','revoke','restore','resolve') then
  if not admin_ok then raise exception 'Moderator only';end if;
  if action='resolve' then
   delete from buddy_private.reports where id=target;
  else
   if target is not null then
    select lower(u.email) into subject_email from auth.users u where u.id=target;
   else
    subject_email:=lower(btrim(val));
    select u.id into target from auth.users u where lower(u.email)=subject_email;
   end if;
   if action='restore' then
    delete from buddy_private.suspensions s where s.email=subject_email or s.user_id=target;
    if not found then raise exception 'No suspension found';end if;
   else
    if target is null or target=me or subject_email is null or exists(
     select 1 from buddy_private.members m where m.email=subject_email and m.moderator
    ) then raise exception 'Cannot suspend this account';end if;
    insert into buddy_private.suspensions(email,user_id) values(subject_email,target)
     on conflict(email) do nothing;
   end if;
   update public.buddy_signal set revision=revision+1 where id=target or id in (
     select case when sender=target then recipient else sender end from buddy_private.links where target in(sender,recipient)
   );
  end if;
 elsif action='unblock' then
  delete from buddy_private.marks where owner_id=me and other_id=target and kind='block';
 else
  if target is null or target=me then raise exception 'Choose another student';end if;
  -- Serialize changes for one pair, including concurrent requests and blocks.
  perform pg_advisory_xact_lock(hashtextextended(least(me,target)::text||greatest(me,target)::text,0));
  select v.relation,v.pair,v.info into rel,pair_id,other_profile from buddy_private.visible_to(me) v where v.id=target;
  if other_profile is null then raise exception 'Profile unavailable';end if;
  case action
   when 'save' then
    if payload='true'::jsonb then insert into buddy_private.marks values(me,target,'save') on conflict do nothing;
    else delete from buddy_private.marks where owner_id=me and other_id=target and kind='save'; end if;
   when 'request' then
    if rel is not null then raise exception 'A request already exists';end if;
    if not (my_profile->>'visible')::boolean then raise exception 'Make your profile visible to send requests';end if;
    if exists(select from jsonb_array_elements_text((my_profile->'hard')||(other_profile->'hard')) x(i)
      where my_profile->'prefs'->(i::int)<>other_profile->'prefs'->(i::int)) then raise exception 'Required preferences differ';end if;
    insert into buddy_private.links(sender,recipient) values(me,target);
    insert into buddy_private.events(owner_id,other_id,note,stamp) values(target,me,'sent you a connection request',stamp_ms);
   when 'accept' then
    update buddy_private.links set accepted=true where sender=target and recipient=me and not accepted;
    if not found then raise exception 'No incoming request'; end if;
    insert into buddy_private.events(owner_id,other_id,note,stamp) values(target,me,'accepted your request',stamp_ms);
   when 'message' then
    if rel is distinct from 'connected' then raise exception 'An accepted connection is required';end if;
    if val is null or length(btrim(val)) not between 1 and 1500 then raise exception 'Check message length';end if;
    insert into buddy_private.notes(pair,author,body,sent) values(pair_id,me,val,stamp_ms);
    insert into buddy_private.events(owner_id,other_id,note,stamp) values(target,me,'sent you a message',stamp_ms);
   when 'report' then
    if val is null or length(btrim(val)) not between 1 and 500 then raise exception 'Give a short reason';end if;
    insert into buddy_private.reports(reporter,subject,reason) values(me,target,val)
    on conflict(reporter,subject) do update set reason=excluded.reason;
   when 'block','disconnect' then
    if action='block' then
     insert into buddy_private.marks values(me,target,'block') on conflict do nothing;
     delete from buddy_private.marks where kind='save' and owner_id in(me,target) and other_id in(me,target);
    end if;
    delete from buddy_private.links where id=pair_id;
    delete from buddy_private.events where owner_id in(me,target) and other_id in(me,target);
   else raise exception 'Unknown action';
  end case;
  if action in ('message','request','accept','disconnect','block') then
   update public.buddy_signal set revision=revision+1 where id=target or (id=me and action in ('disconnect','block','accept'));
  end if;
 end if;
 return 'true';
end $$;
revoke all on function public.buddy_v2(text,uuid,jsonb) from public,anon;
grant execute on function public.buddy_v2(text,uuid,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;

select
 to_regclass('buddy_private.verified_gmail') is not null as gmail_ready,
 (select count(*) from buddy_private.verified_gmail) as verified_gmail_accounts,
 (select count(*) from buddy_private.members where moderator) as admins,
 (select count(*) from buddy_private.suspensions) as suspensions;
