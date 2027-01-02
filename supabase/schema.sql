-- ============================================================================
-- Schema Supabase cho ứng dụng Ôn Thi Lớp 5 (Đồng bộ tiến độ đa người dùng)
-- Chạy toàn bộ file này trong: Supabase Dashboard -> SQL Editor -> New query
-- ============================================================================

create table if not exists public.student_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text,
  student_name text not null default 'Bé Lớp 5',
  avatar text not null default '🦊',
  progress jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Tự động cập nhật updated_at khi ghi dữ liệu
create or replace function public.handle_student_progress_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_student_progress_updated_at on public.student_progress;
create trigger trg_student_progress_updated_at
  before update on public.student_progress
  for each row
  execute function public.handle_student_progress_updated_at();

-- Bật Row Level Security (mỗi học sinh chỉ xem và sửa được đúng dữ liệu của mình)
alter table public.student_progress enable row level security;

drop policy if exists "Students can read own progress" on public.student_progress;
create policy "Students can read own progress"
  on public.student_progress
  for select
  using (auth.uid() = user_id);

drop policy if exists "Students can insert own progress" on public.student_progress;
create policy "Students can insert own progress"
  on public.student_progress
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Students can update own progress" on public.student_progress;
create policy "Students can update own progress"
  on public.student_progress
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
