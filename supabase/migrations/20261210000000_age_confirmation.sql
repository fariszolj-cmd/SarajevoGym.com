alter table public.profiles
add column age_confirmed_at timestamptz;

create function public.confirm_account_age()
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_confirmed_at timestamptz;
begin
  update public.profiles
  set age_confirmed_at = coalesce(age_confirmed_at, now())
  where id = (select auth.uid())
  returning age_confirmed_at into v_confirmed_at;

  if v_confirmed_at is null then
    raise exception 'Could not confirm age for the signed-in account';
  end if;

  return v_confirmed_at;
end;
$$;

revoke all on function public.confirm_account_age() from public, anon, authenticated;
grant execute on function public.confirm_account_age() to authenticated;