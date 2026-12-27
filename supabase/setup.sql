-- Run once in a new, dedicated Supabase project using the SQL editor.
begin;
create schema buddy_private;
revoke all on schema buddy_private from public, anon, authenticated;
create table buddy_private.members (
 email text primary key check (email=lower(btrim(email))),
 moderator boolean not null default false
);
create table buddy_private.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 info jsonb not null, seen bigint not null default 0
);
create table buddy_private.links (
 sender uuid references buddy_private.profiles on delete cascade not null,
 recipient uuid references buddy_private.profiles on delete cascade not null,
 accepted boolean default false not null,
 id uuid primary key default gen_random_uuid(), check(sender<>recipient)
);
create unique index one_pair on buddy_private.links(least(sender,recipient),greatest(sender,recipient));
create table buddy_private.notes (
 id bigint generated always as identity primary key,
 pair uuid references buddy_private.links on delete cascade not null,
 author uuid not null, body text not null, sent bigint not null
);
create index chat_order on buddy_private.notes(pair,id desc);
create table buddy_private.marks (
 owner_id uuid references buddy_private.profiles on delete cascade,
 other_id uuid references buddy_private.profiles on delete cascade,
 kind text check(kind in ('block','save')),
 primary key(owner_id,other_id,kind), check(owner_id<>other_id)
);
create table buddy_private.reports (
 id uuid primary key default gen_random_uuid(),
 reporter uuid references buddy_private.profiles on delete cascade not null,
 subject uuid references buddy_private.profiles on delete cascade not null,
 reason text not null, unique(reporter,subject)
);
create table buddy_private.events (
 id bigint generated always as identity primary key,
 owner_id uuid references buddy_private.profiles on delete cascade not null,
 other_id uuid references buddy_private.profiles on delete cascade not null,
 note text not null, stamp bigint not null
);
create index user_events on buddy_private.events(owner_id,id desc);

-- Payload-free per-user signals. Only the owner can subscribe to a row.
create table public.buddy_signal (
 id uuid primary key references buddy_private.profiles on delete cascade,
 revision bigint not null default 0
);
alter table public.buddy_signal enable row level security;
revoke all on public.buddy_signal from public,anon,authenticated;
grant select on public.buddy_signal to authenticated;
create policy own_signal on public.buddy_signal for select to authenticated using (id=(select auth.uid()));
do $$ begin
 if exists(select from pg_publication where pubname='supabase_realtime') then
  alter publication supabase_realtime add table public.buddy_signal;
 end if;
end $$;

create view buddy_private.approved as
 select u.id,m.moderator,m.email from auth.users u join buddy_private.members m on m.email=lower(u.email)
 where u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<now());
create function buddy_private.visible_to(viewer uuid)
returns table(id uuid,info jsonb,relation text,pair uuid)
language sql stable set search_path='' as $$
 select p.id,p.info,
 case when l.accepted then 'connected' when l.sender=viewer then 'outgoing' when l.recipient=viewer then 'incoming' end,l.id
 from buddy_private.profiles p join buddy_private.approved a on a.id=p.id
 left join buddy_private.links l on (l.sender=viewer and l.recipient=p.id) or (l.recipient=viewer and l.sender=p.id)
 where p.id<>viewer and ((p.info->>'visible')::boolean or l.accepted)
 and not exists(select from buddy_private.marks b where b.kind='block' and
 ((b.owner_id=viewer and b.other_id=p.id) or (b.owner_id=p.id and b.other_id=viewer)))
$$;

-- Never use the Auth user ID as a public profile handle.
alter table buddy_private.profiles add column if not exists buddy_id uuid not null default gen_random_uuid();
create unique index if not exists buddy_handle on buddy_private.profiles(buddy_id);
alter table buddy_private.members enable row level security;
alter table buddy_private.profiles enable row level security;
alter table buddy_private.links enable row level security;
alter table buddy_private.notes enable row level security;
alter table buddy_private.marks enable row level security;
alter table buddy_private.reports enable row level security;
alter table buddy_private.events enable row level security;

-- The original client API returned full profiles. Retire its permissions even for old clients.
do $$ begin
 if to_regprocedure('public.buddy(text,uuid,jsonb)') is not null then
  revoke all on function public.buddy(text,uuid,jsonb) from public, anon, authenticated;
 end if;
end $$;

