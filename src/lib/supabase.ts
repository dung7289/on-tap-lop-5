import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const SUPABASE_CONFIG_KEY = 'on_tap_lop_5_supabase_cfg_v1';
const SYNTHETIC_EMAIL_DOMAIN = 'ontaplop5.app';

export const AVATAR_OPTIONS = ['🦊', '🐼', '🦁', '🐰', '🐸', '🦄', '🚀', '⭐'] as const;

export const SUPABASE_SCHEMA_SQL = `-- Chạy toàn bộ lệnh này trong Supabase -> SQL Editor -> New query
create table if not exists public.student_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text,
  student_name text not null default 'Bé Lớp 5',
  avatar text not null default '🦊',
  progress jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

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

alter table public.student_progress enable row level security;

drop policy if exists "Students can read own progress" on public.student_progress;
create policy "Students can read own progress"
  on public.student_progress for select
  using (auth.uid() = user_id);

drop policy if exists "Students can insert own progress" on public.student_progress;
create policy "Students can insert own progress"
  on public.student_progress for insert
  with check (auth.uid() = user_id);

drop policy if exists "Students can update own progress" on public.student_progress;
create policy "Students can update own progress"
  on public.student_progress for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);`;

export interface SupabaseConfigInfo {
  url: string;
  anonKey: string;
  source: 'env' | 'local' | 'none';
}

interface StoredRuntimeConfig {
  url: string;
  anonKey: string;
}

function readRuntimeConfig(): StoredRuntimeConfig | null {
  try {
    const raw = localStorage.getItem(SUPABASE_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredRuntimeConfig>;
    if (typeof parsed.url === 'string' && typeof parsed.anonKey === 'string') {
      const url = parsed.url.trim().replace(/\/+$/, '');
      const anonKey = parsed.anonKey.trim();
      if (url && anonKey) return { url, anonKey };
    }
    return null;
  } catch {
    return null;
  }
}

export function getSupabaseConfigInfo(): SupabaseConfigInfo {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim().replace(/\/+$/, '') || '';
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';
  if (envUrl && envKey && !envUrl.includes('YOUR_PROJECT_REF')) {
    return { url: envUrl, anonKey: envKey, source: 'env' };
  }

  const runtime = readRuntimeConfig();
  if (runtime) {
    return { url: runtime.url, anonKey: runtime.anonKey, source: 'local' };
  }

  return { url: '', anonKey: '', source: 'none' };
}

let cachedKey = '';
let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  const cfg = getSupabaseConfigInfo();
  if (cfg.source === 'none') {
    cachedKey = '';
    cachedClient = null;
    return null;
  }
  const key = `${cfg.url}|${cfg.anonKey}`;
  if (cachedClient && cachedKey === key) return cachedClient;

  cachedKey = key;
  cachedClient = createClient(cfg.url, cfg.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      storageKey: 'on_tap_lop_5_auth_token_v1',
    },
  });
  return cachedClient;
}

export function saveRuntimeSupabaseConfig(url: string, anonKey: string): { ok: boolean; error?: string } {
  const cleanUrl = url.trim().replace(/\/+$/, '');
  const cleanKey = anonKey.trim();
  if (!cleanUrl || !cleanKey) {
    return { ok: false, error: 'Vui lòng nhập đầy đủ Project URL và Anon Key.' };
  }
  if (!/^https:\/\/.+\.supabase\.(co|in|net)/i.test(cleanUrl) && !/^https?:\/\//i.test(cleanUrl)) {
    return { ok: false, error: 'Project URL chưa hợp lệ (phải bắt đầu bằng https://).' };
  }
  try {
    localStorage.setItem(SUPABASE_CONFIG_KEY, JSON.stringify({ url: cleanUrl, anonKey: cleanKey }));
    cachedKey = '';
    cachedClient = null;
    return { ok: true };
  } catch {
    return { ok: false, error: 'Không lưu được cấu hình vào trình duyệt.' };
  }
}

export function clearRuntimeSupabaseConfig(): void {
  try {
    localStorage.removeItem(SUPABASE_CONFIG_KEY);
  } catch {
    // Ignore storage errors
  }
  cachedKey = '';
  cachedClient = null;
}

/**
 * Convert simple student username (e.g. "bean2016") into a synthetic email
 * so 5th-grade students don't need real email addresses, while real emails stay intact.
 */
export function normalizeLoginIdentifier(input: string): string {
  const raw = input.trim().toLowerCase();
  if (!raw) return '';
  if (raw.includes('@')) return raw;
  const clean = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9._-]/g, '');
  if (!clean) return '';
  return `${clean}@${SYNTHETIC_EMAIL_DOMAIN}`;
}

export function formatAccountHandle(email?: string | null): string {
  if (!email) return '';
  if (email.toLowerCase().endsWith(`@${SYNTHETIC_EMAIL_DOMAIN}`)) {
    return `@${email.slice(0, email.indexOf('@'))}`;
  }
  return email;
}
