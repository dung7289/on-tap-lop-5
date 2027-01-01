import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Eye,
  EyeOff,
  FileText,
  Flame,
  Lightbulb,
  ListOrdered,
  NotebookPen,
  Search,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { DocumentViewer } from '../components/DocumentViewer';
import { foldVietnamese } from '../hooks/useAppData';
import type { CatalogData, CatalogItem, TopicContentEntry, UserProgress } from '../types';
import { checkSinglePartAnswer } from '../utils/answerCheck';

interface TopicsPageProps {
  catalog: CatalogData;
  byId: Map<string, CatalogItem>;
  topicsContentMap: Map<string, TopicContentEntry>;
  progress: UserProgress;
  initialTopicId?: string | null;
  initialLevel?: 'basic' | 'advanced';
  onConsumedInitialTopic?: () => void;
  onConsumedInitialLevel?: () => void;
  onToggleCompleted: (docId: string) => void;
  onToggleProblemDone: (topicId: string, problemNumber: number) => void;
  onMarkProblemDone: (topicId: string, problemNumber: number) => void;
  onSaveNote: (docId: string, text: string) => void;
}

interface ProblemCheckResult {
  partResults: boolean[];
  allCorrect: boolean;
  attempts: number;
  praise: string;
  awardedNow: boolean;
}

const PRAISE_MESSAGES = [
  'Tuyệt vời! Chính xác rồi!',
  'Xuất sắc quá bé ơi!',
  'Đỉnh cao! Giữ vững phong độ nhé!',
  'Quá giỏi! Thêm 1 bài chinh phục thành công!',
];

type TopicDetailTab = 'formulas' | 'problems' | 'document';

function extractTopicOrder(title: string): number {
  const m = title.match(/chuyên\s*đề\s*(\d+)/i) || title.match(/chuyen\s*de\s*(\d+)/i);
  if (m) return Number.parseInt(m[1], 10);
  if (/tỉ số phần trăm/i.test(title)) return 22;
  return 99;
}

