alter table public.profiles
  drop constraint if exists profiles_work_category_valid,
  add constraint profiles_work_category_valid check (
    work_category = '' or work_category in (
      'technology', 'health', 'education', 'finance', 'real_estate',
      'legal', 'retail', 'hospitality', 'creative', 'industry', 'public', 'other'
    )
  ),
  drop constraint if exists profiles_work_nature_valid,
  add constraint profiles_work_nature_valid check (
    work_nature = '' or work_nature in (
      'employee', 'freelancer', 'entrepreneur', 'business', 'student', 'job_seeker'
    )
  );

create or replace function public.require_profile_work_classification()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.is_published and (new.work_category = '' or new.work_nature = '') then
    raise exception 'Choose a work category and work nature before publishing your profile.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists require_profile_work_classification on public.profiles;
create trigger require_profile_work_classification
  before insert or update of is_published, work_category, work_nature
  on public.profiles
  for each row execute function public.require_profile_work_classification();

create or replace function public.record_profile_event(
  p_user_id uuid,
  p_event_type text,
  p_device_type text,
  p_target text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (
    select 1
    from public.profiles
    where user_id = p_user_id
      and is_published = true
  ) then
    raise exception 'Published profile not found';
  end if;

  insert into public.visits (user_id, event_type, target, device_type)
  values (
    p_user_id,
    p_event_type::public.lamsaty_event,
    p_target,
    p_device_type::public.lamsaty_device
  );
end;
$$;

create or replace function public.record_profile_event(
  p_username text,
  p_event_type text,
  p_device_type text,
  p_target text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  profile_id uuid;
begin
  select user_id into profile_id
  from public.profiles
  where username = lower(p_username)
    and is_published = true;

  if profile_id is null then
    raise exception 'Published profile not found';
  end if;

  perform public.record_profile_event(
    profile_id,
    p_event_type,
    p_device_type,
    p_target
  );
end;
$$;

revoke all on function public.record_profile_event(uuid, text, text, text) from public;
revoke all on function public.record_profile_event(text, text, text, text) from public;
grant execute on function public.record_profile_event(uuid, text, text, text) to anon, authenticated;
grant execute on function public.record_profile_event(text, text, text, text) to anon, authenticated;
