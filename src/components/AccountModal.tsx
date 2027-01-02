import { useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  Flame,
  Lock,
  Star,
  Trash2,
  Unlock,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { AVATAR_OPTIONS } from '../hooks/useProgress';
import type { UserProfileMeta, UserProgress } from '../types';

interface AccountModalProps {
  open: boolean;
  onClose: () => void;
  users: UserProfileMeta[];
  activeUser: UserProfileMeta;
  progress: UserProgress;
  onCreateUser: (name: string, avatar: string, pin?: string) => UserProfileMeta;
  onSwitchUser: (userId: string, pinAttempt?: string) => { ok: boolean; error?: string };
  onUpdateActiveProfile: (patch: { name?: string; avatar?: string; pin?: string | null }) => void;
  onDeleteUser: (userId: string) => void;
  onExportData: (mode: 'current' | 'all') => void;
  onImportData: (jsonText: string, mode: 'new' | 'overwrite') => { ok: boolean; message: string };
}

type ModalTab = 'list' | 'create' | 'backup';

export function AccountModal({
  open,
  onClose,
  users,
  activeUser,
  progress,
  onCreateUser,
  onSwitchUser,
  onUpdateActiveProfile,
  onDeleteUser,
  onExportData,
  onImportData,
}: AccountModalProps) {
  const [tab, setTab] = useState<ModalTab>('list');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Create form state
  const [newName, setNewName] = useState('');
  const [newAvatar, setNewAvatar] = useState<string>('🦁');
  const [newPin, setNewPin] = useState('');

  // Edit active profile state
  const [editingActive, setEditingActive] = useState(false);
  const [editName, setEditName] = useState(progress.studentName);
  const [editPin, setEditPin] = useState(activeUser.pin || '');

  // PIN prompt for switching to locked profile
  const [pinTargetId, setPinTargetId] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');

  // Confirm delete state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Import state
  const [importMode, setImportMode] = useState<'new' | 'overwrite'>('new');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim();
    if (!cleanName) {
      setFeedback({ type: 'err', text: 'Vui lòng nhập tên người học.' });
      return;
    }
    const cleanPin = newPin.trim();
    if (cleanPin && !/^\d{4}$/.test(cleanPin)) {
      setFeedback({ type: 'err', text: 'Mã PIN (nếu đặt) phải gồm đúng 4 chữ số.' });
      return;
    }
    const created = onCreateUser(cleanName, newAvatar, cleanPin || undefined);
    setNewName('');
    setNewPin('');
    setTab('list');
    setFeedback({
      type: 'ok',
      text: `Đã tạo hồ sơ "${created.name}" và chuyển sang học ngay (tiến độ mới từ 0 sao)!`,
    });
  };

  const handleTrySwitch = (u: UserProfileMeta) => {
    if (u.id === activeUser.id) return;
    if (u.pin) {
      setPinTargetId(u.id);
      setPinInput('');
      setFeedback(null);
      return;
    }
    const res = onSwitchUser(u.id);
    if (res.ok) {
      setEditingActive(false);
      setFeedback({ type: 'ok', text: `Đã chuyển sang hồ sơ "${u.name}"!` });
    } else {
      setFeedback({ type: 'err', text: res.error || 'Không chuyển được hồ sơ.' });
    }
  };

  const handleSubmitPin = (u: UserProfileMeta) => {
    const res = onSwitchUser(u.id, pinInput);
    if (res.ok) {
      setPinTargetId(null);
      setPinInput('');
      setEditingActive(false);
      setFeedback({ type: 'ok', text: `Đã chuyển sang hồ sơ "${u.name}"!` });
    } else {
      setFeedback({ type: 'err', text: res.error || 'Mã PIN chưa đúng.' });
    }
  };

  const handleSaveActiveEdit = () => {
    const cleanPin = editPin.trim();
    if (cleanPin && !/^\d{4}$/.test(cleanPin)) {
      setFeedback({ type: 'err', text: 'Mã PIN (nếu đặt) phải gồm đúng 4 chữ số.' });
      return;
    }
    onUpdateActiveProfile({
      name: editName.trim() || progress.studentName,
      pin: cleanPin || null,
    });
    setEditingActive(false);
    setFeedback({ type: 'ok', text: 'Đã cập nhật thông tin hồ sơ!' });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const res = onImportData(text, importMode);
      setFeedback({ type: res.ok ? 'ok' : 'err', text: res.message });
      if (res.ok) setTab('list');
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Quản lý người học"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="clay-card relative w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 space-y-5 bg-white">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-blue-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-100 text-2xl">
              {progress.avatar || '🦊'}
            </div>
            <div>
              <h2 className="font-heading text-xl font-extrabold text-slate-900">
                Quản Lý Người Học
              </h2>
              <p className="text-xs font-medium text-slate-500">
                Đang học: <strong>{progress.studentName}</strong> • Tổng {users.length} hồ sơ riêng biệt
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ quản lý người học"
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 3 Tabs */}
        <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-blue-50 p-1">
          <button
            type="button"
            onClick={() => {
              setTab('list');
              setFeedback(null);
            }}
            className={`rounded-xl py-2 px-2 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
              tab === 'list' ? 'bg-[#2563EB] text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="h-4 w-4 shrink-0" />
            Danh sách ({users.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('create');
              setFeedback(null);
            }}
            className={`rounded-xl py-2 px-2 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
              tab === 'create'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserPlus className="h-4 w-4 shrink-0" />
            Thêm người học
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('backup');
              setFeedback(null);
            }}
            className={`rounded-xl py-2 px-2 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
              tab === 'backup'
                ? 'bg-amber-500 text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Download className="h-4 w-4 shrink-0" />
            Sao lưu / Chuyển máy
          </button>
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <div
            className={`rounded-2xl border px-3.5 py-2.5 text-xs font-semibold flex items-start gap-2 ${
              feedback.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            {feedback.type === 'ok' ? (
              <Check className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* --- TAB 1: LIST PROFILES --- */}
        {tab === 'list' && (
          <div className="space-y-3">
            {users.map((u) => {
              const isCurrent = u.id === activeUser.id;
              const isPinOpen = pinTargetId === u.id;
              const isDelConfirm = confirmDeleteId === u.id;

              return (
                <div
                  key={u.id}
                  className={`rounded-2xl border-2 p-4 space-y-3 ${
                    isCurrent
                      ? 'border-emerald-300 bg-emerald-50/40'
                      : 'border-[#DCE7FE] bg-[#F8FAFF]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white border border-blue-100 text-2xl">
                        {isCurrent ? progress.avatar || u.avatar : u.avatar}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-heading text-base font-extrabold text-slate-900 truncate">
                            {isCurrent ? progress.studentName : u.name}
                          </span>
                          {isCurrent && (
                            <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                              Đang học
                            </span>
                          )}
                          {u.pin && (
                            <span
                              title="Hồ sơ có khóa mã PIN"
                              className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800"
                            >
                              <Lock className="h-2.5 w-2.5" />
                              PIN
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex items-center gap-3 text-xs font-semibold text-slate-600">
                          <span className="inline-flex items-center gap-1">
                            <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                            {isCurrent ? progress.stars : u.stars} sao
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Flame className="h-3.5 w-3.5 text-rose-500" />
                            {isCurrent ? progress.streak : u.streak} ngày
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {isCurrent ? (
                        <button
                          type="button"
                          onClick={() => {
                            setEditName(progress.studentName);
                            setEditPin(activeUser.pin || '');
                            setEditingActive((v) => !v);
                          }}
                          className="rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-50"
                        >
                          {editingActive ? 'Đóng sửa' : 'Chỉnh sửa'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleTrySwitch(u)}
                          className="clay-btn clay-btn-primary px-3.5 py-1.5 text-xs font-extrabold"
                        >
                          Chọn học
                        </button>
                      )}

                      {users.length > 1 && (
                        isDelConfirm ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteUser(u.id);
                                setConfirmDeleteId(null);
                                setFeedback({ type: 'ok', text: `Đã xóa hồ sơ "${u.name}".` });
                              }}
                              className="rounded-xl bg-rose-600 px-2.5 py-1.5 text-xs font-bold text-white"
                            >
                              Xóa hẳn
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-600"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(u.id)}
                            aria-label={`Xóa hồ sơ ${u.name}`}
                            className="rounded-xl p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {/* PIN entry row */}
                  {isPinOpen && (
                    <div className="pt-2 border-t border-blue-200 flex flex-wrap items-center gap-2">
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={pinInput}
                        onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        onKeyDown={(e) => e.key === 'Enter' && handleSubmitPin(u)}
                        placeholder="Nhập mã PIN 4 số..."
                        className="flex-1 min-w-[140px] rounded-xl border-2 border-blue-300 bg-white px-3 py-1.5 text-sm font-bold tracking-widest focus:outline-none"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => handleSubmitPin(u)}
                        className="rounded-xl bg-[#2563EB] px-3.5 py-1.5 text-xs font-bold text-white"
                      >
                        Mở khóa
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPinTargetId(null);
                          setPinInput('');
                        }}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600"
                      >
                        Hủy
                      </button>
                    </div>
                  )}

                  {/* Active Profile Inline Editor */}
                  {isCurrent && editingActive && (
                    <div className="pt-3 border-t border-emerald-200 space-y-3">
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            Tên học sinh
                          </label>
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="w-full rounded-xl border-2 border-emerald-200 bg-white px-3 py-1.5 text-sm font-semibold focus:border-emerald-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            Mã PIN 4 số (để trống nếu không khóa)
                          </label>
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={4}
                              value={editPin}
                              onChange={(e) =>
                                setEditPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                              }
                              placeholder="Ví dụ: 1234"
                              className="w-full rounded-xl border-2 border-emerald-200 bg-white px-3 py-1.5 text-sm font-bold tracking-widest focus:border-emerald-500 focus:outline-none"
                            />
                            {editPin && (
                              <button
                                type="button"
                                onClick={() => setEditPin('')}
                                title="Xóa mã PIN"
                                className="rounded-xl border border-slate-200 bg-white px-2.5 text-slate-500 hover:text-rose-600"
                              >
                                <Unlock className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-bold text-slate-600 mb-1.5">
                          Chọn Avatar
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {AVATAR_OPTIONS.map((av) => (
                            <button
                              key={av}
                              type="button"
                              onClick={() => onUpdateActiveProfile({ avatar: av })}
                              className={`h-9 w-9 rounded-xl border-2 text-lg flex items-center justify-center ${
                                (progress.avatar || '🦊') === av
                                  ? 'border-emerald-600 bg-white scale-105'
                                  : 'border-slate-200 bg-white/70 hover:border-emerald-300'
                              }`}
                            >
                              {av}
                            </button>
                          ))}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleSaveActiveEdit}
                        className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-700"
                      >
                        Lưu thay đổi
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* --- TAB 2: CREATE PROFILE --- */}
        {tab === 'create' && (
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3.5 text-xs text-emerald-900">
              Mỗi người học mới sẽ có tiến độ hoàn toàn riêng biệt (bắt đầu từ <strong>0 sao</strong>,
              không ảnh hưởng đến tiến độ của các bạn khác trên cùng máy).
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Tên người học
              </label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ví dụ: Bé Minh Anh, Bé Hải Nam..."
                className="w-full rounded-xl border-2 border-[#DCE7FE] bg-[#F8FAFF] px-3.5 py-2.5 text-sm font-semibold focus:border-emerald-500 focus:bg-white focus:outline-none"
                required
                autoFocus
              />
            </div>

            <div>
              <div className="text-xs font-bold text-slate-700 mb-1.5">Chọn Avatar yêu thích</div>
              <div className="flex flex-wrap gap-2">
                {AVATAR_OPTIONS.map((av) => (
                  <button
                    key={av}
                    type="button"
                    onClick={() => setNewAvatar(av)}
                    className={`h-11 w-11 rounded-2xl border-2 text-2xl flex items-center justify-center ${
                      newAvatar === av
                        ? 'border-emerald-600 bg-emerald-50 scale-105'
                        : 'border-slate-200 bg-white hover:border-emerald-300'
                    }`}
                  >
                    {av}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Mã PIN 4 số bảo vệ hồ sơ (không bắt buộc)
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="Để trống nếu không cần khóa"
                className="w-full rounded-xl border-2 border-[#DCE7FE] bg-[#F8FAFF] px-3.5 py-2.5 text-sm font-bold tracking-widest focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="clay-btn w-full bg-emerald-600 py-3 text-sm font-extrabold text-white shadow-[0_4px_0_0_#15803d] inline-flex items-center justify-center gap-2"
            >
              <UserPlus className="h-4 w-4" />
              Tạo hồ sơ &amp; Bắt đầu học
            </button>
          </form>
        )}

        {/* --- TAB 3: BACKUP / TRANSFER --- */}
        {tab === 'backup' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 space-y-3">
              <div className="font-heading text-base font-extrabold text-slate-900 flex items-center gap-2">
                <Download className="h-4 w-4 text-[#2563EB]" />
                Xuất file sao lưu tiến độ (.json)
              </div>
              <p className="text-xs text-slate-600">
                Tải file về máy để lưu trữ an toàn hoặc gửi sang máy tính / điện thoại khác.
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => {
                    onExportData('current');
                    setFeedback({
                      type: 'ok',
                      text: `Đã tải xuống file tiến độ của "${progress.studentName}".`,
                    });
                  }}
                  className="clay-btn clay-btn-primary flex-1 py-2.5 px-4 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5"
                >
                  <Download className="h-4 w-4" />
                  Tải hồ sơ đang học
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onExportData('all');
                    setFeedback({
                      type: 'ok',
                      text: `Đã tải xuống file sao lưu cả ${users.length} hồ sơ.`,
                    });
                  }}
                  className="clay-btn flex-1 border-2 border-blue-200 bg-white py-2.5 px-4 text-xs sm:text-sm font-bold text-[#2563EB] hover:bg-blue-50 inline-flex items-center justify-center gap-1.5"
                >
                  <Download className="h-4 w-4" />
                  Tải tất cả ({users.length} hồ sơ)
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 space-y-3">
              <div className="font-heading text-base font-extrabold text-amber-950 flex items-center gap-2">
                <Upload className="h-4 w-4 text-amber-600" />
                Nhập file tiến độ từ máy khác (.json)
              </div>
              <div className="flex flex-wrap gap-2 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setImportMode('new')}
                  className={`rounded-xl px-3 py-1.5 border ${
                    importMode === 'new'
                      ? 'border-amber-600 bg-amber-500 text-slate-900'
                      : 'border-amber-200 bg-white text-slate-700'
                  }`}
                >
                  Tạo thành người học mới
                </button>
                <button
                  type="button"
                  onClick={() => setImportMode('overwrite')}
                  className={`rounded-xl px-3 py-1.5 border ${
                    importMode === 'overwrite'
                      ? 'border-rose-500 bg-rose-600 text-white'
                      : 'border-amber-200 bg-white text-slate-700'
                  }`}
                >
                  Ghi đè vào &quot;{progress.studentName}&quot;
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="clay-btn w-full bg-white border-2 border-amber-300 py-2.5 px-4 text-sm font-extrabold text-amber-950 hover:bg-amber-100 inline-flex items-center justify-center gap-2"
              >
                <Upload className="h-4 w-4" />
                Chọn file tiến độ (.json) để nhập
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