create or replace function buddy_private.valid_profile(doc jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare k text; limits integer[]:=array[2,2,1,2,2,4,2,2,2,1]; i integer;
begin
 if doc is null or jsonb_typeof(doc)<>'object' or octet_length(doc::text)>95000
 or doc-array['name','branch','gender','year','block','room','bio','listing','photo','prefs','hard','visible','id','shareBranch']::text[]<>'{}' then return false; end if;
 foreach k in array array['name','branch','gender','year','block','room','bio','listing','photo'] loop
  if jsonb_typeof(doc->k) is distinct from 'string' then return false; end if;
 end loop;
 if length(btrim(doc->>'name')) not between 1 and 40 or length(btrim(doc->>'branch')) not between 1 and 24
 or length(doc->>'bio')>360 or length(doc->>'listing')>240
 or (doc->>'photo'<>'' and doc->>'photo'!~'^data:image/jpeg;base64,[a-zA-Z0-9+/]+=*$')
 or doc->>'gender' not in ('Man','Woman','Non-binary','Undisclosed')
 or doc->>'year' not in ('1st year','2nd year','3rd year','4th year','5th year','Postgrad')
 or doc->>'block'!~'^Block ([1-9]|1[0-9]|2[0-4])$'
 or doc->>'room' not in ('Double sharing','Triple sharing','Four sharing')
 or (doc ? 'shareBranch' and jsonb_typeof(doc->'shareBranch') is distinct from 'boolean')
 or jsonb_typeof(doc->'visible') is distinct from 'boolean'
 or jsonb_typeof(doc->'prefs') is distinct from 'array'
 or jsonb_typeof(doc->'hard') is distinct from 'array'
 then return false; end if;
 if jsonb_array_length(doc->'prefs')<>10 or jsonb_array_length(doc->'hard')>10 then return false; end if;
 for i in 0..9 loop
  if jsonb_typeof(doc->'prefs'->i)<>'number' or doc->'prefs'->>i !~ '^[0-4]$'
    or (doc->'prefs'->>i)::int>limits[i+1] then return false;end if;
 end loop;
 return not exists(select from jsonb_array_elements(doc->'hard') h where h::text !~ '^[0-9]$');
end $$;

-- Only typed preferences and constrained categories can appear before acceptance.
-- Explicit allowlists keep future profile fields private by default.
create or replace function buddy_private.card(doc jsonb, connected boolean)
returns jsonb language sql immutable set search_path='' as $$
 select jsonb_build_object(
  'year',doc->'year','gender',doc->'gender','block',doc->'block','room',doc->'room',
  'prefs',doc->'prefs','hard',doc->'hard','vacancy',length(btrim(doc->>'listing'))>0
 ) || case when connected is true then jsonb_build_object(
    'name',doc->'name','photo',doc->'photo','bio',doc->'bio',
    'branch',doc->'branch','listing',doc->'listing'
 ) when doc->'shareBranch'='true'::jsonb and doc->>'branch' in
 ('CSE','IT','ECE','EEE','CCE','Mech','Civil','Biotech','Chemical','Aero','Data Science','AI & ML')
 then jsonb_build_object('branch',doc->'branch','shareBranch',true) else '{}'::jsonb end
$$;

create or replace function public.buddy_v2(action text default 'read',target uuid default null,payload jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); admin_ok boolean; my_profile jsonb; other_profile jsonb; pair_id uuid; rel text;
 stamp_ms bigint:=floor(extract(epoch from clock_timestamp())*1000);
 result jsonb; val text:=payload#>>'{}'; address text;
begin
 if me is null then raise exception 'Sign in first'; end if;
 select a.moderator,a.email into admin_ok,address from buddy_private.approved a where a.id=me;
 -- Incoming targets are public handles, except for the opaque report key on resolve.
 if target is not null and action <> 'resolve' then
  select p.id into target from buddy_private.profiles p where p.buddy_id=target;
  if target is null then raise exception 'Profile unavailable';end if;
 end if;
 if action='delete' then
  update public.buddy_signal set revision=revision+1 where id in (
   select case when sender=me then recipient else sender end from buddy_private.links where me in(sender,recipient)
  );
  delete from buddy_private.members where email=address;
  delete from auth.users where id=me;
  return 'true';
 end if;
 if admin_ok is null then
  if action='read' then return '{"allowed":false}'; end if;
  raise exception 'Campus approval required';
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
   'reports',case when admin_ok then coalesce((select jsonb_agg(jsonb_build_object('key',r.id,'id',p.buddy_id,'reason',r.reason)) from buddy_private.reports r join buddy_private.profiles p on p.id=r.subject),'[]') else '[]' end
  ) into result;
  return result;
 end if;
 if action='seen' then
  update buddy_private.profiles set seen=stamp_ms where id=me;
 elsif action in ('approve','revoke','resolve') then
  if not admin_ok then raise exception 'Moderator only';end if;
  if action='approve' then
   if val is null or length(val)>254 or val !~ '^[^ @]+@[^ @]+[.][^ @]+$' then raise exception 'Enter the full verified email';end if;
   insert into buddy_private.members(email) values(lower(btrim(val))) on conflict do nothing;
  elsif action='revoke' then
   if val is not null then
    select a.id into target from buddy_private.approved a where a.email=val;
   end if;
   delete from buddy_private.members m where not m.moderator and m.email=coalesce(val,(select a.email from buddy_private.approved a where a.id=target));
   if not found then raise exception 'Cannot revoke this account';end if;
   update public.buddy_signal set revision=revision+1 where id=target or id in (
     select case when sender=target then recipient else sender end from buddy_private.links where target in(sender,recipient)
   );
  else delete from buddy_private.reports where id=target;end if;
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
revoke all on all tables in schema buddy_private from public,anon,authenticated;
revoke all on all functions in schema buddy_private from public,anon,authenticated;
revoke all on function public.buddy_v2(text,uuid,jsonb) from public,anon;
grant execute on function public.buddy_v2(text,uuid,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;

select
 has_function_privilege('authenticated','public.buddy_v2(text,uuid,jsonb)','execute') as privacy_ready,
 not coalesce(has_function_privilege('authenticated',to_regprocedure('public.buddy(text,uuid,jsonb)'),'execute'),false) as old_api_locked,
 (select count(*) from buddy_private.members where moderator) as admins;
