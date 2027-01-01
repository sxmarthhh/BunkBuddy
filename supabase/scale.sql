-- BunkBuddy 2.1. Run after portals.sql in a dedicated Supabase project.
-- The app also supports v3 while this transaction is pending. Reload old tabs afterwards.
begin;
do $$begin
 if to_regprocedure('public.buddy_v3(text,uuid,jsonb,text)') is null then raise exception 'Apply portals.sql first';end if;
end$$;
create index if not exists bb_sender on buddy_private.links(sender,recipient);
create index if not exists bb_recipient on buddy_private.links(recipient,sender);
create index if not exists bb_mark_reverse on buddy_private.marks(other_id,owner_id,kind);
create index if not exists bb_suspension_user on buddy_private.suspensions(user_id);
create index if not exists bb_reports_subject on buddy_private.reports(subject);
create index if not exists bb_flat_other on buddy_private.flat_saves(other_id);

-- Precompute only anonymous fields on profile changes. Authorization is still checked at read time.
create table if not exists buddy_private.directory(
 person uuid references buddy_private.profiles on delete cascade,
 mode text not null, handle uuid not null, visible boolean not null,
 card jsonb not null, prefs int[] not null, required int[] not null, terms text not null,
 nickname text not null, primary key(person,mode)
);
create index if not exists bb_mode on buddy_private.directory(mode,person) where visible;
alter table buddy_private.directory enable row level security;
create or replace function buddy_private.index_card(who uuid,h uuid,mode_name text,doc jsonb)
returns void language plpgsql set search_path='' as $$
declare c jsonb; alias_name text;begin
 if doc is null or not doc ? 'prefs' then
  delete from buddy_private.directory where person=who and mode=mode_name;return;
 end if;
 c:=buddy_private.portal_card(doc,false);
 alias_name:=(array['Panda','Fox','Koala','Bunny','Cat','Bear'])[1+get_byte(uuid_send(h),0)%6]||' #'||upper(substr(h::text,3,5));
 insert into buddy_private.directory values(who,mode_name,h,(doc->>'visible')::boolean,c,
 array(select x::int from jsonb_array_elements_text(doc->'prefs') x),
 array(select x::int from jsonb_array_elements_text(doc->'hard') x),
 lower(concat_ws(' ',c->>'branch',alias_name,c->>'block',c->>'year',c->>'gender',c#>>'{flat,area}',c#>>'{flat,wants}',c#>>'{flat,bhk}',c#>>'{flat,status}')),alias_name)
 on conflict(person,mode) do update set handle=excluded.handle,visible=excluded.visible,card=excluded.card,
 prefs=excluded.prefs,required=excluded.required,terms=excluded.terms,nickname=excluded.nickname;
end$$;
create or replace function buddy_private.index_profile() returns trigger language plpgsql set search_path='' as $$
begin
 perform buddy_private.index_card(new.id,new.buddy_id,'hostel',new.info);
 perform buddy_private.index_card(new.id,new.buddy_id,'apartment',new.apartment);
 return new;
end$$;
drop trigger if exists bb_index_profile on buddy_private.profiles;
create trigger bb_index_profile after insert or update of info,apartment,buddy_id on buddy_private.profiles
 for each row execute function buddy_private.index_profile();
do $$declare p record;begin
 for p in select * from buddy_private.profiles loop
  perform buddy_private.index_card(p.id,p.buddy_id,'hostel',p.info);
  perform buddy_private.index_card(p.id,p.buddy_id,'apartment',p.apartment);
 end loop;
end$$;

-- Double all weights to represent half-points exactly, then round once.
create or replace function buddy_private.match_score(a int[],b int[]) returns int
language sql immutable parallel safe as $$
 select (201-15*abs(a[1]-b[1])-15*abs(a[2]-b[2])-30*(a[3]<>b[3])::int
 -10*abs(a[4]-b[4])-20*(a[5]<>b[5])::int-5*abs(a[6]-b[6])-10*abs(a[7]-b[7])
 -5*abs(a[8]-b[8])-5*abs(a[9]-b[9])-10*(a[10]<>b[10])::int)/2
$$;

create or replace function buddy_private.matches(viewer uuid,mode_name text,options jsonb)
returns jsonb language plpgsql stable set search_path='' as $$
declare
 section text:=coalesce(options->>'section','Discover'); sort_key text:=options->>'sort';
 f jsonb:=coalesce(options->'filters','{}'); q text:=lower(btrim(coalesce(options->>'q','')));
 skip_count int:=least(100000,greatest(0,(options->>'offset')::int));
 mine int[]; hard int[]; result jsonb; group_size text:=options->>'size';
begin
 if section not in ('Discover','Saved','Hostels','Group') or (section='Hostels' and mode_name<>'hostel')
 or length(q)>100 or jsonb_typeof(f)<>'object' then raise exception 'Invalid search';end if;
 select prefs,required into mine,hard from buddy_private.directory where person=viewer and mode=mode_name;
 if mine is null then raise exception 'Create your profile first';end if;
 with relations as materialized (
  select case when sender=viewer then recipient else sender end other,origin,accepted,sender=viewer outgoing
  from buddy_private.links where sender=viewer or recipient=viewer
 ), excluded_ids as (
  select other_id as id from buddy_private.marks where kind='block' and owner_id=viewer
  union all select owner_id from buddy_private.marks where kind='block' and other_id=viewer
 ), allowed as materialized (
  select d.*,d.card->'flat' as flat from buddy_private.directory d
  join buddy_private.approved a on a.id=d.person left join relations l on l.other=d.person
  where d.mode=mode_name and d.person<>viewer and (d.visible or l.accepted)
   and (l.origin is null or l.origin=mode_name)
   and not exists(select from excluded_ids x where x.id=d.person)
   and case section
    when 'Discover' then l.origin is null or (l.outgoing and not l.accepted)
    when 'Hostels' then (d.card->>'vacancy')::boolean
    when 'Group' then case when mode_name='hostel' then d.card->>'room'=case group_size when '3' then 'Triple sharing' else 'Four sharing' end
     else (d.card#>>'{flat,mates}')::int=group_size::int-1 end
    when 'Saved' then case when mode_name='apartment' then exists(select from buddy_private.flat_saves s where s.owner_id=viewer and s.other_id=d.person)
     else exists(select from buddy_private.marks m where m.owner_id=viewer and m.other_id=d.person and kind='save') end
   end
   and (section='Saved' or (cardinality(hard)=0 and cardinality(d.required)=0)
     or not exists(select from unnest(hard||d.required) k where mine[k+1]<>d.prefs[k+1]))
 ), ranked as materialized (
  select handle,card,nickname,buddy_private.match_score(mine,prefs) points,
   coalesce(nullif(flat->>'rent',''),nullif(flat->>'budget',''))::int price
  from allowed where (q='' or strpos(terms,q)>0)
   and (f='{}' or not exists(select from jsonb_each_text(f) x(k,v) where v<>'' and
    case when k='min' then buddy_private.match_score(mine,prefs)<v::int
     when k='low' then coalesce(nullif(flat->>'rent',''),flat->>'budget')::int<v::int
     when k='high' then coalesce(nullif(flat->>'rent',''),flat->>'budget')::int>v::int
     when k='move' then flat->>'move'>v
     when k ~ '^[0-9]$' then prefs[k::int+1]::text<>v
     else coalesce(card->>k,flat->>k,'')<>v end))
 ), slice as (
  select * from ranked order by
   case when sort_key='Alias A–Z' then nickname end,
   case when sort_key='Lowest rent' then price end,
   case when sort_key='Move-in date' then card#>>'{flat,move}' end,
   case when sort_key='Hostel block' then split_part(card->>'block',' ',2)::int end,
   points desc,handle
  limit case when section='Group' then 24 else 20 end offset skip_count
 )
 select jsonb_build_object('total',(select count(*) from ranked),
 'areas',case when mode_name='apartment' and skip_count=0 then (select jsonb_agg(distinct flat->>'area') from allowed) end,
 'people',coalesce((select jsonb_agg(card||jsonb_build_object('id',handle,'points',points)) from slice),'[]'))
 into result;
 return result;
end$$;

-- Fixed windows per account and operation group. Row locking makes simultaneous writes atomic.
create table if not exists buddy_private.usage_windows(
 person uuid references auth.users on delete cascade,kind text,start_at timestamptz not null,n int not null,primary key(person,kind));
alter table buddy_private.usage_windows enable row level security;
create or replace function buddy_private.charge(who uuid,kind_name text,cap int) returns void
language plpgsql set search_path='' as $$
declare stamp timestamptz:=date_trunc('minute',clock_timestamp());amount int;begin
 insert into buddy_private.usage_windows as w values(who,kind_name,stamp,1)
 on conflict(person,kind) do update set start_at=stamp,n=case when w.start_at=stamp then w.n+1 else 1 end
 returning n into amount;
 if amount>cap then raise exception 'Too many actions. Wait a minute and try again.';end if;
end$$;

-- Track non-chat changes separately, so chat activity never requires a directory refresh.
alter table public.buddy_signal add column if not exists state_revision bigint not null default 0;
create or replace function buddy_private.signal_kind() returns trigger language plpgsql set search_path='' as $$
begin
 if current_setting('buddy.sending',true) is distinct from 'yes' then new.state_revision:=old.state_revision+1; end if;
 return new;
end$$;
drop trigger if exists bb_signal_kind on public.buddy_signal;
create trigger bb_signal_kind before update of revision on public.buddy_signal for each row execute function buddy_private.signal_kind();

-- Private, immutable JPEG objects. A reservation is tied to an authenticated owner and portal.
-- Slot 0 is a portrait, slots 1..3 are apartment photos. Null slots are invisible to contacts.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('bunkbuddy-media','bunkbuddy-media',false,90000,array['image/jpeg'])
 on conflict(id) do nothing;
do $$begin
 if not exists(select from storage.buckets where id='bunkbuddy-media' and public is false
  and file_size_limit=90000 and allowed_mime_types=array['image/jpeg']) then
  raise exception 'Unexpected bucket settings. Check bunkbuddy-media before continuing.';
 end if;
end$$;
create table if not exists buddy_private.media(
 path text primary key, person uuid not null references auth.users on delete cascade,mode text not null,
 slot int check(slot between 0 and 3),created timestamptz default now() not null, unique(person,mode,slot));
alter table buddy_private.media enable row level security;

create or replace function buddy_private.media_permission(object_path text,op text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from buddy_private.media m where m.path=object_path and case
 when m.person=auth.uid() then op in ('read','delete') or (op='insert' and m.slot is null and m.created>now()-interval '15 minutes'
  and exists(select from buddy_private.approved where id=m.person))
 when op='read' and m.slot is not null then
   exists(select from buddy_private.approved where id=auth.uid()) and
   exists(select from buddy_private.portal_people(auth.uid(),m.mode) p
    where p.id=m.person and p.source=m.mode and p.relation='connected')
 else false end)
$$;
drop policy if exists bb_put on storage.objects;
drop policy if exists bb_get on storage.objects;
drop policy if exists bb_remove on storage.objects;
create policy bb_put on storage.objects for insert to authenticated with check
 (bucket_id='bunkbuddy-media' and buddy_private.media_permission(name,'insert'));
create policy bb_get on storage.objects for select to authenticated using
 (bucket_id='bunkbuddy-media' and (owner_id=auth.uid()::text or
  (storage.allow_only_operation('storage.object.get_authenticated') and buddy_private.media_permission(name,'read'))));
create policy bb_remove on storage.objects for delete to authenticated using
 (bucket_id='bunkbuddy-media' and owner_id=auth.uid()::text);

create or replace function buddy_private.attach(who uuid,mode_name text,position_no int,object_path text)
returns void language plpgsql set search_path='' as $$
begin
 if object_path='' then return;end if;
 update buddy_private.media m set slot=position_no where m.person=who and m.path=object_path and m.mode=mode_name and m.slot is null
 and exists(select from storage.objects o where o.bucket_id='bunkbuddy-media' and o.name=m.path and o.owner_id=who::text);
 if not found then raise exception 'Photo is not available. Upload it again.';end if;
end$$;

-- Return only direct relationships. Conversation previews are short and histories are read on demand.
create or replace function buddy_private.inbox(viewer uuid,mode_name text,activity_only boolean)
returns jsonb language sql stable set search_path='' as $$
 with peers as materialized (
  select v.*,pr.buddy_id h from buddy_private.links l
  join buddy_private.profiles pr on pr.id=case when l.sender=viewer then l.recipient else l.sender end
  join buddy_private.portal_people(viewer,mode_name) v on v.id=pr.id
  where viewer in(l.sender,l.recipient)
 )
 select jsonb_build_object(
 'events',coalesce((select jsonb_agg(jsonb_build_object('id',e.h,'text',e.note,'at',e.stamp) order by e.id desc) from
  (select ev.*,p.h from buddy_private.events ev join peers p on p.id=ev.other_id where owner_id=viewer order by ev.id desc limit 30) e),'[]'),
 'chats',coalesce((select jsonb_object_agg(p.h,(
  select jsonb_build_array(jsonb_build_object('id',n.id::text,'text',left(n.body,90),'at',n.sent,'mine',n.author=viewer))
  from buddy_private.notes n where n.pair=p.pair order by n.id desc limit 1))
  from peers p where p.relation='connected'),'{}'))
 || case when activity_only then '{}'::jsonb else jsonb_build_object(
 'links',coalesce((select jsonb_object_agg(h,relation) from peers),'{}'),
 'people',coalesce((select jsonb_agg((buddy_private.portal_card(info,relation='connected')-'photo')||
   jsonb_build_object('id',h,'portal',source,'photo',case when relation='connected' then
    coalesce((select path from buddy_private.media m where m.person=p.id and m.mode=p.source and m.slot=0),
    case when info->>'photo'<>'' then 'legacy:'||h::text else '' end) else '' end)) from peers p),'[]')) end
$$;

create or replace function public.buddy_v4(action text default 'read',target uuid default null,payload jsonb default null,portal text default 'hostel')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); admin_ok boolean; mine jsonb; result jsonb; contacts jsonb;
 photo text; pictures jsonb; k int; origin_id uuid; version_no bigint; rev bigint; last_seen bigint; obj text; previous_paths text[];
begin
 if me is null then raise exception 'Sign in first';end if;
 if portal is null or portal not in ('hostel','apartment') then raise exception 'Unknown portal';end if;
 if action in ('files','unused') then
  perform buddy_private.charge(me,'cleanup',30);
  return coalesce((select jsonb_agg(o.name) from storage.objects o left join buddy_private.media m on o.name=m.path
    where o.bucket_id='bunkbuddy-media' and o.owner_id=me::text and
    (action='files' or (m.slot is null and m.created<now()-interval '15 minutes'))),'[]');
 end if;
 if action='delete' then
  if exists(select from storage.objects where bucket_id='bunkbuddy-media' and owner_id=me::text) then raise exception 'Remove uploaded photos first';end if;
  return public.buddy_v3(action,target,payload,portal);
 end if;
 select moderator into admin_ok from buddy_private.approved where id=me;
 if admin_ok is null then
  if action='read' then return public.buddy_v3('read',null,null,portal);end if;
  raise exception 'Account unavailable';
 end if;
 if action='reserve' then
  perform buddy_private.charge(me,'photos',16);
  delete from buddy_private.media m where m.person=me and m.slot is null and m.created<now()-interval '15 minutes'
   and not exists(select from storage.objects o where o.bucket_id='bunkbuddy-media' and o.name=m.path);
  if (select count(*) from buddy_private.media where person=me)>=18 then raise exception 'Too many recent uploads. Retry in 15 minutes.';end if;
  obj:='bb-'||gen_random_uuid()::text||'.jpg';
  insert into buddy_private.media(path,person,mode) values(obj,me,portal);
  return to_jsonb(obj);
 end if;
 if action='profile' then
  perform buddy_private.charge(me,'profile',12);
  photo:=payload->>'photo'; pictures:=payload->'gallery';
  if photo is null or (portal='hostel' and pictures is not null) then raise exception 'Invalid profile';end if;
  if pictures is not null and (jsonb_typeof(pictures)<>'array' or jsonb_array_length(pictures)>3) then raise exception 'Invalid gallery';end if;
  if portal='apartment' and payload#>>'{flat,status}'='Looking together' then pictures:='[]';end if;
  payload:=(payload-'gallery')||jsonb_build_object('photo','');
  if pictures is not null then payload:=payload||jsonb_build_object('gallery','[]'::jsonb);end if;
  result:=public.buddy_v3(action,null,payload,portal);
  select array_agg(path) into previous_paths from buddy_private.media where person=me and mode=portal and slot is not null;
  update buddy_private.media set slot=null where person=me and mode=portal and (slot=0 or pictures is not null);
  perform buddy_private.attach(me,portal,0,photo);
  if pictures is not null then
   for k in 1..jsonb_array_length(pictures) loop
    perform buddy_private.attach(me,portal,k,pictures->>(k-1));
   end loop;
  end if;
  return coalesce((select jsonb_agg(m.path) from buddy_private.media m join storage.objects o on m.path=o.name
    where o.bucket_id='bunkbuddy-media' and m.person=me and m.mode=portal and m.slot is null
    and m.path=any(previous_paths)),'[]');
 end if;
 if action in ('page','read','activity','thread','avatar','gallery') then
  perform buddy_private.charge(me,case when action='page' then 'search' else 'reads' end,case when action='page' then 90 else 360 end);
  select case when portal='apartment' then p.apartment else nullif(p.info,'{}') end,p.seen,s.state_revision,s.revision
  into mine,last_seen,version_no,rev from buddy_private.profiles p left join public.buddy_signal s on s.id=p.id where p.id=me;
  if mine is null then
   if action='read' then return public.buddy_v3('read',null,null,portal)||jsonb_build_object('paged',true);end if;
   raise exception 'Create your profile first';
  end if;
  if action='page' then
   if octet_length(payload::text)>4000 then raise exception 'Search too long';end if;
   return buddy_private.matches(me,portal,payload);
  end if;
  if action='thread' then
   select v.pair into origin_id from buddy_private.profiles p join buddy_private.portal_people(me,portal) v on p.id=v.id
   where p.buddy_id=target and v.relation='connected';
   if origin_id is null then raise exception 'An accepted connection is required';end if;
   return coalesce((select jsonb_agg(jsonb_build_object('id',t.id::text,'mine',t.author=me,'text',t.body,'at',t.sent) order by t.id)
    from (select id,author,body,sent from buddy_private.notes where pair=origin_id and id>coalesce((payload->>'after')::bigint,0)
     order by id desc limit 100)t),'[]');
  end if;
  if action='avatar' then
   select v.info->>'photo' into photo from buddy_private.profiles p join buddy_private.portal_people(me,portal) v on p.id=v.id
    where p.buddy_id=target and v.relation='connected' and v.source=portal;
   if photo is null then raise exception 'Connection required';end if;
   return to_jsonb(photo);
  end if;
  if action='gallery' then
   result:=public.buddy_v3('gallery',target,null,portal);
   if jsonb_array_length(result)>0 then return result;end if;
   select id into origin_id from buddy_private.profiles where (target is null and id=me) or buddy_id=target;
   return coalesce((select jsonb_agg(path order by slot) from buddy_private.media where person=origin_id and mode='apartment' and slot>0),'[]');
  end if;
  if action='activity' and version_no=(payload->>'version')::bigint then
    return buddy_private.inbox(me,portal,true)||jsonb_build_object('partial',true,'revision',rev);
  end if;
  select path into photo from buddy_private.media where person=me and mode=portal and slot=0;
  if photo is not null then mine:=mine||jsonb_build_object('photo',photo);end if;
  contacts:=buddy_private.inbox(me,portal,false);
  return contacts||jsonb_build_object(
   'allowed',true,'paged',true,'admin',admin_ok,'me',mine||jsonb_build_object('id',me),'seen',last_seen,
   'version',version_no,'revision',rev,
   'saved',coalesce((select jsonb_agg(p.buddy_id) from (
     select other_id from buddy_private.flat_saves where owner_id=me and portal='apartment'
     union all select other_id from buddy_private.marks where owner_id=me and kind='save' and portal='hostel') s
     join buddy_private.profiles p on p.id=s.other_id
     join buddy_private.portal_people(me,portal) v on v.id=s.other_id where v.source=portal),'[]'),
   'blocked',coalesce((select jsonb_agg(p.buddy_id) from buddy_private.marks m join buddy_private.profiles p on p.id=m.other_id where owner_id=me and kind='block'),'[]'),
   'suspendedProfiles',case when admin_ok then coalesce((select jsonb_agg(distinct p.buddy_id)
     from buddy_private.suspensions s join auth.users u on u.id=s.user_id or lower(u.email)=s.email
     join buddy_private.profiles p on p.id=u.id),'[]') else '[]' end,
   'reports',case when admin_ok then coalesce((select jsonb_agg(jsonb_build_object('key',r.id,'id',p.buddy_id,'reason',r.reason))
    from buddy_private.reports r join buddy_private.profiles p on p.id=r.subject),'[]') else '[]' end
  );
 end if;
 if action not in ('message','request','accept','save','block','disconnect','unblock','report','seen','suspend','restore','resolve') or action is null
 then raise exception 'Unknown action';end if;
 perform buddy_private.charge(me,case when action in ('request','report','message') then action else 'actions' end,
   case action when 'message' then 60 when 'request' then 12 when 'report' then 5 else 120 end);
 if action='message' then perform set_config('buddy.sending','yes',true);end if;
 result:=public.buddy_v3(action,target,payload,portal);
 if action='message' then perform set_config('buddy.sending','no',true);end if;
 return result;
end$$;
revoke all on all tables in schema buddy_private from public,anon,authenticated;
revoke all on all functions in schema buddy_private from public,anon,authenticated;
grant execute on function buddy_private.media_permission(text,text) to authenticated;
revoke all on function public.buddy_v3(text,uuid,jsonb,text) from public,anon,authenticated;
revoke all on function public.buddy_v4(text,uuid,jsonb,text) from public,anon;
grant execute on function public.buddy_v4(text,uuid,jsonb,text) to authenticated;
notify pgrst,'reload schema';
commit;
select has_function_privilege('authenticated','public.buddy_v4(text,uuid,jsonb,text)','execute') as scale_ready,
 not has_function_privilege('authenticated','public.buddy_v3(text,uuid,jsonb,text)','execute') as old_api_locked,
 (select count(*) from buddy_private.directory where mode='hostel') as hostel_profiles,
 (select count(*) from buddy_private.directory where mode='apartment') as apartment_profiles,
 (select count(*) from buddy_private.members where moderator) as admins,
 (select not public from storage.buckets where id='bunkbuddy-media') as private_media;
