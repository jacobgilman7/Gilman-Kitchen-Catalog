-- Gilman Kitchen Catalog: one-time setup. In Supabase, open SQL Editor, start a new, empty query,
-- paste all of this, press Run, and look for "Success". Safe to run more than once.

create table if not exists recipes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  title text not null,
  category text,
  story text,
  ingredients text,
  steps text,
  card_photo_path text,
  sort int not null default 0,
  archived boolean not null default false
);

-- Handed Down holds Mom's recipes; New Favorites holds ones we come up with or find.
alter table recipes add column if not exists section text not null default 'handed_down';
alter table recipes drop constraint if exists recipes_section_check;
alter table recipes add constraint recipes_section_check check (section in ('handed_down', 'new'));

create table if not exists cooks (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  recipe_id uuid not null references recipes(id) on delete cascade,
  cooked_on date not null default current_date,
  rating int check (rating between 1 and 5),
  with_whom text,
  tip text,
  next_time text,
  photo_path text
);

create table if not exists people (
  email text primary key,
  name text not null
);

alter table recipes enable row level security;
alter table cooks enable row level security;
alter table people enable row level security;
drop policy if exists "signed in only" on recipes;
drop policy if exists "signed in only" on cooks;
drop policy if exists "signed in only" on people;
create policy "signed in only" on recipes for all to authenticated using (true) with check (true);
create policy "signed in only" on cooks for all to authenticated using (true) with check (true);
create policy "signed in only" on people for all to authenticated using (true) with check (true);

grant usage on schema public to authenticated;
grant select, insert, update, delete on table recipes, cooks, people to authenticated;
revoke all on table recipes, cooks, people from anon;

-- Private photo storage: only signed-in people can see or add photos.
insert into storage.buckets (id, name, public) values ('photos', 'photos', false)
  on conflict (id) do nothing;
drop policy if exists "photos signed in read" on storage.objects;
drop policy if exists "photos signed in add" on storage.objects;
drop policy if exists "photos signed in change" on storage.objects;
drop policy if exists "photos signed in remove" on storage.objects;
create policy "photos signed in read" on storage.objects for select to authenticated using (bucket_id = 'photos');
create policy "photos signed in add" on storage.objects for insert to authenticated with check (bucket_id = 'photos');
create policy "photos signed in change" on storage.objects for update to authenticated using (bucket_id = 'photos');
create policy "photos signed in remove" on storage.objects for delete to authenticated using (bucket_id = 'photos');

notify pgrst, 'reload schema';
