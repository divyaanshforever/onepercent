-- Additive migration. No existing journal rows or photo paths change.
create schema if not exists op_private;
revoke all on schema op_private from public,anon,authenticated;
create table if not exists op_private.profiles(
 id uuid primary key,subject uuid unique references auth.users on delete set null,
 guardian uuid references auth.users on delete set null,
 dob date, zone text not null default 'UTC',stage smallint not null default 0 check(stage between 0 and 2),
 family boolean not null default false, scan boolean not null default false,
 label text, invited_email text, token uuid unique, expires timestamptz,
 fields text[] not null default '{}', share_until timestamptz,
 dependent boolean not null default false, check(subject is distinct from guardian or subject is null)
);
create table if not exists op_private.child_journals(
 id uuid primary key references op_private.profiles, body jsonb, revision int not null default 0);
revoke all on all tables in schema op_private from public,anon,authenticated;
insert into op_private.profiles(id,subject,zone)
 select u.id,u.id,coalesce(z.name,'UTC') from auth.users u left join public.journals j on j.owner=u.id
 left join pg_timezone_names z on z.name=j.body->>'zone'
 where not exists(select from op_private.profiles p where p.subject=u.id)
 on conflict do nothing;
create or replace function op_private.age_now(p op_private.profiles) returns int language sql stable set search_path='' as $$
select extract(year from age((now() at time zone p.zone)::date,p.dob))::int
$$;
-- Only a subject, or the managing adult before 13, can open a full journal.
create or replace function public.op_access(folder text) returns boolean language sql stable security definer set search_path='' as $$
select public.allow_member() and exists(select from op_private.profiles p where p.id::text=folder and
 ((p.subject=auth.uid() and (not p.dependent or op_private.age_now(p)>=13))
 or (p.guardian=auth.uid() and op_private.age_now(p)<13 and p.dependent)))
