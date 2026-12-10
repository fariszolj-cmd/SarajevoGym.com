alter table public.gyms
  add column contact_email text not null default '',
  add column verification_email_opted_out boolean not null default false;

create table public.gym_verification_requests (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  token_hash text not null unique,
  recipient_email text not null,
  requested_by uuid not null references public.profiles(id) on delete cascade,
  business_name text not null,
  business_address text not null,
  business_email text not null,
  status text not null default 'pending'
    check (status in ('pending', 'validated', 'changes_requested', 'unsubscribed')),
  requested_changes text not null default '',
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  responded_at timestamptz
);

create index gym_verification_requests_gym_created_idx
  on public.gym_verification_requests(gym_id, created_at desc);

alter table public.gym_verification_requests enable row level security;

create policy "Admins can read gym verification requests"
on public.gym_verification_requests for select to authenticated
using ((select public.is_admin()));

grant select on public.gym_verification_requests to authenticated;

create function public.save_gym_with_verification_contact(
  p_gym jsonb,
  p_cover_photo text,
  p_contact_email text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_gym_id uuid;
begin
  v_gym_id := public.save_gym_with_cover_photo(p_gym, p_cover_photo);

  update public.gyms
  set
    verification_email_opted_out = case
      when contact_email is distinct from coalesce(p_contact_email, '') then false
      else verification_email_opted_out
    end,
    contact_email = coalesce(p_contact_email, '')
  where id = v_gym_id;

  return v_gym_id;
end;
$$;

revoke all on function public.save_gym_with_verification_contact(jsonb, text, text) from public, anon, authenticated;
grant execute on function public.save_gym_with_verification_contact(jsonb, text, text) to authenticated;