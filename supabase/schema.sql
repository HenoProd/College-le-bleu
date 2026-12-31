-- Schéma de production initial : Collège le Bleu – Bibliothèque numérique
create extension if not exists pgcrypto;
do $$ begin create type public.app_role as enum ('admin','professeur','eleve'); exception when duplicate_object then null; end $$;
do $$ begin create type public.school_level as enum ('Maternelle','Primaire','Secondaire','Humanités'); exception when duplicate_object then null; end $$;

create table if not exists public.classes (
 id uuid primary key default gen_random_uuid(), level public.school_level not null,
 name text not null, sort_order integer not null default 0, created_at timestamptz not null default now(), unique(level,name));
create table if not exists public.options (id uuid primary key default gen_random_uuid(), name text not null unique, description text);
create table if not exists public.profiles (
 id uuid primary key references auth.users(id) on delete cascade, full_name text not null,
 email text not null unique, role public.app_role not null default 'eleve',
 class_id uuid references public.classes(id) on delete set null,
 option_id uuid references public.options(id) on delete set null,
 active boolean not null default true, created_at timestamptz not null default now());
create table if not exists public.subjects (id uuid primary key default gen_random_uuid(), name text not null unique);
create table if not exists public.books (
 id uuid primary key default gen_random_uuid(), title text not null, author text, description text,
 cover_path text, level public.school_level not null, class_id uuid references public.classes(id) on delete set null,
 option_id uuid references public.options(id) on delete set null, subject_id uuid references public.subjects(id) on delete set null,
 published boolean not null default false, allow_download boolean not null default false,
 uploaded_by uuid references public.profiles(id) on delete set null, created_at timestamptz not null default now());
create table if not exists public.documents (
 id uuid primary key default gen_random_uuid(), book_id uuid not null references public.books(id) on delete cascade,
 storage_path text not null unique, file_name text not null, mime_type text not null default 'application/pdf',
 file_size bigint, created_at timestamptz not null default now());
create table if not exists public.book_access (
 id uuid primary key default gen_random_uuid(), book_id uuid not null references public.books(id) on delete cascade,
 role public.app_role not null, can_read boolean not null default true,
 can_download boolean not null default false, unique(book_id,role));
create table if not exists public.favorites (
 user_id uuid not null references public.profiles(id) on delete cascade,
 book_id uuid not null references public.books(id) on delete cascade, created_at timestamptz not null default now(), primary key(user_id,book_id));
create table if not exists public.reading_history (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
 book_id uuid not null references public.books(id) on delete cascade, opened_at timestamptz not null default now());

create or replace function public.current_role() returns public.app_role
language sql stable security definer set search_path=public as $$ select role from public.profiles where id=auth.uid() and active=true $$;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path=public as $$ select coalesce(public.current_role()='admin',false) $$;
create or replace function public.can_read_book(book_uuid uuid) returns boolean
language sql stable security definer set search_path=public as $$
 select public.is_admin() or exists (
  select 1 from public.books b join public.profiles p on p.id=auth.uid()
  join public.book_access ba on ba.book_id=b.id and ba.role=p.role
  where b.id=book_uuid and p.active=true and ba.can_read=true
   and (b.class_id is null or b.class_id=p.class_id)
   and (b.option_id is null or b.option_id=p.option_id)
 )
$$;
create or replace function public.can_download_book(book_uuid uuid) returns boolean
language sql stable security definer set search_path=public as $$
 select public.is_admin() or exists (
  select 1 from public.books b join public.profiles p on p.id=auth.uid()
  join public.book_access ba on ba.book_id=b.id and ba.role=p.role
  where b.id=book_uuid and p.active=true and ba.can_read=true and ba.can_download=true
   and (b.class_id is null or b.class_id=p.class_id) and (b.option_id is null or b.option_id=p.option_id)
 )
$$;

alter table public.classes enable row level security; alter table public.options enable row level security;
alter table public.profiles enable row level security; alter table public.subjects enable row level security;
alter table public.books enable row level security; alter table public.documents enable row level security;
alter table public.book_access enable row level security; alter table public.favorites enable row level security;
alter table public.reading_history enable row level security;

