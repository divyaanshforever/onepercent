-- Table Editor paste operations may include trailing line breaks or tabs.
-- Never join whitespace inside an address or collapse different email aliases.
create or replace function public.normalize_invite_email()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  new.email := lower(btrim(new.email, E' \t\r\n\f' || chr(11) || chr(160) || chr(8203) || chr(65279)));
  if new.email !~ '^[^@[:space:]]+@[^@[:space:]]+$' then
    raise exception 'Enter one email address per invite, with no internal spaces.' using errcode='23514';
  end if;
  return new;
end;
$$;
revoke all on function public.normalize_invite_email() from public, anon, authenticated;
create trigger normalize_invite_email
before insert or update of email on public.invites
for each row execute function public.normalize_invite_email();

-- Run existing noncanonical rows through the same normalization.
update public.invites set email=email
where email <> lower(btrim(email, E' \t\r\n\f' || chr(11) || chr(160) || chr(8203) || chr(65279)));
