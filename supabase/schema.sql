-- Mỗi người dùng một dòng, chứa toàn bộ dữ liệu GymOS dạng JSON.
create table public.gymos_data (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.gymos_data enable row level security;
grant select, insert, update on public.gymos_data to authenticated;

create policy "Chỉ chủ sở hữu" on public.gymos_data
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
