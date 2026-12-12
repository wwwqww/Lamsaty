alter table public.profiles
  add column if not exists work_category text not null default '',
  add column if not exists work_nature text not null default '';

create table if not exists public.contact_lists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (owner_id, name)
);

create table if not exists public.contact_wallet (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  profile_user_id uuid not null references public.profiles(user_id) on delete cascade,
  username text not null,
  list_id uuid references public.contact_lists(id) on delete set null,
  work_category text not null,
  work_nature text not null,
  created_at timestamptz not null default now(),
  unique (owner_id, profile_user_id),
  check (work_category in (
    'technology', 'health', 'education', 'finance', 'real_estate',
    'legal', 'retail', 'hospitality', 'creative', 'industry', 'public', 'other'
  )),
  check (work_nature in (
    'employee', 'freelancer', 'entrepreneur', 'business', 'student', 'job_seeker'
  ))
);

alter table public.contact_lists enable row level security;
alter table public.contact_wallet enable row level security;

drop policy if exists "Owners read contact lists" on public.contact_lists;
create policy "Owners read contact lists"
  on public.contact_lists for select
  using (auth.uid() = owner_id);

drop policy if exists "Owners create contact lists" on public.contact_lists;
create policy "Owners create contact lists"
  on public.contact_lists for insert
  with check (auth.uid() = owner_id);

drop policy if exists "Owners update contact lists" on public.contact_lists;
create policy "Owners update contact lists"
  on public.contact_lists for update
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "Owners delete contact lists" on public.contact_lists;
create policy "Owners delete contact lists"
  on public.contact_lists for delete
  using (auth.uid() = owner_id);

drop policy if exists "Owners read contact wallet" on public.contact_wallet;
create policy "Owners read contact wallet"
  on public.contact_wallet for select
  using (auth.uid() = owner_id);

drop policy if exists "Owners add published contacts" on public.contact_wallet;
create policy "Owners add published contacts"
  on public.contact_wallet for insert
  with check (
    auth.uid() = owner_id
    and profile_user_id <> owner_id
    and exists (
      select 1
      from public.profiles
      where profiles.user_id = contact_wallet.profile_user_id
        and profiles.is_published = true
    )
    and (
      list_id is null
      or exists (
        select 1
        from public.contact_lists
        where contact_lists.id = contact_wallet.list_id
          and contact_lists.owner_id = auth.uid()
      )
    )
  );

drop policy if exists "Owners move wallet contacts" on public.contact_wallet;
create policy "Owners move wallet contacts"
  on public.contact_wallet for update
  using (auth.uid() = owner_id)
  with check (
    auth.uid() = owner_id
    and (
      list_id is null
      or exists (
        select 1
        from public.contact_lists
        where contact_lists.id = contact_wallet.list_id
          and contact_lists.owner_id = auth.uid()
      )
    )
  );

drop policy if exists "Owners remove wallet contacts" on public.contact_wallet;
create policy "Owners remove wallet contacts"
  on public.contact_wallet for delete
  using (auth.uid() = owner_id);

grant select, insert, update, delete on public.contact_lists to authenticated;
grant select, insert, update, delete on public.contact_wallet to authenticated;
