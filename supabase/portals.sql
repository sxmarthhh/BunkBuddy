-- BunkBuddy 2.0. Run once after gmail.sql. Reapplying keeps all existing data.
begin;
do $$ begin
 if to_regclass('buddy_private.verified_gmail') is null then
  raise exception 'Apply the BunkBuddy Gmail update first';
 end if;
end $$;

-- A student has one account, up to two cards and one chat per pair.
-- info = {} denotes a student who has only created an apartment card.
alter table buddy_private.profiles add column if not exists apartment jsonb;
alter table buddy_private.profiles add column if not exists gallery jsonb not null default '[]';
alter table buddy_private.links add column if not exists origin text not null default 'hostel'
 check (origin in ('hostel','apartment'));
create table if not exists buddy_private.flat_saves(
 owner_id uuid references buddy_private.profiles on delete cascade,
 other_id uuid references buddy_private.profiles on delete cascade,
 primary key(owner_id,other_id), check(owner_id<>other_id)
);
alter table buddy_private.flat_saves enable row level security;
revoke all on buddy_private.flat_saves from public, anon, authenticated;

-- Reject common contact details, address fragments and links before any public text is saved.
create or replace function buddy_private.valid_flat(doc jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
declare f jsonb:=doc->'flat'; k text; common jsonb;
begin
 if jsonb_typeof(f) is distinct from 'object' or octet_length(doc::text)>100000 then return false;end if;
 common:=(doc-'flat')||'{"block":"Block 1","room":"Double sharing","listing":""}'::jsonb;
 if doc ?| array['block','room','listing'] or not buddy_private.valid_profile(common)
 or f-array['status','area','building','bhk','rent','budget','mates','furnishing','bedroom','move','wants',
             'deposit','brokerage','maintenance','electricity','wifi']::text[]<>'{}' then return false;end if;
 foreach k in array array['status','area','building','bhk','rent','budget','mates','furnishing','bedroom','move',
                          'wants','deposit','brokerage','maintenance','electricity','wifi'] loop
  if jsonb_typeof(f->k) is distinct from 'string' then return false;end if;
 end loop;
 if f->>'status' not in ('Have a flat','Looking together')
 or f->>'area' !~ '^[A-Za-z][A-Za-z .-]{1,47}$' or length(btrim(f->>'area'))<2
 or length(f->>'building')>80 or length(f->>'wants')>320
 or f->>'bhk' not in ('1 BHK','2 BHK','3 BHK','4 BHK','PG')
 or f->>'mates' !~ '^[1-6]$'
 or f->>'furnishing' not in ('Fully furnished','Semi-furnished','Unfurnished','Flexible')
 or f->>'bedroom' not in ('Private','Shared','Either')
 or f->>'move' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
 or (f->>'move')::date not between date '2000-01-01' and date '2100-12-31'
 or (f->>'wants') ~ '[^A-Za-z0-9 .,!?''()&/+-]'
 or length(regexp_replace(f->>'wants','[^0-9]','','g'))>2
 or concat(f->>'area',' ',f->>'wants') ~* '(www[.]|https?[:/]|[[:alnum:]][.][a-z]{2,}|\m(insta(gram)?|telegram|whats[ ]?app|snapchat|gmail|email|phone|contact me|my name|address|house no|flat no|room no)\M)'
 then return false;end if;
 foreach k in array array['rent','budget','deposit','brokerage','maintenance','electricity','wifi'] loop
   if f->>k<>'' and f->>k !~ '^(0|[1-9][0-9]{0,6})$' then return false;end if;
 end loop;
 if f->>'status'='Have a flat' then
  return f->>'rent' ~ '^[1-9][0-9]{0,6}$';
 end if;
 return f->>'budget' ~ '^[1-9][0-9]{0,6}$' and f->>'rent'='' and f->>'building'='';
exception when invalid_datetime_format or datetime_field_overflow then return false;
end $$;

-- Only explicitly public fields can appear on an anonymous card.
create or replace function buddy_private.portal_card(doc jsonb,connected boolean)
returns jsonb language sql immutable set search_path='' as $$
 select case when doc ? 'flat' then
   (buddy_private.card(doc,connected)-'block'-'room'-'listing'-'vacancy') ||
   jsonb_build_object('flat',case when connected then doc->'flat' else
      (select jsonb_object_agg(key,value) from jsonb_each(doc->'flat')
       where key in ('status','area','bhk','rent','budget','mates','furnishing','bedroom','move','wants',
                     'deposit','brokerage','maintenance','electricity','wifi')) end)
 else buddy_private.card(doc,connected) end
$$;

-- Shared inbox. Each relationship only reveals the profile from its original portal.
create or replace function buddy_private.portal_people(viewer uuid,selected text)
returns table(id uuid,info jsonb,relation text,pair uuid,source text)
language sql stable set search_path='' as $$
 select p.id,c.doc,
 case when l.accepted then 'connected' when l.sender=viewer then 'outgoing' when l.recipient=viewer then 'incoming' end,
 l.id,coalesce(l.origin,selected)
 from buddy_private.profiles p join buddy_private.approved a on a.id=p.id
 left join buddy_private.links l on (l.sender=viewer and l.recipient=p.id) or (l.recipient=viewer and l.sender=p.id)
 cross join lateral (select case when coalesce(l.origin,selected)='apartment' then p.apartment else p.info end doc) c
 where p.id<>viewer and c.doc ? 'prefs' and ((c.doc->>'visible')::boolean or l.accepted)
 and not exists(select from buddy_private.marks b where b.kind='block' and
 ((b.owner_id=viewer and b.other_id=p.id) or (b.owner_id=p.id and b.other_id=viewer)))
$$;
revoke all on all functions in schema buddy_private from public,anon,authenticated;

create or replace function public.buddy_v3(action text default 'read',target uuid default null,payload jsonb default null,portal text default 'hostel')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); admin_ok boolean; my_profile jsonb; other_profile jsonb; pair_id uuid; rel text;
 stamp_ms bigint:=floor(extract(epoch from clock_timestamp())*1000);
 result jsonb; val text:=payload#>>'{}'; subject_email text; origin_mode text; photos jsonb; seed jsonb;
