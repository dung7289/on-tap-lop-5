import { useState } from 'react';
import {
  BookOpen,
  Check,
  ClipboardCheck,
  Cloud,
  Flame,
  GraduationCap,
  Home,
  Library,
  Loader2,
  Pencil,
  Sparkles,
  Star,
  UserCircle2,
} from 'lucide-react';
import type { AppTab, SyncStatus, UserProgress } from '../types';

interface LayoutProps {
  activeTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
  progress: UserProgress;
  onUpdateName: (name: string) => void;
  accountLabel?: string;
  isSignedIn: boolean;
  syncStatus: SyncStatus;
  onOpenAccount: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: AppTab; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Trang chủ', shortLabel: 'Trang chủ', icon: Home },
  { id: 'quiz', label: 'Luyện Trắc Nghiệm', shortLabel: 'Trắc nghiệm', icon: Sparkles },
  { id: 'topics', label: 'Toán Cơ Bản & Nâng Cao', shortLabel: 'Toán CB/NC', icon: BookOpen },
  { id: 'exam', label: 'Phòng Thi Thử', shortLabel: 'Thi thử', icon: ClipboardCheck },
  { id: 'library', label: 'Thư Viện & Tập Làm Văn', shortLabel: 'Thư viện', icon: Library },
];

export function Layout({
  activeTab,
  onChangeTab,
  progress,
  onUpdateName,
  accountLabel,
  isSignedIn,
  syncStatus,
  onOpenAccount,
  children,
}: LayoutProps) {
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(progress.studentName);

  const commitName = () => {
    onUpdateName(nameInput);
    setEditingName(false);
  };

  return (
    <div className="min-h-screen bg-[#EFF6FF] text-[#0F172A] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-72 lg:flex-col lg:fixed lg:inset-y-0 border-r-2 border-[#DCE7FE] bg-white px-4 py-5 shadow-sm z-20">
        <div className="flex items-center gap-3 px-2 pb-5 border-b border-blue-100">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#2563EB] text-white shadow-[0_4px_0_0_#1D4ED8]">
            <GraduationCap className="h-7 w-7" />
          </div>
          <div>
            <div className="font-heading text-xl font-extrabold leading-tight text-[#2563EB]">
              Ôn Thi Lớp 5
            </div>
            <div className="text-xs font-medium text-slate-500">
              Nguyễn Đăng Đạo &amp; Lê Quý Đôn
            </div>
          </div>
        </div>

        {/* Student Profile Mini Card */}
        <div className="mt-4 rounded-2xl border-2 border-blue-100 bg-[#F1F5FD] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            {editingName ? (
              <div className="flex flex-1 items-center gap-1.5">
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && commitName()}
                  className="w-full rounded-lg border border-blue-300 bg-white px-2 py-1 text-sm font-semibold"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={commitName}
                  aria-label="Lưu tên"
                  className="rounded-lg bg-blue-600 p-1.5 text-white hover:bg-blue-700"
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2 min-w-0">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white border border-blue-100 text-lg">
                    {progress.avatar || '🦊'}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-slate-900">
                      {progress.studentName}
                    </div>
                    <div className="flex items-center gap-1 text-[10px] font-bold">
                      {isSignedIn ? (
                        syncStatus === 'syncing' ? (
                          <span className="inline-flex items-center gap-1 text-[#2563EB]">
                            <Loader2 className="h-2.5 w-2.5 animate-spin" />
                            Đang đồng bộ...
                          </span>
                        ) : syncStatus === 'error' ? (
                          <span className="text-rose-600">Lỗi đồng bộ</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-700">
                            <Cloud className="h-2.5 w-2.5" />
                            {accountLabel || 'Đám mây'}
                          </span>
                        )
                      ) : (
                        <span className="text-slate-500">Đang lưu trên máy</span>
                      )}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setNameInput(progress.studentName);
                    setEditingName(true);
                  }}
                  aria-label="Đổi tên học sinh"
                  className="rounded-lg p-1 text-slate-500 hover:bg-white hover:text-blue-600 shrink-0"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-amber-800 border border-amber-200">
              <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
              {progress.stars} sao
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-1 text-rose-800 border border-rose-200">
              <Flame className="h-3.5 w-3.5 text-rose-500" />
              {progress.streak} ngày
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenAccount}
            className={`w-full rounded-xl border px-3 py-1.5 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
              isSignedIn
                ? 'border-blue-200 bg-white text-[#2563EB] hover:bg-blue-50'
                : 'border-[#2563EB] bg-[#2563EB] text-white hover:bg-blue-700'
            }`}
          >
            <UserCircle2 className="h-3.5 w-3.5" />
            {isSignedIn ? 'Tài khoản & Đổi học sinh' : 'Đăng nhập / Đồng bộ'}
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="mt-5 flex-1 space-y-1.5" aria-label="Điều hướng chính">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                className={`w-full flex items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm font-semibold transition-all ${
                  active
                    ? 'bg-[#2563EB] text-white shadow-[0_4px_0_0_#1D4ED8]'
                    : 'text-slate-700 hover:bg-[#EFF6FF] hover:text-[#2563EB]'
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-4 rounded-2xl border border-blue-100 bg-blue-50/70 p-3 text-xs text-slate-600">
          {isSignedIn
            ? 'Tiến độ đang đồng bộ tự động lên đám mây theo tài khoản học sinh.'
            : 'Hiện đang lưu trên trình duyệt này. Bấm "Đăng nhập / Đồng bộ" để lưu đám mây cho nhiều bé.'}
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="lg:hidden sticky top-0 z-20 flex items-center justify-between border-b-2 border-[#DCE7FE] bg-white/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2563EB] text-white">
            <GraduationCap className="h-5 w-5" />
          </div>
          <span className="font-heading text-lg font-extrabold text-[#2563EB]">Ôn Thi Lớp 5</span>
        </div>
        <div className="flex items-center gap-2 text-xs font-bold">
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-amber-800">
            <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
            {progress.stars}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-1 text-rose-800">
            <Flame className="h-3.5 w-3.5 text-rose-500" />
            {progress.streak}
          </span>
          <button
            type="button"
            onClick={onOpenAccount}
            aria-label="Tài khoản học sinh"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-blue-200 bg-blue-50 text-base"
          >
            {progress.avatar || '🦊'}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 lg:pl-72 pb-24 lg:pb-10">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">{children}</div>
      </main>

      {/* Mobile Bottom Nav (5 items) */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 grid grid-cols-5 border-t-2 border-[#DCE7FE] bg-white px-1 py-1.5 shadow-[0_-4px_12px_rgba(37,99,235,0.08)]"
        aria-label="Thanh điều hướng nhanh"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold transition ${
                active ? 'text-[#2563EB] bg-blue-50' : 'text-slate-500'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="truncate max-w-full px-1">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
