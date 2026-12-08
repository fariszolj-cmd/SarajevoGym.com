alter table public.gyms
add column cover_photo text;

create function public.save_gym_with_cover_photo(p_gym jsonb, p_cover_photo text)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_gym_id uuid;
begin
  v_gym_id := public.save_gym(p_gym);

  update public.gyms
  set cover_photo = p_cover_photo
  where id = v_gym_id;

  return v_gym_id;
end;
$$;

revoke all on function public.save_gym_with_cover_photo(jsonb, text) from public, anon, authenticated;
grant execute on function public.save_gym_with_cover_photo(jsonb, text) to authenticated;