begin
 if portal is null or portal not in ('hostel','apartment') then raise exception 'Unknown portal';end if;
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
 select case when portal='apartment' then p.apartment else nullif(p.info,'{}') end,
        case when portal='apartment' then p.info else p.apartment end
 into my_profile,seed from buddy_private.profiles p where p.id=me;
 if action='profile' then
  if portal='apartment' then
   photos:=payload->'gallery';
   payload:=payload-'gallery'-'id';
   if not buddy_private.valid_flat(payload) then raise exception 'Check the apartment fields. Remove contact details and addresses from public text.';end if;
   if payload->'flat'->>'status'='Looking together' then photos:='[]'; end if;
   if photos is not null then
    if jsonb_typeof(photos)<>'array' or jsonb_array_length(photos)>3 or exists(
      select 1 from jsonb_array_elements_text(photos) as g(img)
      where img is null or length(img)>120000 or img !~ '^data:image/jpeg;base64,/9j/[A-Za-z0-9+/]+=*$'
    ) then raise exception 'Use up to three compressed room photos';end if;
   end if;
   insert into buddy_private.profiles(id,info,apartment,gallery)
    values(me,'{}',payload,coalesce(photos,'[]')) on conflict(id) do update
    set apartment=excluded.apartment,gallery=coalesce(photos,buddy_private.profiles.gallery);
  else
   if not buddy_private.valid_profile(payload) then raise exception 'Check your profile fields and photo size';end if;
   insert into buddy_private.profiles(id,info) values(me,payload-'id') on conflict(id) do update set info=excluded.info;
  end if;
  insert into public.buddy_signal(id) values(me) on conflict do nothing;
  update public.buddy_signal set revision=revision+1 where id in (
   select case when sender=me then recipient else sender end from buddy_private.links where me in(sender,recipient)
  );
  if not (payload->>'visible')::boolean then
   delete from buddy_private.links where not accepted and origin=portal and me in(sender,recipient);
  end if;
  return 'true';
 end if;
 if my_profile is null then
  if action='read' then
   return jsonb_build_object('allowed',true,'me',null,'seed',(
    select jsonb_object_agg(key,value) from jsonb_each(seed) where key in
     ('name','branch','year','gender','photo','prefs','hard','bio')
   ));
  end if;
  raise exception 'Create your profile first';
 end if;
 if action='read' then
  with people as materialized (
    select v.id,pr.buddy_id,v.relation,v.pair,v.source,buddy_private.portal_card(v.info,v.relation='connected') card
    from buddy_private.portal_people(me,portal) v join buddy_private.profiles pr on pr.id=v.id
  )
  select jsonb_build_object(
   'allowed',true,'admin',admin_ok,'me',my_profile||jsonb_build_object('id',me),
   'seen',(select seen from buddy_private.profiles where id=me),
   'people',coalesce((select jsonb_agg(card||jsonb_build_object('id',buddy_id,'portal',source)) from people),'[]'),
   'saved',coalesce((select jsonb_agg(people.buddy_id) from people where source=portal and
    case when portal='apartment' then exists(select 1 from buddy_private.flat_saves where owner_id=me and other_id=people.id)
    else exists(select 1 from buddy_private.marks where owner_id=me and other_id=people.id and kind='save') end),'[]'),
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
 if action='gallery' then
  if target is null then
   if portal<>'apartment' then raise exception 'Choose apartment';end if;
   target:=me;
  elsif not exists(select from buddy_private.portal_people(me,portal) v where v.id=target and v.relation='connected' and v.source='apartment') then
   raise exception 'Apartment connection required';
  end if;
  return (select gallery from buddy_private.profiles where id=target);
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
  select v.relation,v.pair,v.info,v.source into rel,pair_id,other_profile,origin_mode from buddy_private.portal_people(me,portal) v where v.id=target;
  if other_profile is null then raise exception 'Profile unavailable';end if;
  if action in ('request','save') and origin_mode<>portal then raise exception 'Switch portals first';end if;
  case action
   when 'save' then
    if portal='apartment' then
     if payload='true'::jsonb then insert into buddy_private.flat_saves values(me,target) on conflict do nothing;
     else delete from buddy_private.flat_saves where owner_id=me and other_id=target;end if;
    elsif payload='true'::jsonb then insert into buddy_private.marks values(me,target,'save') on conflict do nothing;
    else delete from buddy_private.marks where owner_id=me and other_id=target and kind='save'; end if;
   when 'request' then
    if rel is not null then raise exception 'A request already exists';end if;
    if not (my_profile->>'visible')::boolean then raise exception 'Make your profile visible to send requests';end if;
    if exists(select from jsonb_array_elements_text((my_profile->'hard')||(other_profile->'hard')) x(i)
      where my_profile->'prefs'->(i::int)<>other_profile->'prefs'->(i::int)) then raise exception 'Required preferences differ';end if;
    insert into buddy_private.links(sender,recipient,origin) values(me,target,portal);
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
     delete from buddy_private.flat_saves where owner_id in(me,target) and other_id in(me,target);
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
-- Retire legacy clients that do not understand apartment-only profiles.
revoke all on function public.buddy_v2(text,uuid,jsonb) from public,anon,authenticated;
revoke all on function public.buddy_v3(text,uuid,jsonb,text) from public,anon;
grant execute on function public.buddy_v3(text,uuid,jsonb,text) to authenticated;
notify pgrst,'reload schema';
commit;
select has_function_privilege('authenticated','public.buddy_v3(text,uuid,jsonb,text)','execute') as portals_ready,
 not has_function_privilege('authenticated','public.buddy_v2(text,uuid,jsonb)','execute') as old_api_locked,
 (select count(*) from buddy_private.members where moderator) as admins,
 (select count(*) from buddy_private.profiles where info ? 'prefs') as hostel_profiles,
 (select count(*) from buddy_private.profiles where apartment is not null) as apartment_profiles;