$$;
revoke all on function public.op_access(text) from public,anon;
grant execute on function public.op_access(text) to authenticated;
create or replace function public.op_profile(action text, args jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); p op_private.profiles; me op_private.profiles; a int; child uuid; birth date; token_id uuid; result jsonb; doc jsonb; zone_name text; allowed text[]; recipient text;
begin
 if u is null or not public.allow_member() then raise exception 'Invitation required'; end if;
 perform pg_advisory_xact_lock(hashtext(u::text));
 select * into me from op_private.profiles where subject=u;
 if action='claim' then
  select * into p from op_private.profiles x where x.token=(args->>'token')::uuid and x.expires>now() and x.subject is null and x.dependent
   and exists(select from auth.users au where au.id=u and lower(au.email)=x.invited_email and au.email_confirmed_at is not null) for update;
  if p.id is null or op_private.age_now(p)<13 or me.dob is not null or exists(select from public.journals where owner=u) or p.guardian=u then raise exception 'Link unavailable'; end if;
  delete from op_private.profiles where id=u and subject=u and not dependent;
  update op_private.profiles set subject=u,token=null,invited_email=null,expires=null where id=p.id;
  return 'true';
 end if;
 if me.id is null then
  insert into op_private.profiles(id,subject) values(u,u) returning * into me;
 end if;
 if action='register' then
  birth:=(args->>'dob')::date; zone_name:=args->>'zone';
  if exists(select from op_private.profiles x join auth.users au on lower(au.email)=x.invited_email where au.id=u and x.subject is null) then raise exception 'Claim your supervised account first';end if;
  if me.dob is not null or birth is null or not exists(select from pg_timezone_names where name=zone_name) or birth>(now() at time zone zone_name)::date-interval '18 years' or birth<current_date-interval '120 years' then raise exception 'Use a supervised profile or check the date';end if;
  update op_private.profiles set dob=birth,zone=zone_name where id=me.id returning * into me;
 end if;
 if action='family' and me.family and op_private.age_now(me)>=18 then
  return coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'name',x.label,'age',op_private.age_now(x),'linked',x.subject is not null,'scan',x.scan)) from op_private.profiles x where x.guardian=u and (op_private.age_now(x)<18 or (x.share_until>now() and 'summary'=any(x.fields)))),'[]');
 end if;
 if action='create' and me.family and op_private.age_now(me)>=18 then
  birth:=(args->>'dob')::date; child:=gen_random_uuid();
  if birth is null or birth>(now() at time zone me.zone)::date or birth<=(now() at time zone me.zone)::date-interval '18 years' then raise exception 'Check child date';end if;
  insert into op_private.profiles(id,guardian,dob,zone,label,dependent) values(child,u,birth,me.zone,left(args->>'name',28),true);
  insert into op_private.child_journals(id) values(child);
  return to_jsonb(child);
 end if;
 select * into p from op_private.profiles where id=coalesce((args->>'id')::uuid,me.id) for update;
 if p.id is null then raise exception 'Profile unavailable';end if;
 a:=op_private.age_now(p);
 -- Stage 1 cohort membership alone never grants estimates. Older clients
 -- stay in tracking mode until they load the restricted beta UI.
 if a is null or a not between 20 and 100 or p.dependent
   or (p.stage=1 and (args->>'nutritionBeta') is distinct from '1') then
   p.stage:=0;
 end if;
 if p.guardian=u and me.family and a between 13 and 17 then
  if action='scan' then update op_private.profiles set scan=(args->>'enabled')::boolean where id=p.id; return 'true';end if;
  if action='invite' and p.subject is null then
   recipient:=lower(trim(args->>'email'));
   if exists(select from auth.users au join op_private.profiles x on x.subject=au.id where lower(au.email)=recipient and (x.dob is not null or au.id=u)) then raise exception 'Use a separate unlinked account';end if;
   if not exists(select from public.invites i where i.email=recipient) then raise exception 'Ask the app owner to allow this email first';end if;
   token_id:=gen_random_uuid();
   update op_private.profiles set token=token_id,invited_email=recipient,expires=now()+interval '24 hours' where id=p.id;
   return to_jsonb(token_id);
  end if;
 end if;
 if action='summary' and p.guardian=u and me.family and (a between 13 and 17 or (a>=18 and p.share_until>now() and p.fields @> array['summary'])) then
  select body into doc from op_private.child_journals where id=p.id;
  allowed:=case when p.share_until>now() then p.fields else '{}' end;
  return jsonb_strip_nulls(jsonb_build_object(
   'activeDays',(select count(*) from (select key from jsonb_each(doc->'sessions') where value->>'done'='true' union select key from jsonb_each(doc->'checks') where jsonb_array_length(value)>0 union select key from jsonb_each(doc->'meals') where jsonb_array_length(value)>0) days where key between ((now() at time zone p.zone)::date-6)::text and (now() at time zone p.zone)::date::text),
   'workouts',(select count(*) from jsonb_each(doc->'sessions') where value->>'done'='true' and key between ((now() at time zone p.zone)::date-6)::text and (now() at time zone p.zone)::date::text),
   'weight',case when 'weight'=any(allowed) then (select value::text||' '||(doc->>'unit') from jsonb_each(doc->'weights') order by key desc limit 1) end,
   'foods',case when 'foods'=any(allowed) then (select jsonb_agg(value->>'name') from jsonb_array_elements(doc->'meals'->((now() at time zone p.zone)::date::text))) end));
 end if;
 if not public.op_access(p.id::text) then raise exception 'Access denied';end if;
 if action in ('info','register') then
  return jsonb_build_object('id',p.id,'dob',p.dob,'stage',p.stage,'zone',p.zone,'role',case when a<13 then 'child' when a<18 then 'teen' else 'self' end,'dependent',p.dependent,'family',p.family,'scan',a between 13 and 17 and p.scan,'fields',case when p.share_until>now() then p.fields else '{}' end);
 end if;
 if action='share' and p.subject=u and p.dependent and a>=13 then
  update op_private.profiles set fields=array(select v from jsonb_array_elements_text(args->'fields') v where v in ('foods','weight','summary')),
    share_until=least(now()+interval '7 days',case when a<18 then (p.dob+interval '18 years') at time zone p.zone else 'infinity'::timestamptz end) where id=p.id;
  return 'true';
 end if;
 if action='ai' then
  if a is null or a<13 or (a<18 and not (p.scan and coalesce(args->>'kind','')='meal' and coalesce(args->>'consent','')='true')) then return 'false';end if;
  return to_jsonb(coalesce((a>=18 or (a>=13 and p.scan and args->>'kind'='meal' and args->>'consent'='true')) and (args->>'kind' in ('meal','split') or (p.stage>=2 and args->>'kind' in ('goal','week'))) and public.use_ai(),false));
 end if;
 if p.dependent and action='read' then
  select jsonb_build_object('body',body,'revision',revision) into result from op_private.child_journals where id=p.id;return result;
 end if;
 if p.dependent and action='write' then
  update op_private.child_journals set body=args->'body',revision=revision+1 where id=p.id and revision=(args->>'revision')::int returning to_jsonb(revision) into result;
  if result is null then raise exception 'Reload for newer changes';end if;return result;
 end if;
 raise exception 'Unavailable';
