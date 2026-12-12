create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  metadata_username text;
  base_username text;
  generated_username text;
  username_suffix text;
  attempt integer := 0;
begin
  metadata_username := nullif(
    lower(btrim(new.raw_user_meta_data->>'username')),
    ''
  );
  base_username := lower(coalesce(
    metadata_username,
    split_part(coalesce(new.email, 'user'), '@', 1)
  ));
  base_username := regexp_replace(base_username, '[^a-zA-Z0-9_-]', '-', 'g');
  base_username := left(base_username, 30);

  if metadata_username is null then
    base_username := regexp_replace(base_username, '^[^a-zA-Z0-9]+', '', 'g');
  end if;

  if length(base_username) < 3 then
    base_username := 'user-' || substr(replace(new.id::text, '-', ''), 1, 8);
  end if;
  generated_username := base_username;

  loop
    begin
      insert into public.profiles (user_id, username, full_name)
      values (
        new.id,
        generated_username,
        coalesce(new.raw_user_meta_data->>'full_name', '')
      )
      on conflict (user_id) do nothing;
      exit;
    exception when unique_violation then
      if metadata_username is not null then
        raise;
      end if;

      attempt := attempt + 1;
      username_suffix := '-' || substr(replace(new.id::text, '-', ''), 1, 8);
      if attempt > 1 then
        username_suffix := username_suffix || '-' || attempt::text;
      end if;
      generated_username :=
        left(base_username, 30 - length(username_suffix)) || username_suffix;
    end;
  end loop;

  return new;
end;
$$;