drop policy if exists "classes public read" on public.classes;
create policy "classes public read" on public.classes for select using (true);
drop policy if exists "options public read" on public.options;
create policy "options public read" on public.options for select using (true);
drop policy if exists "subjects public read" on public.subjects;
create policy "subjects public read" on public.subjects for select using (true);
drop policy if exists "admin manages classes" on public.classes;
create policy "admin manages classes" on public.classes for all using(public.is_admin()) with check(public.is_admin());
drop policy if exists "admin manages options" on public.options;
create policy "admin manages options" on public.options for all using(public.is_admin()) with check(public.is_admin());
drop policy if exists "admin manages subjects" on public.subjects;
create policy "admin manages subjects" on public.subjects for all using(public.is_admin()) with check(public.is_admin());
drop policy if exists "profile self or admin read" on public.profiles;
create policy "profile self or admin read" on public.profiles for select using(id=auth.uid() or public.is_admin());
drop policy if exists "admin manages profiles" on public.profiles;
create policy "admin manages profiles" on public.profiles for all using(public.is_admin()) with check(public.is_admin());
drop policy if exists "published books public catalog" on public.books;
create policy "published books public catalog" on public.books for select using(published=true or public.is_admin());
drop policy if exists "admin manages books" on public.books;
create policy "admin manages books" on public.books for all using(public.is_admin()) with check(public.is_admin());
drop policy if exists "read permitted document metadata" on public.documents;
create policy "read permitted document metadata" on public.documents for select using(public.can_read_book(book_id));
drop policy if exists "admin manages documents" on public.documents;
create policy "admin manages documents" on public.documents for all using(public.is_admin()) with check(public.is_admin());
drop policy if exists "users read own favorites" on public.favorites;
create policy "users read own favorites" on public.favorites for select using(user_id=auth.uid() or public.is_admin());
drop policy if exists "users manage own favorites" on public.favorites;
create policy "users manage own favorites" on public.favorites for all using(user_id=auth.uid()) with check(user_id=auth.uid());
drop policy if exists "users read own history" on public.reading_history;
create policy "users read own history" on public.reading_history for select using(user_id=auth.uid() or public.is_admin());
drop policy if exists "users add own history" on public.reading_history;
create policy "users add own history" on public.reading_history for insert with check(user_id=auth.uid());
drop policy if exists "admin manages book access" on public.book_access;
create policy "admin manages book access" on public.book_access for all using(public.is_admin()) with check(public.is_admin());

-- Bucket privé des fichiers PDF.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('library-pdfs','library-pdfs',false,52428800,array['application/pdf'])
on conflict (id) do update set public=false, file_size_limit=52428800, allowed_mime_types=array['application/pdf'];
drop policy if exists "admin uploads library pdfs" on storage.objects;
create policy "admin uploads library pdfs" on storage.objects for insert to authenticated
with check(bucket_id='library-pdfs' and public.is_admin());
drop policy if exists "authorized users read library pdfs" on storage.objects;
create policy "authorized users read library pdfs" on storage.objects for select to authenticated
using(bucket_id='library-pdfs' and exists (
 select 1 from public.documents d where d.storage_path=name and
 public.can_read_book(d.book_id)
));
drop policy if exists "admin updates library pdfs" on storage.objects;
create policy "admin updates library pdfs" on storage.objects for update to authenticated
using(bucket_id='library-pdfs' and public.is_admin()) with check(bucket_id='library-pdfs' and public.is_admin());
drop policy if exists "admin deletes library pdfs" on storage.objects;
create policy "admin deletes library pdfs" on storage.objects for delete to authenticated
using(bucket_id='library-pdfs' and public.is_admin());

insert into public.subjects(name) values ('Français'),('Mathématiques'),('Sciences'),('Biologie'),('Domotique'),('Informatique'),('Autres') on conflict(name) do nothing;
