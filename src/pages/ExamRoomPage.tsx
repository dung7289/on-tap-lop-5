import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  Pause,
  Play,
  RotateCcw,
  Search,
} from 'lucide-react';
import { DocumentViewer } from '../components/DocumentViewer';
import { foldVietnamese } from '../hooks/useAppData';
import type { CatalogData, CatalogItem, GroupId, Subject, UserProgress } from '../types';

interface ExamRoomPageProps {
  catalog: CatalogData;
  byId: Map<string, CatalogItem>;
  progress: UserProgress;
  onRecordSelfScore: (title: string, subject: Subject, score: number, examDocId: string) => void;
  onSavePageBookmark: (docId: string, page: number) => void;
}

const EXAM_GROUPS: { id: 'all' | GroupId; label: string }[] = [
  { id: 'all', label: 'Tất cả bộ đề' },
  { id: 'nguyen_dang_dao', label: 'Nguyễn Đăng Đạo (2019–2025)' },
  { id: 'le_quy_don_clc', label: 'Lê Quý Đôn CLC (2023–2025)' },
  { id: 'de_thi_thu_toan', label: '20 Đề thi thử Toán' },
  { id: 'de_tham_khao_cac_tinh', label: 'Đề các tỉnh khác (7 tỉnh)' },
];

