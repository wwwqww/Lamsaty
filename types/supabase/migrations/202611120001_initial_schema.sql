create extension if not exists pgcrypto;

do $$ begin
  create type lamsaty_theme as enum ('classic', 'modern', 'dark');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type lamsaty_plan as enum ('free', 'premium');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type lamsaty_language as enum ('ar', 'fr', 'en');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type lamsaty_event as enum ('page_view', 'contact_save', 'button_click');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type lamsaty_device as enum ('mobile', 'tablet', 'desktop', 'unknown');
exception when duplicate_object then null;
end $$;

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  full_name text not null default '',
  job_title text not null default '',
  company text not null default '',
  bio text not null default '',
  photo_url text,
  logo_url text,
  theme_template lamsaty_theme not null default 'classic',
  theme_color text not null default '#0F766E',
  language lamsaty_language,
  services text[] not null default '{}',
  plan lamsaty_plan not null default 'free',
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles
  add constraint profiles_username_format
  check (username ~ '^[a-zA-Z0-9][a-zA-Z0-9_-]{2,29}$');

create table if not exists public.links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  value text not null,
  sort_order integer not null default 0,
  unique (user_id, kind)
);

create table if not exists public.gallery_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  image_url text not null,
  alt_text text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.visits (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type lamsaty_event not null,
  target text,
  device_type lamsaty_device not null default 'unknown',
  occurred_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users(id) on delete cascade,
  quantity integer not null check (quantity > 0),
  card_type text not null check (card_type in ('pvc', 'metal', 'wood')),
  status text not null default 'new',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.links enable row level security;
alter table public.gallery_items enable row level security;
alter table public.visits enable row level security;
alter table public.orders enable row level security;

create policy "Published profiles are public"
  on public.profiles for select
  using (is_published = true);

create policy "Owners manage profiles"
  on public.profiles for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Published profile links are public"
  on public.links for select
  using (
    exists (
      select 1 from public.profiles
      where profiles.user_id = links.user_id
        and profiles.is_published = true
    )
  );

create policy "Owners manage links"
  on public.links for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Published premium gallery is public"
  on public.gallery_items for select
  using (
    exists (
      select 1 from public.profiles
      where profiles.user_id = gallery_items.user_id
        and profiles.is_published = true
        and profiles.plan = 'premium'
    )
  );

create policy "Owners manage gallery"
  on public.gallery_items for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Owners read visits"
  on public.visits for select
  using (auth.uid() = user_id);

create policy "Owners manage orders"
  on public.orders for all
  using (auth.uid() = customer_id)
  with check (auth.uid() = customer_id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  generated_username text;
begin
  generated_username := lower(coalesce(
    new.raw_user_meta_data->>'username',
    split_part(coalesce(new.email, 'user'), '@', 1)
  ));
  generated_username := regexp_replace(generated_username, '[^a-zA-Z0-9_-]', '-', 'g');
  generated_username := left(generated_username, 30);
  if length(generated_username) < 3 then
    generated_username := 'user-' || substr(replace(new.id::text, '-', ''), 1, 8);
  end if;
  insert into public.profiles (
    user_id,
    username,
    full_name
  )
  values (
    new.id,
    generated_username,
    coalesce(new.raw_user_meta_data->>'full_name', '')
  )
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.record_profile_event(
  p_username text,
  p_event_type text,
  p_device_type text,
  p_target text default null
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  owner_id uuid;
begin
  select user_id into owner_id
  from public.profiles
  where username = p_username
    and is_published = true;

  if owner_id is null then
    raise exception 'Published profile not found';
  end if;

  insert into public.visits (
    user_id,
    event_type,
    target,
    device_type
  )
  values (
    owner_id,
    p_event_type::lamsaty_event,
    p_target,
    p_device_type::lamsaty_device
  );
end;
$$;

grant execute on function public.record_profile_event(text, text, text, text) to anon, authenticated;

create or replace function public.protect_profile_plan()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if (auth.jwt() -> 'app_metadata' ->> 'role') is distinct from 'admin'
     and new.plan is distinct from old.plan then
    new.plan := old.plan;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists protect_profile_plan on public.profiles;
create trigger protect_profile_plan
  before update on public.profiles
  for each row execute function public.protect_profile_plan();

insert into storage.buckets (id, name, public)
values ('profile-media', 'profile-media', true)
on conflict (id) do update set public = true;

drop policy if exists "Public profile media" on storage.objects;
create policy "Public profile media"
  on storage.objects for select
  using (bucket_id = 'profile-media');

drop policy if exists "Owners upload profile media" on storage.objects;
create policy "Owners upload profile media"
  on storage.objects for insert
  with check (
    bucket_id = 'profile-media'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "Owners update profile media" on storage.objects;
create policy "Owners update profile media"
  on storage.objects for update
  using (
    bucket_id = 'profile-media'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "Owners delete profile media" on storage.objects;
create policy "Owners delete profile media"
  on storage.objects for delete
  using (
    bucket_id = 'profile-media'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