end;$$;
revoke all on function public.op_profile(text,jsonb) from public,anon;
grant execute on function public.op_profile(text,jsonb) to authenticated;
alter policy meal_files on storage.objects using(bucket_id='meals' and public.op_access((storage.foldername(name))[1])) with check(bucket_id='meals' and public.op_access((storage.foldername(name))[1]));

-- Profiles and family data can only be reached through the checked RPC.
alter table op_private.profiles enable row level security;
alter table op_private.child_journals enable row level security;
create or replace function op_private.check_coaching() returns trigger
language plpgsql security definer set search_path='' as $$
declare pid uuid; p op_private.profiles; prev jsonb; changes jsonb; k text; item jsonb; local_day date;
begin
 if tg_op='UPDATE' then
  if new.revision<>old.revision+1 then raise exception 'Stale journal';end if;
  prev:=old.body;
 end if;
 if new.body is null then return new;end if;
 if tg_table_name='journals' then pid:=new.owner;else pid:=new.id;end if;
 if coalesce(new.body->'coachHistory','{}')=coalesce(prev->'coachHistory','{}') then return new;end if;
 select * into p from op_private.profiles where id=pid;
 if p.subject is distinct from auth.uid() or p.dob is null or op_private.age_now(p) not between 20 and 100 or p.dependent or p.stage<1
   or new.body#>'{nutrition,eligible}' is distinct from 'true'::jsonb
   then raise exception 'Tracking only';end if;
 local_day:=(now() at time zone p.zone)::date;
 if not (coalesce(new.body->'coachHistory','{}') @> coalesce(prev->'coachHistory','{}')) then raise exception 'Keep accepted history';end if;
 for k,item in select key,value from jsonb_each(new.body->'coachHistory') loop
  if (prev->'coachHistory'->k) is not null then continue;end if;
  if item->>'version' is distinct from 'DRI-2023.v1' or item->'targets' is distinct from new.body#>'{goals,-1,targets}'
   or new.body#>>'{goals,-1,since}' is distinct from local_day::text then raise exception 'Invalid proposal';end if;
  if length(k)=10 then
   if p.stage<2 or k<>(local_day-extract(isodow from local_day)::int)::text or exists(
    select from generate_series(0,6) i where
     prev->'finished'->((k::date-i)::text)->'revision' is distinct from coalesce(prev->'mealRevision'->((k::date-i)::text), '0'::jsonb) or
     coalesce(jsonb_array_length(prev->'meals'->((k::date-i)::text)),0)=0
   ) then raise exception 'Review unavailable';end if;
  end if;
 end loop;
 return new;
end;$$;
revoke all on function op_private.check_coaching() from public,authenticated,anon;
create or replace trigger check_coaching before insert or update on public.journals for each row execute function op_private.check_coaching();
create or replace trigger check_coaching before insert or update on op_private.child_journals for each row execute function op_private.check_coaching();
