-- Explicit grants override Supabase's default privileges for new functions.
revoke execute on function public.allow_member(),public.use_ai() from anon;
revoke all on public.ai_usage from anon,authenticated;
revoke all on public.journals from anon;
revoke delete,truncate,references,trigger on public.journals from authenticated;
-- Enforce invites even before the dashboard's optional Auth hook is enabled.
create function public.guard_member_email() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.invites where email=lower(new.email)) then
   raise exception 'Invitation required' using errcode='42501';
 end if;
 return new;
end; $$;
revoke all on function public.guard_member_email() from public,anon,authenticated;
create trigger forma_member_email before insert or update of email on auth.users for each row execute function public.guard_member_email();
