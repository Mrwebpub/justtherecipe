-- JustTheRecipe — Supabase schema
-- ---------------------------------------------------------------
-- Run this ONCE in the Supabase SQL editor (Dashboard > SQL Editor)
-- after the project exists. It creates the tables the account
-- features need and turns on row-level security so each user can
-- only see and change their own rows.
-- Safe to re-run: CREATE TABLE / CREATE POLICY use IF NOT EXISTS
-- where supported (policies are dropped first, then recreated).

-- Profiles: one row per auth user, created at sign-up.
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

-- Favorites: recipes a user has hearted (recipe_id matches the
-- recipe id used in recipes.json / localStorage 'jtr_favorites').
create table if not exists public.favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  recipe_id text not null,
  created_at timestamptz not null default now(),
  unique (user_id, recipe_id)
);

-- Meal plans: one row per planned day + recipe.
create table if not exists public.meal_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  day text not null,
  recipe_id text not null,
  created_at timestamptz not null default now()
);

-- Pantry items: what the user has on hand (mirrors 'jtr_pantry').
-- status is a free label such as 'ok', 'low', or 'out'.
create table if not exists public.pantry_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  item text not null,
  qty text,
  status text not null default 'ok',
  created_at timestamptz not null default now()
);

-- Submissions: user-submitted recipes awaiting review.
-- `data` holds the full recipe JSON; `status` is 'pending',
-- 'approved', or 'rejected'.
create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  data jsonb not null,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

-- Row-level security: on for every table, and every policy limits
-- a user to rows they own (auth.uid() = user_id; for profiles,
-- auth.uid() = id).
alter table public.profiles enable row level security;
alter table public.favorites enable row level security;
alter table public.meal_plans enable row level security;
alter table public.pantry_items enable row level security;
alter table public.submissions enable row level security;

-- profiles policies
drop policy if exists "Users can view their own profile" on public.profiles;
create policy "Users can view their own profile" on public.profiles
  for select using (auth.uid() = id);
drop policy if exists "Users can insert their own profile" on public.profiles;
create policy "Users can insert their own profile" on public.profiles
  for insert with check (auth.uid() = id);
drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);
drop policy if exists "Users can delete their own profile" on public.profiles;
create policy "Users can delete their own profile" on public.profiles
  for delete using (auth.uid() = id);

-- favorites policies
drop policy if exists "Users can manage their own favorites" on public.favorites;
create policy "Users can manage their own favorites" on public.favorites
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- meal_plans policies
drop policy if exists "Users can manage their own meal plans" on public.meal_plans;
create policy "Users can manage their own meal plans" on public.meal_plans
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- pantry_items policies
drop policy if exists "Users can manage their own pantry items" on public.pantry_items;
create policy "Users can manage their own pantry items" on public.pantry_items
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- submissions policies
drop policy if exists "Users can manage their own submissions" on public.submissions;
create policy "Users can manage their own submissions" on public.submissions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
