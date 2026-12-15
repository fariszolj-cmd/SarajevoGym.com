-- Lets admins save gyms as drafts (hidden from visitors by the existing
-- "Anyone can read published gyms" policy) and keeps the record of where a
-- gym's data came from (e.g. 'osm:node/123' for OpenStreetMap imports).
-- save_gym() always writes status 'published' and source 'manual', so this
-- wrapper corrects both afterwards inside the same transaction.
create function public.save_gym_with_status(
  p_gym jsonb,
  p_cover_photo text,
  p_contact_email text,
  p_status public.gym_status,
  p_source text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_gym_id uuid;
begin
  if p_status = 'archived' then
    raise exception 'Use draft or published status';
  end if;
  if coalesce(p_source, '') !~ '^(manual|osm:(node|way|relation)/[0-9]+)$' then
    raise exception 'Invalid gym source';
  end if;

  v_gym_id := public.save_gym_with_verification_contact(p_gym, p_cover_photo, p_contact_email);

  update public.gyms
  set status = p_status, source = p_source
  where id = v_gym_id;

  return v_gym_id;
end;
$$;

revoke all on function public.save_gym_with_status(jsonb, text, text, public.gym_status, text) from public, anon, authenticated;
grant execute on function public.save_gym_with_status(jsonb, text, text, public.gym_status, text) to authenticated;
