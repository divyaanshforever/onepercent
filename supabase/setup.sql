-- Run once in a new Supabase project. Manage invited emails via SQL editor only.
create table public.invites(email text primary key check (email=lower(trim(email))));
alter table public.invites enable row level security;
revoke all on public.invites from anon,authenticated;
create function public.allow_member() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from auth.users u join public.invites i on lower(u.email)=i.email where u.id=auth.uid() and u.email_confirmed_at is not null)
$$;
revoke all on function public.allow_member() from public;
grant execute on function public.allow_member() to authenticated;
create function public.invite_only(event jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if exists(select from public.invites where email=lower(event->'user'->>'email')) then return '{}'::jsonb; end if;
 return '{"error":{"http_code":403,"message":"Invitation required."}}'::jsonb;
end; $$;
revoke all on function public.invite_only(jsonb) from public,anon,authenticated;
grant execute on function public.invite_only(jsonb) to supabase_auth_admin;
grant usage on schema public to supabase_auth_admin;
create table public.journals(owner uuid primary key default auth.uid() references auth.users on delete cascade,revision int default 1 not null,body jsonb not null);
alter table public.journals enable row level security;
grant select,insert,update on public.journals to authenticated;
create policy own on public.journals for all to authenticated using(owner=auth.uid() and public.allow_member()) with check(owner=auth.uid() and public.allow_member());
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('meals','meals',false,1500000,array['image/jpeg']);
create policy meal_files on storage.objects for all to authenticated using(bucket_id='meals' and (storage.foldername(name))[1]=auth.uid()::text and public.allow_member()) with check(bucket_id='meals' and (storage.foldername(name))[1]=auth.uid()::text and public.allow_member());
create table public.ai_usage(owner uuid references auth.users on delete cascade, day date, calls int, primary key(owner,day));
alter table public.ai_usage enable row level security;
create function public.use_ai() returns boolean language plpgsql security definer set search_path='' as $$
declare n int;
begin
 if not public.allow_member() then return false; end if;
 insert into public.ai_usage values(auth.uid(),current_date,1) on conflict(owner,day) do update set calls=public.ai_usage.calls+1 where public.ai_usage.calls<20 returning calls into n;
 return n is not null;
end; $$;
revoke all on function public.use_ai() from public;
grant execute on function public.use_ai() to authenticated;
