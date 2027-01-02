import { useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  AlertCircle,
  Check,
  Cloud,
  CloudOff,
  Copy,
  Database,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  Settings,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import {
  AVATAR_OPTIONS,
  SUPABASE_SCHEMA_SQL,
  formatAccountHandle,
} from '../lib/supabase';
import type { SyncStatus, UserProgress } from '../types';

interface AccountModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  authLoading: boolean;
  configured: boolean;
  configSource: 'env' | 'local' | 'none';
  configUrl: string;
  authError: string | null;
  clearAuthError: () => void;
  progress: UserProgress;
  syncStatus: SyncStatus;
  syncError: string | null;
  lastSyncedAt: string | null;
  hasGuestLocalData: boolean;
  onSignIn: (identifier: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  onSignUp: (
    identifier: string,
    password: string,
    studentName: string,
    avatar: string
  ) => Promise<{ ok: boolean; error?: string; needsConfirm?: boolean; message?: string }>;
  onSignOut: () => Promise<void>;
  onSaveConfig: (url: string, anonKey: string) => { ok: boolean; error?: string };
  onClearConfig: () => void;
  onSyncNow: () => Promise<boolean>;
  onImportGuestData: () => Promise<boolean>;
  onUpdateName: (name: string) => void;
  onUpdateAvatar: (avatar: string) => void;
}

export function AccountModal({
  open,
  onClose,
  user,
  authLoading,
  configured,
  configSource,
  configUrl,
  authError,
  clearAuthError,
  progress,
  syncStatus,
  syncError,
  lastSyncedAt,
  hasGuestLocalData,
  onSignIn,
  onSignUp,
  onSaveConfig,
  onClearConfig,
  onSignOut,
  onSyncNow,
  onImportGuestData,
  onUpdateName,
  onUpdateAvatar,
}: AccountModalProps) {
  const [authTab, setAuthTab] = useState<'login' | 'signup'>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [studentNameInput, setStudentNameInput] = useState('');
  const [signupAvatar, setSignupAvatar] = useState<string>('🦊');
  const [submitting, setSubmitting] = useState(false);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [showSetup, setShowSetup] = useState(false);
  const [urlInput, setUrlInput] = useState(configUrl || '');
  const [anonKeyInput, setAnonKeyInput] = useState('');
  const [copiedSql, setCopiedSql] = useState(false);
  const [nameEdit, setNameEdit] = useState(progress.studentName);
  const [editingProfileName, setEditingProfileName] = useState(false);

  if (!open) return null;

  const doneTopicsCount = progress.completedDocIds.length;
  const doneQuizCount = Object.keys(progress.completedQuizSets).length;

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_SCHEMA_SQL);
      setCopiedSql(true);
      window.setTimeout(() => setCopiedSql(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInfoMsg(null);
    setSubmitting(true);
    const res = await onSignIn(identifier, password);
    setSubmitting(false);
    if (res.ok) {
      setPassword('');
      setInfoMsg('Đăng nhập thành công! Tiến độ học đang được đồng bộ...');
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInfoMsg(null);
    setSubmitting(true);
    const res = await onSignUp(identifier, password, studentNameInput, signupAvatar);
    setSubmitting(false);
    if (res.ok) {
      setPassword('');
      if (res.needsConfirm) {
        setInfoMsg(res.message || 'Đã tạo tài khoản!');
      } else {
        setInfoMsg('Tạo tài khoản thành công! Bé có thể bắt đầu học ngay.');
      }
    }
  };

  const handleSaveSupabaseConfig = (e: React.FormEvent) => {
    e.preventDefault();
    setInfoMsg(null);
    const res = onSaveConfig(urlInput, anonKeyInput);
    if (res.ok) {
      setShowSetup(false);
      setAnonKeyInput('');
      setInfoMsg('Đã kết nối Supabase! Bây giờ bạn có thể đăng nhập hoặc tạo tài khoản học sinh.');
    }
  };

  const showConfigPanel = !configured || showSetup;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Quản lý tài khoản học sinh"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="clay-card relative w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-5 bg-white">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-blue-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-100 text-2xl">
              {user ? progress.avatar || '🦊' : configured ? '☁️' : '👤'}
            </div>
            <div>
              <h2 className="font-heading text-xl font-extrabold text-slate-900">
                {user
                  ? 'Tài Khoản Học Sinh'
                  : showConfigPanel
                  ? 'Kết Nối Đám Mây Supabase'
                  : 'Đăng Nhập / Đổi Tài Khoản'}
              </h2>
              <p className="text-xs font-medium text-slate-500">
                {user
                  ? `${formatAccountHandle(user.email)} • Đồng bộ nhiều thiết bị`
                  : 'Mỗi học sinh lưu tiến độ riêng biệt trên đám mây'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ tài khoản"
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Alerts */}
        {authError && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800 flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{authError}</span>
          </div>
        )}
        {infoMsg && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 flex items-start gap-2">
            <Check className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>{infoMsg}</span>
          </div>
        )}

        {/* --- STATE 1: LOGGED IN --- */}
        {user && !showConfigPanel && (
          <div className="space-y-4">
            {/* Sync Status Bar */}
            <div
              className={`rounded-2xl border p-3.5 flex flex-wrap items-center justify-between gap-2 ${
                syncStatus === 'synced'
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                  : syncStatus === 'error'
                  ? 'border-rose-200 bg-rose-50/70 text-rose-900'
                  : 'border-blue-200 bg-blue-50/70 text-blue-900'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-bold">
                {syncStatus === 'syncing' ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" />
                ) : syncStatus === 'synced' ? (
                  <Cloud className="h-4 w-4 text-emerald-600" />
                ) : (
                  <CloudOff className="h-4 w-4 text-rose-600" />
                )}
                <span>
                  {syncStatus === 'syncing'
                    ? 'Đang đồng bộ lên đám mây...'
                    : syncStatus === 'synced'
                    ? `Đã đồng bộ${
                        lastSyncedAt
                          ? ` (${new Date(lastSyncedAt).toLocaleTimeString('vi-VN', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })})`
                          : ''
                      }`
                    : `Lỗi đồng bộ: ${syncError || 'Chưa rõ'}`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void onSyncNow()}
                className="inline-flex items-center gap-1 rounded-xl bg-white border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Đồng bộ ngay
              </button>
            </div>

            {/* Name & Avatar */}
            <div className="rounded-2xl border border-blue-100 bg-[#F8FAFF] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Tên hiển thị của bé
                </span>
                {editingProfileName ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={nameEdit}
                      onChange={(e) => setNameEdit(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          onUpdateName(nameEdit);
                          setEditingProfileName(false);
                        }
                      }}
                      className="rounded-lg border border-blue-300 bg-white px-2.5 py-1 text-sm font-semibold"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateName(nameEdit);
                        setEditingProfileName(false);
                      }}
                      className="rounded-lg bg-[#2563EB] px-2.5 py-1 text-xs font-bold text-white"
                    >
                      Lưu
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setNameEdit(progress.studentName);
                      setEditingProfileName(true);
                    }}
                    className="text-sm font-extrabold text-[#2563EB] hover:underline"
                  >
                    {progress.studentName} (Đổi)
                  </button>
                )}
              </div>

              <div>
                <div className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
                  Chọn biểu tượng yêu thích
                </div>
                <div className="flex flex-wrap gap-2">
                  {AVATAR_OPTIONS.map((av) => (
                    <button
                      key={av}
                      type="button"
                      onClick={() => onUpdateAvatar(av)}
                      className={`h-10 w-10 rounded-xl border-2 text-xl flex items-center justify-center transition ${
                        (progress.avatar || '🦊') === av
                          ? 'border-[#2563EB] bg-blue-100 scale-105'
                          : 'border-slate-200 bg-white hover:border-blue-300'
                      }`}
                    >
                      {av}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Quick Stats */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-center">
                <div className="font-heading text-lg font-extrabold text-amber-700">{progress.stars}</div>
                <div className="text-[11px] font-semibold text-amber-800">Sao</div>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-center">
                <div className="font-heading text-lg font-extrabold text-rose-700">{progress.streak}</div>
                <div className="text-[11px] font-semibold text-rose-800">Ngày liên tiếp</div>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-center">
                <div className="font-heading text-lg font-extrabold text-emerald-700">{doneTopicsCount}</div>
                <div className="text-[11px] font-semibold text-emerald-800">Chủ đề xong</div>
              </div>
              <div className="rounded-xl border border-blue-200 bg-blue-50 p-2.5 text-center">
                <div className="font-heading text-lg font-extrabold text-[#2563EB]">{doneQuizCount}</div>
                <div className="text-[11px] font-semibold text-blue-800">Đề TN đã làm</div>
              </div>
            </div>

            {/* Import Guest Data */}
            {hasGuestLocalData && (
              <div className="rounded-2xl border border-amber-300 bg-amber-50/70 p-3.5 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-amber-950 flex-1">
                  Phát hiện tiến độ cũ đang lưu trên trình duyệt này. Bạn có muốn chép vào tài khoản{' '}
                  <strong>{progress.studentName}</strong> không?
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await onImportGuestData();
                    if (ok) {
                      setInfoMsg('Đã chép tiến độ cũ trên máy lên tài khoản đám mây!');
                    }
                  }}
                  className="clay-btn inline-flex items-center gap-1.5 bg-amber-500 px-3 py-2 text-xs font-bold text-slate-900"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Nhập tiến độ cũ
                </button>
              </div>
            )}

            {/* Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-blue-100">
              {configSource === 'local' && (
                <button
                  type="button"
                  onClick={() => setShowSetup(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-800"
                >
                  <Settings className="h-3.5 w-3.5" />
                  Cấu hình Supabase
                </button>
              )}
              <button
                type="button"
                onClick={async () => {
                  await onSignOut();
                  setInfoMsg('Đã đăng xuất. Bạn có thể đăng nhập bằng tài khoản học sinh khác.');
                }}
                className="clay-btn ml-auto inline-flex items-center gap-2 bg-rose-600 px-4 py-2.5 text-sm font-bold text-white shadow-[0_3px_0_0_#be123c]"
              >
                <LogOut className="h-4 w-4" />
                Đăng xuất / Đổi học sinh
              </button>
            </div>
          </div>
        )}

        {/* --- STATE 2: SUPABASE CONFIGURED, NOT LOGGED IN --- */}
        {!user && !showConfigPanel && (
          <div className="space-y-4">
            {authLoading ? (
              <div className="py-8 flex flex-col items-center gap-2 text-sm text-slate-600">
                <Loader2 className="h-7 w-7 animate-spin text-[#2563EB]" />
                Đang kiểm tra phiên đăng nhập...
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2 rounded-2xl bg-blue-50 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('login');
                      clearAuthError();
                      setInfoMsg(null);
                    }}
                    className={`rounded-xl py-2.5 text-sm font-extrabold inline-flex items-center justify-center gap-1.5 ${
                      authTab === 'login'
                        ? 'bg-[#2563EB] text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <LogIn className="h-4 w-4" />
                    Đăng nhập
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('signup');
                      clearAuthError();
                      setInfoMsg(null);
                    }}
                    className={`rounded-xl py-2.5 text-sm font-extrabold inline-flex items-center justify-center gap-1.5 ${
                      authTab === 'signup'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <UserPlus className="h-4 w-4" />
                    Tạo tài khoản mới
                  </button>
                </div>

                {authTab === 'login' ? (
                  <form onSubmit={handleLoginSubmit} className="space-y-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Tên đăng nhập hoặc Email
                      </label>
                      <input
                        type="text"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="Ví dụ: minhanh2016 hoặc email@..."
                        className="w-full rounded-xl border-2 border-[#DCE7FE] bg-[#F8FAFF] px-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:bg-white focus:outline-none"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Mật khẩu</label>
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Nhập mật khẩu"
                        className="w-full rounded-xl border-2 border-[#DCE7FE] bg-[#F8FAFF] px-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:bg-white focus:outline-none"
                        required
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="clay-btn clay-btn-primary w-full py-3 text-sm font-extrabold inline-flex items-center justify-center gap-2 disabled:opacity-60"
                    >
                      {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                      Đăng nhập
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleSignupSubmit} className="space-y-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Tên hiển thị của bé
                      </label>
                      <input
                        type="text"
                        value={studentNameInput}
                        onChange={(e) => setStudentNameInput(e.target.value)}
                        placeholder="Ví dụ: Bé Minh Anh"
                        className="w-full rounded-xl border-2 border-[#DCE7FE] bg-[#F8FAFF] px-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:bg-white focus:outline-none"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Tên đăng nhập (không dấu, không khoảng trắng) hoặc Email
                      </label>
                      <input
                        type="text"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="Ví dụ: minhanh2016"
                        className="w-full rounded-xl border-2 border-[#DCE7FE] bg-[#F8FAFF] px-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:bg-white focus:outline-none"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Mật khẩu (tối thiểu 6 ký tự)
                      </label>
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Ít nhất 6 ký tự"
                        className="w-full rounded-xl border-2 border-[#DCE7FE] bg-[#F8FAFF] px-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:bg-white focus:outline-none"
                        required
                      />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-700 mb-1.5">Chọn Avatar</div>
                      <div className="flex flex-wrap gap-2">
                        {AVATAR_OPTIONS.map((av) => (
                          <button
                            key={av}
                            type="button"
                            onClick={() => setSignupAvatar(av)}
                            className={`h-9 w-9 rounded-xl border-2 text-lg flex items-center justify-center ${
                              signupAvatar === av
                                ? 'border-emerald-600 bg-emerald-50'
                                : 'border-slate-200 bg-white'
                            }`}
                          >
                            {av}
                          </button>
                        ))}
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="clay-btn w-full bg-emerald-600 py-3 text-sm font-extrabold text-white shadow-[0_4px_0_0_#15803d] inline-flex items-center justify-center gap-2 disabled:opacity-60"
                    >
                      {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                      Tạo tài khoản &amp; Bắt đầu học
                    </button>
                  </form>
                )}

                {configSource === 'local' && (
                  <div className="pt-2 border-t border-blue-100 flex items-center justify-between text-xs text-slate-500">
                    <span>Đang dùng cấu hình nhập trên trình duyệt này</span>
                    <button
                      type="button"
                      onClick={() => setShowSetup(true)}
                      className="font-bold text-[#2563EB] hover:underline"
                    >
                      Chỉnh sửa
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* --- STATE 3: SUPABASE NOT CONFIGURED YET --- */}
        {showConfigPanel && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-950 space-y-2 leading-relaxed">
              <div className="flex items-center gap-1.5 font-extrabold text-sm text-amber-900">
                <Database className="h-4 w-4" />
                Hướng dẫn 3 bước bật Đồng bộ Đám mây (miễn phí)
              </div>
              <ol className="list-decimal pl-5 space-y-1">
                <li>
                  Tạo 1 project miễn phí tại{' '}
                  <a
                    href="https://supabase.com"
                    target="_blank"
                    rel="noreferrer"
                    className="font-bold underline text-[#2563EB]"
                  >
                    supabase.com
                  </a>
                  . Trong <strong>Authentication → Providers → Email</strong>, tắt{' '}
                  <em>Confirm email</em> để bé đăng nhập ngay bằng tên ngắn.
                </li>
                <li>
                  Mở <strong>SQL Editor → New query</strong>, dán lệnh SQL bên dưới rồi bấm{' '}
                  <strong>Run</strong>.
                </li>
                <li>
                  Vào <strong>Project Settings → API</strong>, copy <strong>Project URL</strong> và{' '}
                  <strong>anon public key</strong> dán vào form bên dưới (hoặc gửi cho mình gắn cố
                  định lên GitHub Pages để mọi thiết bị tự động kết nối).
                </li>
              </ol>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl border border-blue-200 bg-[#F8FAFF] px-3.5 py-2.5">
              <span className="text-xs font-bold text-slate-700">
                Lệnh SQL tạo bảng <code>student_progress</code> (bảo mật RLS)
              </span>
              <button
                type="button"
                onClick={() => void handleCopySql()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700"
              >
                {copiedSql ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedSql ? 'Đã chép!' : 'Sao chép SQL'}
              </button>
            </div>

            <form onSubmit={handleSaveSupabaseConfig} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Supabase Project URL
                </label>
                <input
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://xyzcompany.supabase.co"
                  className="w-full rounded-xl border-2 border-[#DCE7FE] bg-[#F8FAFF] px-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Supabase Anon Public Key
                </label>
                <input
                  type="text"
                  value={anonKeyInput}
                  onChange={(e) => setAnonKeyInput(e.target.value)}
                  placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                  className="w-full rounded-xl border-2 border-[#DCE7FE] bg-[#F8FAFF] px-3.5 py-2.5 text-sm font-mono focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  required
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                {configured && (
                  <button
                    type="button"
                    onClick={() => {
                      onClearConfig();
                      setShowSetup(false);
                    }}
                    className="text-xs font-bold text-rose-600 hover:underline"
                  >
                    Ngắt kết nối
                  </button>
                )}
                <div className="flex gap-2 ml-auto">
                  {configured && (
                    <button
                      type="button"
                      onClick={() => setShowSetup(false)}
                      className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
                    >
                      Quay lại
                    </button>
                  )}
                  <button
                    type="submit"
                    className="clay-btn clay-btn-primary px-5 py-2.5 text-sm font-extrabold"
                  >
                    Lưu &amp; Kết nối
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
