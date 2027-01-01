-- Local disposable database ONLY. Substitute the auth and storage schema boundaries.
create role anon;
create role authenticated;
create schema auth;
create table auth.users(id uuid primary key,email text unique,email_confirmed_at timestamptz,banned_until timestamptz);
create table auth.identities(user_id uuid references auth.users on delete cascade,provider text,identity_data jsonb);
create index identities_user on auth.identities(user_id);
create function auth.uid() returns uuid language sql stable as $$select current_setting('test.uid',true)::uuid$$;
grant usage on schema auth to authenticated;
create schema storage;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text, name text, owner_id text,unique(bucket_id,name));
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated;
grant select,insert,delete on storage.objects to authenticated;
create function storage.allow_only_operation(op text) returns boolean language sql stable as $$select current_setting('test.op',true)=op$$;