export function ExamRoomPage({
  catalog,
  byId,
  progress,
  onRecordSelfScore,
  onSavePageBookmark,
}: ExamRoomPageProps) {
  const [groupFilter, setGroupFilter] = useState<'all' | GroupId>('all');
  const [subjectFilter, setSubjectFilter] = useState<'all' | Subject>('all');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [doneFilter, setDoneFilter] = useState<'all' | 'todo' | 'done'>('all');
  const [hideDuplicates, setHideDuplicates] = useState<boolean>(true);
  const [search, setSearch] = useState('');
  const [activeExamId, setActiveExamId] = useState<string | null>(null);

  // Exam timer & scratchpad state
  const [durationMin, setDurationMin] = useState<number>(40);
  const [remainingSec, setRemainingSec] = useState<number>(40 * 60);
  const [running, setRunning] = useState<boolean>(false);
  const [submitted, setSubmitted] = useState<boolean>(false);
  const [scratchPad, setScratchPad] = useState<Record<number, string>>({});
  const [selfScoreInput, setSelfScoreInput] = useState<string>('8.5');
  const [scoreSavedMsg, setScoreSavedMsg] = useState<boolean>(false);

  const examItems = useMemo(() => {
    return catalog.items.filter(
      (it) =>
        (it.groupId === 'nguyen_dang_dao' ||
          it.groupId === 'le_quy_don_clc' ||
          it.groupId === 'de_thi_thu_toan' ||
          it.groupId === 'de_tham_khao_cac_tinh') &&
        (it.role === 'de_thi' || it.role === 'de_va_dap_an')
    );
  }, [catalog.items]);

  const years = useMemo(() => {
    const s = new Set<string>();
    for (const it of examItems) {
      if (it.schoolYear) s.add(it.schoolYear);
    }
    return Array.from(s).sort().reverse();
  }, [examItems]);

  const filteredExams = useMemo(() => {
    const q = foldVietnamese(search);
    return examItems.filter((it) => {
      if (hideDuplicates && it.duplicateOfId) return false;
      if (groupFilter !== 'all' && it.groupId !== groupFilter) return false;
      if (subjectFilter !== 'all' && it.subject !== subjectFilter) return false;
      if (yearFilter !== 'all' && it.schoolYear !== yearFilter) return false;
      const isDone = Boolean(progress.completedExamIds[it.id]);
      if (doneFilter === 'done' && !isDone) return false;
      if (doneFilter === 'todo' && isDone) return false;
      if (q && !foldVietnamese(it.title).includes(q) && !foldVietnamese(it.excerpt || '').includes(q)) {
        return false;
      }
      return true;
    });
  }, [examItems, hideDuplicates, groupFilter, subjectFilter, yearFilter, doneFilter, progress.completedExamIds, search]);

  useEffect(() => {
    if (!running || submitted) return;
    const t = setInterval(() => {
      setRemainingSec((s) => {
        if (s <= 1) {
          setRunning(false);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [running, submitted]);

  const openExam = (doc: CatalogItem) => {
    const mins = doc.subject === 'Tiếng Việt' && doc.groupId === 'le_quy_don_clc' ? 60 : 40;
    setActiveExamId(doc.id);
    setDurationMin(mins);
    setRemainingSec(mins * 60);
    setRunning(false);
    setSubmitted(false);
    setScratchPad({});
    setScoreSavedMsg(false);
  };

  const activeExam = activeExamId ? byId.get(activeExamId) || null : null;

  if (activeExam) {
    const pairedAnswers = (activeExam.pairedDocIds || [])
      .map((id) => byId.get(id))
      .filter((x): x is CatalogItem => Boolean(x));
    const mm = String(Math.floor(remainingSec / 60)).padStart(2, '0');
    const ss = String(remainingSec % 60).padStart(2, '0');

    return (
      <div className="space-y-4">
        {/* Exam Header & Timer */}
        <div className="clay-card flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveExamId(null)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-[#2563EB] hover:bg-blue-100"
            >
              <ArrowLeft className="h-4 w-4" />
              Danh sách đề
            </button>
            <div>
              <h1 className="font-heading text-lg font-bold text-slate-900">{activeExam.title}</h1>
              <div className="text-xs text-slate-500">
                {activeExam.groupName} • {activeExam.subject}
                {activeExam.schoolYear ? ` • ${activeExam.schoolYear}` : ''}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={durationMin}
              onChange={(e) => {
                const m = Number(e.target.value);
                setDurationMin(m);
                setRemainingSec(m * 60);
                setRunning(false);
              }}
              aria-label="Thời gian thi"
              className="rounded-xl border border-blue-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-700"
            >
              <option value={30}>30 phút</option>
              <option value={40}>40 phút</option>
              <option value={45}>45 phút</option>
              <option value={60}>60 phút</option>
            </select>

            <div
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-extrabold ${
                remainingSec < 300 ? 'bg-rose-100 text-rose-700' : 'bg-blue-50 text-[#2563EB]'
              }`}
            >
              <Clock className="h-4 w-4" />
              {mm}:{ss}
            </div>

            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-blue-50"
            >
              {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {running ? 'Tạm dừng' : 'Bắt đầu bấm giờ'}
            </button>

            <button
              type="button"
              onClick={() => {
                setRemainingSec(durationMin * 60);
                setRunning(false);
              }}
              aria-label="Đặt lại đồng hồ"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            >
              <RotateCcw className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setSubmitted(true);
                setRunning(false);
              }}
              className="clay-btn clay-btn-secondary px-4 py-2 text-sm"
            >
              {submitted ? 'Đang xem Đáp án / Tự chấm' : 'Nộp bài & Xem Đáp án'}
            </button>
          </div>
        </div>

        {/* Main Exam Viewer + Answer Scratchpad */}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-4">
          <div className="xl:col-span-3">
            <DocumentViewer
              doc={activeExam}
              byId={byId}
              allItems={catalog.items}
              onSelectDoc={(d) => openExam(d)}
              savedPage={progress.pageBookmarks[activeExam.id]}
              onSavePage={onSavePageBookmark}
              splitAnswerDoc={submitted && pairedAnswers.length > 0 ? pairedAnswers[0] : null}
              heightClass="h-[74vh] min-h-[520px]"
            />
          </div>

          <aside className="clay-card p-4 flex flex-col gap-4">
            <div>
              <h2 className="font-heading text-base font-bold text-slate-900">
                Phiếu trả lời / Nháp (Câu 1–24)
              </h2>
              <p className="text-xs text-slate-500">
                Bé chọn nhanh A/B/C/D vào phiếu khi làm đề để dễ đối chiếu với Hướng dẫn chấm.
              </p>
            </div>

            <div className="grid grid-cols-1 2xl:grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1">
              {Array.from({ length: 24 }, (_, idx) => idx + 1).map((num) => (
                <div
                  key={num}
                  className="flex items-center justify-between gap-1.5 rounded-xl border border-blue-100 bg-blue-50/50 px-2.5 py-1.5"
                >
                  <span className="text-xs font-bold text-slate-600 shrink-0">{num}.</span>
                  <div className="flex gap-1 shrink-0">
                    {(['A', 'B', 'C', 'D'] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          setScratchPad((prev) => ({
                            ...prev,
                            [num]: prev[num] === opt ? '' : opt,
                          }))
                        }
                        className={`h-6 w-6 rounded-lg text-[11px] font-bold transition ${
                          scratchPad[num] === opt
                            ? 'bg-[#2563EB] text-white'
                            : 'bg-white text-slate-600 border border-slate-200 hover:bg-blue-100'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Self-grade box */}
            <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/60 p-3.5 space-y-2.5">
              <div className="text-xs font-bold text-emerald-900">
                Lưu điểm tự chấm vào Lịch sử (+15 sao)
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={10}
                  step={0.25}
                  value={selfScoreInput}
                  onChange={(e) => setSelfScoreInput(e.target.value)}
                  className="w-24 rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-sm font-bold text-slate-900"
                />
                <span className="text-xs font-semibold text-slate-600">/ 10 điểm</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const val = Math.max(0, Math.min(10, Number.parseFloat(selfScoreInput) || 0));
                  onRecordSelfScore(activeExam.title, activeExam.subject, val, activeExam.id);
                  setScoreSavedMsg(true);
                }}
                className="clay-btn w-full bg-emerald-600 py-2 text-xs font-bold text-white shadow-[0_3px_0_0_#15803d]"
              >
                {scoreSavedMsg ? 'Đã lưu điểm!' : 'Lưu điểm & Nhận 15 sao'}
              </button>
            </div>
          </aside>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-slate-900">
            Phòng Thi Thử &amp; Luyện Đề Các Năm
          </h1>
          <p className="text-sm text-slate-600">
            Đầy đủ đề thi Nguyễn Đăng Đạo (2019–2025), Lê Quý Đôn CLC (2023–2025) và 20 đề thi thử
            Toán kèm Hướng dẫn chấm.
          </p>
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 bg-white px-3.5 py-2 rounded-xl border border-blue-200">
          <input
            type="checkbox"
            checked={hideDuplicates}
            onChange={(e) => setHideDuplicates(e.target.checked)}
            className="h-4 w-4 rounded accent-[#2563EB]"
          />
          Ẩn các file trùng lặp ({examItems.length - filteredExams.length} mục đã lọc/ẩn)
        </label>
      </div>

      {/* Group tabs */}
      <div className="flex flex-wrap gap-2">
        {EXAM_GROUPS.map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => setGroupFilter(g.id)}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
              groupFilter === g.id
                ? 'bg-[#2563EB] text-white shadow-[0_3px_0_0_#1D4ED8]'
                : 'bg-white text-slate-700 border border-blue-200 hover:bg-blue-50'
            }`}
          >
            {g.label}
          </button>
        ))}
      </div>

      {/* Filters row */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm đề thi theo tên, mã đề, nội dung..."
            className="w-full rounded-2xl border-2 border-[#DCE7FE] bg-white py-2.5 pl-10 pr-4 text-sm focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value as 'all' | Subject)}
          aria-label="Lọc theo môn học"
          className="rounded-2xl border-2 border-[#DCE7FE] bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700"
        >
          <option value="all">Tất cả môn</option>
          <option value="Toán">Toán</option>
          <option value="Tiếng Việt">Tiếng Việt</option>
          <option value="Tiếng Anh">Tiếng Anh</option>
        </select>

        <select
          value={yearFilter}
          onChange={(e) => setYearFilter(e.target.value)}
          aria-label="Lọc theo năm học"
          className="rounded-2xl border-2 border-[#DCE7FE] bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700"
        >
          <option value="all">Tất cả năm học</option>
          {years.map((y) => (
            <option key={y} value={y}>
              Năm {y}
            </option>
          ))}
        </select>

        <select
          value={doneFilter}
          onChange={(e) => setDoneFilter(e.target.value as 'all' | 'todo' | 'done')}
          aria-label="Lọc trạng thái làm bài"
          className="rounded-2xl border-2 border-[#DCE7FE] bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700"
        >
          <option value="all">Tất cả trạng thái</option>
          <option value="todo">Chưa làm</option>
          <option value="done">Đã làm</option>
        </select>
      </div>

      {/* Exam cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filteredExams.map((exam) => {
          const hasPair = (exam.pairedDocIds || []).length > 0;
          const comp = progress.completedExamIds[exam.id];
          const isDone = Boolean(comp);
          return (
            <div
              key={exam.id}
              className={`clay-card clay-card-interactive p-5 flex flex-col justify-between gap-4 ${
                isDone ? 'border-emerald-300 bg-emerald-50/30' : ''
              }`}
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      exam.subject === 'Toán'
                        ? 'bg-blue-100 text-blue-800'
                        : exam.subject === 'Tiếng Việt'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-pink-100 text-pink-800'
                    }`}
                  >
                    {exam.subject}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {isDone && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-200">
                        <CheckCircle2 className="h-3 w-3" />
                        Đã làm ({comp.bestScore.toFixed(1)}đ)
                      </span>
                    )}
                    {hasPair && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-bold text-blue-700">
                        Có HDC
                      </span>
                    )}
                    {exam.schoolYear && (
                      <span className="text-xs font-semibold text-slate-500">{exam.schoolYear}</span>
                    )}
                  </div>
                </div>
                <h2 className="mt-3 font-heading text-lg font-bold text-slate-900">{exam.title}</h2>
                <p className="mt-1 text-xs text-slate-500">
                  {exam.groupName} • {exam.format.toUpperCase()}
                  {exam.isScanned ? ' (Bản scan sắc nét)' : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => openExam(exam)}
                className="clay-btn clay-btn-primary w-full py-2.5 text-sm inline-flex items-center justify-center gap-2"
              >
                {hasPair ? <ClipboardCheck className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                Mở phòng thi thử
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