export function TopicsPage({
  catalog,
  byId,
  topicsContentMap,
  progress,
  initialTopicId,
  initialLevel,
  onConsumedInitialTopic,
  onConsumedInitialLevel,
  onToggleCompleted,
  onToggleProblemDone,
  onMarkProblemDone,
  onSaveNote,
}: TopicsPageProps) {
  const [levelTab, setLevelTab] = useState<'basic' | 'advanced'>('basic');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'todo' | 'done'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<TopicDetailTab>('formulas');
  const [problemIdx, setProblemIdx] = useState(0);
  const [showSolution, setShowSolution] = useState(false);
  const [problemDrafts, setProblemDrafts] = useState<Record<string, string>>({});
  const [answerInputs, setAnswerInputs] = useState<Record<string, string[]>>({});
  const [checkResults, setCheckResults] = useState<Record<string, ProblemCheckResult>>({});
  const [emptyHintKey, setEmptyHintKey] = useState<string | null>(null);
  const [comboStreak, setComboStreak] = useState(0);

  useEffect(() => {
    if (initialTopicId) {
      const targetDoc = byId.get(initialTopicId);
      setLevelTab(targetDoc?.groupId === 'luyen_tap_co_ban' ? 'basic' : 'advanced');
      setSelectedId(initialTopicId);
      setDetailTab('formulas');
      setProblemIdx(0);
      setShowSolution(false);
      onConsumedInitialTopic?.();
    }
  }, [initialTopicId, byId, onConsumedInitialTopic]);

  useEffect(() => {
    if (initialLevel) {
      setLevelTab(initialLevel);
      setSelectedId(null);
      setSearch('');
      setStatusFilter('all');
      onConsumedInitialLevel?.();
    }
  }, [initialLevel, onConsumedInitialLevel]);

  const openTopic = (id: string, tab: TopicDetailTab = 'formulas') => {
    setSelectedId(id);
    setDetailTab(tab);
    setProblemIdx(0);
    setShowSolution(false);
  };

  const basicTopics = useMemo(() => {
    return catalog.items
      .filter((it) => it.groupId === 'luyen_tap_co_ban')
      .sort((a, b) => (topicsContentMap.get(a.id)?.order || 99) - (topicsContentMap.get(b.id)?.order || 99));
  }, [catalog.items, topicsContentMap]);

  const advancedTopics = useMemo(() => {
    return catalog.items
      .filter((it) => it.groupId === 'chuyen_de_toan' || it.groupId === 'ti_so_phan_tram')
      .sort((a, b) => extractTopicOrder(a.title) - extractTopicOrder(b.title));
  }, [catalog.items]);

  const topics = levelTab === 'basic' ? basicTopics : advancedTopics;
  const basicCompletedCount = basicTopics.filter((t) => progress.completedDocIds.includes(t.id)).length;
  const advancedCompletedCount = advancedTopics.filter((t) => progress.completedDocIds.includes(t.id)).length;
  const completedCount = levelTab === 'basic' ? basicCompletedCount : advancedCompletedCount;

  const filteredTopics = useMemo(() => {
    const q = foldVietnamese(search);
    return topics.filter((t) => {
      const done = progress.completedDocIds.includes(t.id);
      if (statusFilter === 'done' && !done) return false;
      if (statusFilter === 'todo' && done) return false;
      if (!q) return true;
      const content = topicsContentMap.get(t.id);
      return (
        foldVietnamese(t.title).includes(q) ||
        foldVietnamese(content?.summary || t.excerpt || '').includes(q)
      );
    });
  }, [topics, search, statusFilter, progress.completedDocIds, topicsContentMap]);

  const selectedDoc = selectedId ? byId.get(selectedId) || null : null;

  if (selectedDoc) {
    const isDone = progress.completedDocIds.includes(selectedDoc.id);
    const noteText = progress.notes[selectedDoc.id] || '';
    const content = topicsContentMap.get(selectedDoc.id);
    const isBasicDoc = selectedDoc.groupId === 'luyen_tap_co_ban';
    const order = isBasicDoc ? (content?.order || 1) : extractTopicOrder(selectedDoc.title);
    const problems = content?.problems || [];
    const safeIdx = Math.max(0, Math.min(problemIdx, Math.max(0, problems.length - 1)));
    const curProblem = problems[safeIdx];
    const doneProbNums = progress.completedTopicProblems[selectedDoc.id] || [];
    const isCurProbDone = curProblem ? doneProbNums.includes(curProblem.number) : false;
    const draftKey = curProblem ? `${selectedDoc.id}#${curProblem.number}` : '';
    const answerParts = curProblem?.answerParts || [];
    const curInputs = curProblem
      ? answerInputs[draftKey] || answerParts.map(() => '')
      : [];
    const curCheck = curProblem ? checkResults[draftKey] : undefined;

    const handlePartInputChange = (idx: number, val: string) => {
      if (!curProblem) return;
      setEmptyHintKey(null);
      setAnswerInputs((prev) => {
        const base = prev[draftKey] ? [...prev[draftKey]] : answerParts.map(() => '');
        base[idx] = val;
        return { ...prev, [draftKey]: base };
      });
    };

    const handleCheckAnswer = () => {
      if (!curProblem || answerParts.length === 0) return;
      const hasAnyInput = curInputs.some((v) => v.trim().length > 0);
      if (!hasAnyInput) {
        setEmptyHintKey(draftKey);
        return;
      }
      setEmptyHintKey(null);
      const partResults = answerParts.map((part, idx) =>
        checkSinglePartAnswer(curInputs[idx] || '', part.expectedNumbers)
      );
      const allCorrect = partResults.every(Boolean);
      const prevRes = checkResults[draftKey];
      const attempts = (prevRes?.attempts || 0) + 1;
      const wasAlreadyDone = isCurProbDone;

      if (allCorrect) {
        const praise = PRAISE_MESSAGES[(attempts + safeIdx) % PRAISE_MESSAGES.length];
        if (!prevRes?.allCorrect) {
          setComboStreak((s) => s + 1);
        }
        onMarkProblemDone(selectedDoc.id, curProblem.number);
        setCheckResults((prev) => ({
          ...prev,
          [draftKey]: {
            partResults,
            allCorrect: true,
            attempts,
            praise,
            awardedNow: !wasAlreadyDone,
          },
        }));
      } else {
        setComboStreak(0);
        setCheckResults((prev) => ({
          ...prev,
          [draftKey]: {
            partResults,
            allCorrect: false,
            attempts,
            praise: '',
            awardedNow: false,
          },
        }));
      }
    };

    const goToProblem = (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(problems.length - 1, nextIdx));
      setProblemIdx(clamped);
      setShowSolution(false);
      setEmptyHintKey(null);
    };

    return (
      <div className="space-y-4">
        {/* Top bar */}
        <div className="clay-card flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-[#2563EB] hover:bg-blue-100"
            >
              <ArrowLeft className="h-4 w-4" />
              {isBasicDoc ? 'Danh sách Cơ bản' : 'Danh sách Nâng cao'}
            </button>
            <div>
              <div className={`text-xs font-bold ${isBasicDoc ? 'text-emerald-700' : 'text-[#2563EB]'}`}>
                {isBasicDoc
                  ? `Toán Cơ Bản • Chủ đề ${order}/${basicTopics.length}`
                  : order <= 21
                  ? `Toán Nâng Cao • Chuyên đề ${order}/21`
                  : 'Toán Nâng Cao • Bổ sung'}
                {problems.length > 0 ? ` • Đã làm ${doneProbNums.length}/${problems.length} bài` : ''}
              </div>
              <h1 className="font-heading text-lg sm:text-xl font-extrabold text-slate-900">
                {selectedDoc.title}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onToggleCompleted(selectedDoc.id)}
            className={`clay-btn inline-flex items-center gap-2 px-4 py-2.5 text-sm ${
              isDone
                ? 'bg-emerald-600 text-white shadow-[0_4px_0_0_#15803d]'
                : 'clay-btn-secondary text-slate-900'
            }`}
          >
            {isDone ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-4 w-4" />}
            {isDone ? 'Đã học xong (+10 sao)' : 'Đánh dấu đã học xong (+10 sao)'}
          </button>
        </div>

        {/* 3 Separate Tabs */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => setDetailTab('formulas')}
            className={`flex items-center justify-center gap-2 rounded-2xl border-2 px-4 py-3 text-sm font-extrabold transition ${
              detailTab === 'formulas'
                ? 'bg-[#2563EB] text-white border-[#1D4ED8] shadow-[0_4px_0_0_#1D4ED8]'
                : 'bg-white text-slate-700 border-[#DCE7FE] hover:border-blue-300'
            }`}
          >
            <Lightbulb className="h-4 w-4" />
            Công thức cần ghi nhớ
          </button>

          <button
            type="button"
            onClick={() => setDetailTab('problems')}
            className={`flex items-center justify-center gap-2 rounded-2xl border-2 px-4 py-3 text-sm font-extrabold transition ${
              detailTab === 'problems'
                ? 'bg-amber-500 text-slate-900 border-amber-600 shadow-[0_4px_0_0_#d97706]'
                : 'bg-white text-slate-700 border-[#DCE7FE] hover:border-amber-300'
            }`}
          >
            <ListOrdered className="h-4 w-4" />
            Luyện từng bài tập ({problems.length} bài)
          </button>

          <button
            type="button"
            onClick={() => setDetailTab('document')}
            className={`flex items-center justify-center gap-2 rounded-2xl border-2 px-4 py-3 text-sm font-extrabold transition ${
              detailTab === 'document'
                ? 'bg-emerald-600 text-white border-emerald-700 shadow-[0_4px_0_0_#15803d]'
                : 'bg-white text-slate-700 border-[#DCE7FE] hover:border-emerald-300'
            }`}
          >
            <FileText className="h-4 w-4" />
            {selectedDoc.format.toLowerCase() === 'pdf' ? 'Tài liệu PDF gốc' : 'Tài liệu Word gốc'}
          </button>
        </div>

        {/* --- TAB 1: CÔNG THỨC CẦN GHI NHỚ --- */}
        {detailTab === 'formulas' && content && (
          <div className="space-y-5">
            <div className="clay-hero p-5 sm:p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1.5 max-w-2xl">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-0.5 text-xs font-bold">
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                  Tóm tắt trọng tâm
                </div>
                <p className="text-sm sm:text-base text-blue-50 font-medium">{content.summary}</p>
              </div>
              {problems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setDetailTab('problems')}
                  className="clay-btn clay-btn-secondary shrink-0 inline-flex items-center gap-2 px-5 py-3 text-sm"
                >
                  <ListOrdered className="h-4 w-4" />
                  Luyện từng bài ({problems.length} bài)
                </button>
              )}
            </div>

            {/* Formulas Grid */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {content.formulas.map((f, i) => (
                <div key={i} className="clay-card p-5 space-y-2.5 border-blue-200">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-xs font-extrabold text-[#2563EB]">
                      {i + 1}
                    </span>
                    <h2 className="font-heading text-base font-extrabold text-slate-900">
                      {f.title}
                    </h2>
                  </div>
                  <div className="rounded-xl border border-blue-100 bg-[#F1F5FD] px-4 py-3 font-semibold text-sm sm:text-base text-[#1E3A8A] whitespace-pre-line">
                    {f.formula}
                  </div>
                  {f.note && <p className="text-xs text-slate-600">{f.note}</p>}
                </div>
              ))}
            </div>

            {/* Steps + Tips + Worked Example */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="clay-card p-5 space-y-3">
                <h2 className="font-heading text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  <ListOrdered className="h-5 w-5 text-[#2563EB]" />
                  Các bước giải nhanh
                </h2>
                <ol className="space-y-2 pl-5 list-decimal text-sm text-slate-700">
                  {content.steps.map((st, i) => (
                    <li key={i} className="leading-relaxed">
                      {st}
                    </li>
                  ))}
                </ol>
                {content.tips && (
                  <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs sm:text-sm text-amber-950 flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                    <div>
                      <strong>Lưu ý tránh sai: </strong>
                      {content.tips}
                    </div>
                  </div>
                )}
              </div>

              <div className="clay-card border-emerald-200 bg-emerald-50/40 p-5 space-y-3">
                <h2 className="font-heading text-lg font-extrabold text-emerald-900 flex items-center gap-2">
                  <Lightbulb className="h-5 w-5 text-emerald-600" />
                  Ví dụ minh họa
                </h2>
                <div className="rounded-2xl bg-white border border-emerald-100 p-4 text-sm font-semibold text-slate-900">
                  {content.example.question}
                </div>
                <div className="rounded-2xl bg-emerald-100/60 border border-emerald-200 p-4 text-sm text-emerald-950 whitespace-pre-line leading-relaxed">
                  <strong>Lời giải:</strong>
                  {'\n'}
                  {content.example.solution}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* --- TAB 2: LUYỆN TỪNG BÀI TẬP --- */}
        {detailTab === 'problems' && (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-4">
            {/* Single Problem View */}
            <div className="xl:col-span-3 space-y-4">
              {curProblem ? (
                <div className="clay-card p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-100 pb-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center rounded-xl bg-blue-100 px-3 py-1 text-sm font-extrabold text-[#2563EB]">
                        Bài {safeIdx + 1} / {problems.length}
                      </span>
                      {curProblem.originalLabel && curProblem.originalLabel !== `Bài ${safeIdx + 1}` && (
                        <span className="text-xs font-semibold text-slate-500">
                          (Gốc: {curProblem.originalLabel})
                        </span>
                      )}
                      {isCurProbDone && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Đã làm xong
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleProblemDone(selectedDoc.id, curProblem.number)}
                      className={`clay-btn inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold ${
                        isCurProbDone
                          ? 'bg-emerald-600 text-white shadow-[0_3px_0_0_#15803d]'
                          : 'clay-btn-secondary text-slate-900'
                      }`}
                    >
                      {isCurProbDone ? (
                        <>
                          <CheckCircle2 className="h-4 w-4" />
                          Đã làm bài này
                        </>
                      ) : (
                        <>
                          <Circle className="h-4 w-4" />
                          Đánh dấu đã làm (+2 sao)
                        </>
                      )}
                    </button>
                  </div>

                  {/* Problem statement */}
                  <div
                    className="text-base sm:text-lg leading-relaxed text-slate-900 space-y-2"
                    dangerouslySetInnerHTML={{ __html: curProblem.problemHtml }}
                  />

                  {/* Auto-check Fill-in Answer Box */}
                  {answerParts.length > 0 && (
                    <div
                      className={`rounded-2xl border-2 p-4 sm:p-5 space-y-3.5 transition ${
                        curCheck?.allCorrect
                          ? 'border-emerald-300 bg-emerald-50/70'
                          : curCheck && !curCheck.allCorrect
                            ? 'border-amber-300 bg-amber-50/60'
                            : 'border-blue-200 bg-[#F3F7FF]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-[#2563EB] text-white">
                            <Sparkles className="h-4 w-4" />
                          </span>
                          <div>
                            <h3 className="font-heading text-sm sm:text-base font-extrabold text-slate-900">
                              Điền kết quả của bé
                            </h3>
                            {answerParts.length >= 2 && (
                              <p className="text-[11px] font-semibold text-slate-600">
                                Bài có {answerParts.length} ý cần điền — bé nhập từng ô rồi bấm kiểm tra nhé!
                              </p>
                            )}
                          </div>
                        </div>

                        {comboStreak > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-gradient-to-r from-amber-100 to-orange-100 px-3 py-1 text-xs font-extrabold text-orange-700 shadow-sm">
                            <Flame className="h-3.5 w-3.5 text-orange-500" />
                            Chuỗi đúng: {comboStreak} bài
                          </span>
                        )}
                      </div>

                      {answerParts.length === 1 ? (
                        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                          <div className="relative flex-1">
                            <input
                              type="text"
                              aria-label="Kết quả bài toán"
                              value={curInputs[0] || ''}
                              onChange={(e) => handlePartInputChange(0, e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleCheckAnswer();
                                }
                              }}
                              placeholder="Nhập đáp số (ví dụ: 18, 12,5, 3/5...)"
                              className={`w-full rounded-xl border-2 bg-white px-4 py-3 pr-10 text-base font-bold text-slate-900 focus:outline-none transition ${
                                curCheck
                                  ? curCheck.partResults[0]
                                    ? 'border-emerald-500 bg-emerald-50/40 focus:border-emerald-600'
                                    : 'border-rose-400 bg-rose-50/30 focus:border-rose-500'
                                  : 'border-[#C7DBFF] focus:border-[#2563EB]'
                              }`}
                            />
                            {curCheck && (
                              <span
                                className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 inline-flex h-6 w-6 items-center justify-center rounded-full text-white ${
                                  curCheck.partResults[0] ? 'bg-emerald-500' : 'bg-rose-500'
                                }`}
                              >
                                {curCheck.partResults[0] ? (
                                  <Check className="h-4 w-4 stroke-[3]" />
                                ) : (
                                  <X className="h-4 w-4 stroke-[3]" />
                                )}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={handleCheckAnswer}
                            className="clay-btn clay-btn-primary shrink-0 px-5 py-3 text-sm font-extrabold"
                          >
                            Kiểm tra kết quả
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            {answerParts.map((part, pIdx) => {
                              const partOk = curCheck?.partResults[pIdx];
                              const checked = Boolean(curCheck);
                              return (
                                <label
                                  key={`${draftKey}-part-${pIdx}`}
                                  className="flex flex-col gap-1"
                                >
                                  <span className="text-xs font-extrabold text-slate-700">
                                    {part.label}
                                  </span>
                                  <div className="relative">
                                    <input
                                      type="text"
                                      value={curInputs[pIdx] || ''}
                                      onChange={(e) => handlePartInputChange(pIdx, e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          handleCheckAnswer();
                                        }
                                      }}
                                      placeholder={`Nhập kết quả ${part.label.toLowerCase()}...`}
                                      className={`w-full rounded-xl border-2 bg-white px-3.5 py-2.5 pr-10 text-base font-bold text-slate-900 focus:outline-none transition ${
                                        checked
                                          ? partOk
                                            ? 'border-emerald-500 bg-emerald-50/40 focus:border-emerald-600'
                                            : 'border-rose-400 bg-rose-50/30 focus:border-rose-500'
                                          : 'border-[#C7DBFF] focus:border-[#2563EB]'
                                      }`}
                                    />
                                    {checked && (
                                      <span
                                        className={`pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-6 w-6 items-center justify-center rounded-full text-white ${
                                          partOk ? 'bg-emerald-500' : 'bg-rose-500'
                                        }`}
                                      >
                                        {partOk ? (
                                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                                        ) : (
                                          <X className="h-3.5 w-3.5 stroke-[3]" />
                                        )}
                                      </span>
                                    )}
                                  </div>
                                </label>
                              );
                            })}
                          </div>
                          <div>
                            <button
                              type="button"
                              onClick={handleCheckAnswer}
                              className="clay-btn clay-btn-primary px-5 py-2.5 text-sm font-extrabold"
                            >
                              Kiểm tra kết quả
                            </button>
                          </div>
                        </div>
                      )}

                      {emptyHintKey === draftKey && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900">
                          Bé hãy nhập đáp số vào ô trống trước khi bấm &quot;Kiểm tra kết quả&quot; nhé!
                        </div>
                      )}

                      {curCheck?.allCorrect && (
                        <div className="rounded-2xl border-2 border-emerald-300 bg-emerald-100/80 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Trophy className="h-5 w-5 text-amber-500" />
                              <span className="font-heading text-base font-extrabold text-emerald-900">
                                {curCheck.praise}
                              </span>
                              <span className="inline-flex items-center rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-extrabold text-slate-900">
                                {curCheck.awardedNow ? '+3 sao!' : 'Đã hoàn thành'}
                              </span>
                            </div>
                            {curProblem.answerDisplay && (
                              <p className="text-xs sm:text-sm font-semibold text-emerald-800">
                                Đáp án chuẩn: <strong>{curProblem.answerDisplay}</strong>
                              </p>
                            )}
                          </div>
                          {safeIdx < problems.length - 1 && (
                            <button
                              type="button"
                              onClick={() => goToProblem(safeIdx + 1)}
                              className="clay-btn shrink-0 bg-emerald-600 text-white px-4 py-2.5 text-sm font-extrabold shadow-[0_3px_0_0_#15803d] inline-flex items-center justify-center gap-1.5"
                            >
                              Bài tiếp theo
                              <ChevronRight className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      )}

                      {curCheck && !curCheck.allCorrect && (
                        <div className="rounded-2xl border border-rose-200 bg-white p-3.5 flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs sm:text-sm font-semibold text-rose-800">
                            {answerParts.length >= 2 &&
                            curCheck.partResults.some(Boolean) ? (
                              <>
                                Đúng{' '}
                                <strong>
                                  {curCheck.partResults.filter(Boolean).length}/{answerParts.length}
                                </strong>{' '}
                                câu! Bé kiểm tra lại câu còn lại nhé!{' '}
                                <span className="text-slate-500">(Lần thử {curCheck.attempts})</span>
                              </>
                            ) : (
                              <>
                                Chưa chính xác rồi, bé thử kiểm tra lại phép tính nhé!{' '}
                                <span className="text-slate-500">(Lần thử {curCheck.attempts})</span>
                              </>
                            )}
                          </div>
                          {curProblem.solutionHtml && !showSolution && (
                            <button
                              type="button"
                              onClick={() => setShowSolution(true)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-[#2563EB] hover:bg-blue-100"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Xem hướng dẫn giải
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Scratchpad */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="problem-scratch"
                      className="text-xs font-bold uppercase tracking-wide text-slate-500"
                    >
                      Nháp / Bài làm của bé
                    </label>
                    <textarea
                      id="problem-scratch"
                      rows={3}
                      value={problemDrafts[draftKey] || ''}
                      onChange={(e) =>
                        setProblemDrafts((prev) => ({ ...prev, [draftKey]: e.target.value }))
                      }
                      placeholder="Ghi các bước giải nháp vào đây trước khi điền kết quả hoặc mở hướng dẫn..."
                      className="w-full rounded-2xl border-2 border-[#DCE7FE] bg-[#F8FAFF] p-3.5 text-sm text-slate-800 focus:border-[#2563EB] focus:bg-white focus:outline-none"
                    />
                  </div>

                  {/* Solution Toggle */}
                  {curProblem.solutionHtml ? (
                    <div className="space-y-3">
                      <button
                        type="button"
                        onClick={() => setShowSolution((v) => !v)}
                        className="clay-btn inline-flex items-center gap-2 border-2 border-blue-200 bg-white px-4 py-2.5 text-sm font-bold text-[#2563EB] hover:bg-blue-50"
                      >
                        {showSolution ? (
                          <>
                            <EyeOff className="h-4 w-4" />
                            Ẩn hướng dẫn giải
                          </>
                        ) : (
                          <>
                            <Eye className="h-4 w-4" />
                            Xem hướng dẫn giải
                          </>
                        )}
                      </button>
                      {showSolution && (
                        <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/70 p-4 text-sm sm:text-base text-slate-900 leading-relaxed">
                          <div className="flex items-center gap-2 font-bold text-emerald-800 mb-2">
                            <Lightbulb className="h-4 w-4 text-amber-500" />
                            Hướng dẫn giải từ tài liệu
                          </div>
                          <div dangerouslySetInnerHTML={{ __html: curProblem.solutionHtml }} />
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3.5 text-xs text-amber-900">
                      Bài này không có lời giải sẵn trong file gốc. Bé có thể xem lại tab{' '}
                      <button
                        type="button"
                        onClick={() => setDetailTab('formulas')}
                        className="font-bold underline text-[#2563EB]"
                      >
                        Công thức cần ghi nhớ
                      </button>{' '}
                      để tự giải hoặc kiểm tra cùng bố mẹ!
                    </div>
                  )}

                  {/* Prev / Next navigation */}
                  <div className="flex items-center justify-between pt-4 border-t border-blue-100">
                    <button
                      type="button"
                      disabled={safeIdx === 0}
                      onClick={() => goToProblem(safeIdx - 1)}
                      className="clay-btn inline-flex items-center gap-1.5 border-2 border-blue-200 bg-white px-4 py-2.5 text-sm text-slate-700 disabled:opacity-40"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      Bài trước
                    </button>
                    <button
                      type="button"
                      disabled={safeIdx >= problems.length - 1}
                      onClick={() => goToProblem(safeIdx + 1)}
                      className="clay-btn clay-btn-primary inline-flex items-center gap-1.5 px-5 py-2.5 text-sm disabled:opacity-40"
                    >
                      Bài tiếp theo
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="clay-card p-8 text-center text-sm text-slate-600">
                  Chuyên đề này chưa tách được bài tập tự động. Bé hãy mở tab{' '}
                  <strong>Tài liệu Word gốc</strong> để xem toàn bộ nội dung nhé.
                </div>
              )}
            </div>

            {/* Problem Number Palette */}
            <aside className="clay-card p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Danh sách bài ({doneProbNums.length}/{problems.length})
                </span>
                <button
                  type="button"
                  onClick={() => setDetailTab('formulas')}
                  className="text-xs font-bold text-[#2563EB] hover:underline"
                >
                  Xem công thức
                </button>
              </div>
              <div className="grid grid-cols-6 sm:grid-cols-8 xl:grid-cols-5 gap-1.5 max-h-[52vh] overflow-y-auto pr-1">
                {problems.map((p, idx) => {
                  const done = doneProbNums.includes(p.number);
                  const active = idx === safeIdx;
                  return (
                    <button
                      key={p.number}
                      type="button"
                      onClick={() => goToProblem(idx)}
                      className={`h-8 rounded-lg border-2 text-xs font-bold transition ${
                        done
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50'
                      } ${active ? 'ring-2 ring-[#2563EB] ring-offset-1' : ''}`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
              <div className="pt-2 border-t border-blue-100 text-[11px] text-slate-500">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-200 border border-emerald-400 mr-1 align-middle" />
                Màu xanh lá là các bài bé đã đánh dấu làm xong.
              </div>
            </aside>
          </div>
        )}

        {/* --- TAB 3: TÀI LIỆU WORD GỐC --- */}
        {detailTab === 'document' && (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-4">
            <div className="xl:col-span-3">
              <DocumentViewer
                doc={selectedDoc}
                byId={byId}
                allItems={catalog.items}
                onSelectDoc={(d) => openTopic(d.id, 'document')}
                heightClass="h-[74vh] min-h-[520px]"
              />
            </div>

            <aside className="clay-card p-4 flex flex-col gap-3">
              <div className="flex items-center gap-2 font-heading text-base font-bold text-slate-900">
                <NotebookPen className="h-5 w-5 text-[#2563EB]" />
                Ghi chú của bé
              </div>
              <p className="text-xs text-slate-500">
                Ghi lại công thức quan trọng hoặc bài toán cần hỏi bố mẹ / thầy cô.
              </p>
              <textarea
                value={noteText}
                onChange={(e) => onSaveNote(selectedDoc.id, e.target.value)}
                rows={12}
                placeholder="Ví dụ: Công thức tìm hai số khi biết tổng và tỉ..."
                className="w-full flex-1 rounded-2xl border-2 border-blue-100 bg-blue-50/40 p-3 text-sm text-slate-800 focus:border-[#2563EB] focus:outline-none"
              />
            </aside>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-slate-900">
            Toán Cơ Bản &amp; Nâng Cao Lớp 5
          </h1>
          <p className="text-sm text-slate-600">
            Bắt đầu từ <strong>Mức Cơ Bản</strong> (12 chủ đề Luyện tập), sau đó chinh phục{' '}
            <strong>Mức Nâng Cao</strong> (21 chuyên đề &amp; Tỉ số phần trăm).
          </p>
        </div>
        <div className="clay-card shrink-0 px-4 py-2.5 flex items-center gap-2.5 whitespace-nowrap">
          <span className="text-xs font-bold text-slate-500 whitespace-nowrap">Tiến độ:</span>
          <span
            className={`font-heading text-lg font-extrabold whitespace-nowrap ${
              levelTab === 'basic' ? 'text-emerald-700' : 'text-[#2563EB]'
            }`}
          >
            {completedCount}/{topics.length} {levelTab === 'basic' ? 'chủ đề' : 'chuyên đề'}
          </span>
        </div>
      </div>

      {/* 2 Prominent Level Tabs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => {
            setLevelTab('basic');
            setSearch('');
            setStatusFilter('all');
          }}
          className={`rounded-2xl border-2 p-4 text-left ${
            levelTab === 'basic'
              ? 'bg-emerald-600 text-white border-emerald-700 shadow-[0_4px_0_0_#15803d]'
              : 'bg-white text-slate-900 border-[#DCE7FE] hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`font-heading text-base sm:text-lg font-extrabold ${
                levelTab === 'basic' ? 'text-white' : 'text-slate-900'
              }`}
            >
              Mức Cơ Bản — Luyện Tập Theo Dạng
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold whitespace-nowrap ${
                levelTab === 'basic'
                  ? 'bg-white text-emerald-700'
                  : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              {basicCompletedCount}/{basicTopics.length}
            </span>
          </div>
          <p
            className={`mt-1 text-xs font-medium ${
              levelTab === 'basic' ? 'text-emerald-50' : 'text-slate-600'
            }`}
          >
            12 chủ đề nền tảng từ thư mục Luyện tập (có công thức, chấm đúng/sai &amp; PDF gốc)
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setLevelTab('advanced');
            setSearch('');
            setStatusFilter('all');
          }}
          className={`rounded-2xl border-2 p-4 text-left ${
            levelTab === 'advanced'
              ? 'bg-[#2563EB] text-white border-[#1D4ED8] shadow-[0_4px_0_0_#1D4ED8]'
              : 'bg-white text-slate-900 border-[#DCE7FE] hover:border-blue-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`font-heading text-base sm:text-lg font-extrabold ${
                levelTab === 'advanced' ? 'text-white' : 'text-slate-900'
              }`}
            >
              Mức Nâng Cao — 21 Chuyên Đề &amp; Tỉ Số %
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold whitespace-nowrap ${
                levelTab === 'advanced'
                  ? 'bg-white text-[#2563EB]'
                  : 'bg-blue-100 text-[#2563EB]'
              }`}
            >
              {advancedCompletedCount}/{advancedTopics.length}
            </span>
          </div>
          <p
            className={`mt-1 text-xs font-medium ${
              levelTab === 'advanced' ? 'text-blue-100' : 'text-slate-600'
            }`}
          >
            22 chuyên đề bồi dưỡng &amp; ôn thi vào lớp 6 CLC (bộ tài liệu nâng cao trước đây)
          </p>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm chuyên đề (ví dụ: phân số, chuyển động, hình học...)"
            className="w-full rounded-2xl border-2 border-[#DCE7FE] bg-white py-2.5 pl-10 pr-4 text-sm focus:border-[#2563EB] focus:outline-none"
          />
        </div>
        <div className="flex gap-2">
          {[
            { id: 'all', label: 'Tất cả' },
            { id: 'todo', label: 'Chưa xong' },
            { id: 'done', label: 'Đã học xong' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id as 'all' | 'todo' | 'done')}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                statusFilter === f.id
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-white text-slate-700 border border-blue-200 hover:bg-blue-50'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filteredTopics.map((topic) => {
          const isBasicCard = topic.groupId === 'luyen_tap_co_ban';
          const content = topicsContentMap.get(topic.id);
          const order = isBasicCard ? (content?.order || 1) : extractTopicOrder(topic.title);
          const done = progress.completedDocIds.includes(topic.id);
          const probCount = content?.problemCount || 0;
          const doneProb = (progress.completedTopicProblems[topic.id] || []).length;
          return (
            <div
              key={topic.id}
              className={`clay-card clay-card-interactive p-5 flex flex-col justify-between gap-4 ${
                done ? 'border-emerald-200 bg-emerald-50/30' : ''
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex h-8 items-center rounded-xl px-3 text-xs font-extrabold ${
                      isBasicCard
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-blue-100 text-[#2563EB]'
                    }`}
                  >
                    {isBasicCard
                      ? `Cơ bản ${order}`
                      : order <= 21
                      ? `Nâng cao • CĐ ${order}`
                      : 'Nâng cao • Tỉ số %'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleCompleted(topic.id)}
                    aria-label={done ? 'Bỏ đánh dấu hoàn thành' : 'Đánh dấu hoàn thành'}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold transition ${
                      done
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-slate-100 text-slate-500 hover:bg-blue-50 hover:text-blue-700'
                    }`}
                  >
                    {done ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />}
                    {done ? 'Đã xong' : 'Chưa học'}
                  </button>
                </div>
                <h2 className="mt-3 font-heading text-lg font-bold text-slate-900">
                  {topic.title}
                </h2>
                <p className="mt-1.5 text-xs text-slate-600 line-clamp-3">
                  {content?.summary || 'Tài liệu lý thuyết và hệ thống bài tập nâng cao Toán lớp 5.'}
                </p>
                {probCount > 0 && (
                  <div className="mt-2.5 text-[11px] font-bold text-blue-700">
                    {content?.formulas.length || 0} công thức • {probCount} bài tập (đã làm {doneProb})
                  </div>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => openTopic(topic.id, 'formulas')}
                  className="clay-btn clay-btn-primary flex-1 py-2.5 text-xs sm:text-sm inline-flex items-center justify-center gap-1.5"
                >
                  <BookOpen className="h-4 w-4" />
                  Học chuyên đề
                </button>
                <button
                  type="button"
                  onClick={() => openTopic(topic.id, 'problems')}
                  className="clay-btn border-2 border-amber-300 bg-amber-50 px-3 py-2.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
                >
                  Bài tập
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
