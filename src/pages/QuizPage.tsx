import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  HelpCircle,
  Lightbulb,
  ListChecks,
  MapPin,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  Trophy,
  XCircle,
} from 'lucide-react';
import type {
  CatalogItem,
  QuizQuestion,
  QuizSet,
  QuizSkillMeta,
  QuizzesData,
  UserProgress,
} from '../types';

interface QuizPageProps {
  quizzes: QuizzesData;
  byId: Map<string, CatalogItem>;
  progress: UserProgress;
  initialTab?: QuizTab;
  onConsumedInitialTab?: () => void;
  autoStartQuick?: boolean;
  onConsumedAutoStart?: () => void;
  onOpenTopic: (topicId: string) => void;
  onRecordResult: (
    title: string,
    subject: 'Toán' | 'Tiếng Việt' | 'Tiếng Anh',
    score: number,
    correctCount: number,
    totalQuestions: number,
    durationSec: number,
    wrongIdsToAdd: string[],
    resolvedWrongIds: string[],
    earnedStars: number,
    setId?: string,
    skillDeltas?: Record<string, { correct: number; total: number }>
  ) => void;
}

export type QuizTab = 'Toán' | 'Tiếng Việt' | 'Tiếng Anh' | 'analysis';
type StatusFilter = 'all' | 'todo' | 'done';
type SourceFilter = 'all' | 'local' | 'provincial';

interface ActiveSession {
  setId?: string;
  title: string;
  subject: 'Toán' | 'Tiếng Việt' | 'Tiếng Anh';
  questions: QuizQuestion[];
  isReviewWrong: boolean;
  isRemediation?: boolean;
  remediationSkillId?: string;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getEvaluationInfo(score10: number): {
  label: string;
  comment: string;
  badgeClass: string;
  boxClass: string;
} {
  if (score10 >= 9) {
    return {
      label: 'Xuất sắc',
      comment: 'Bé nắm rất chắc kiến thức! Hãy giữ vững phong độ và thử sức với đề khó hơn nhé.',
      badgeClass: 'bg-emerald-600 text-white',
      boxClass: 'border-emerald-300 bg-gradient-to-r from-emerald-50 to-teal-50',
    };
  }
  if (score10 >= 7) {
    return {
      label: 'Khá tốt',
      comment: 'Bé làm bài khá vững rồi! Xem lại vài dạng còn nhầm bên dưới để đạt điểm 9–10 nhé.',
      badgeClass: 'bg-blue-600 text-white',
      boxClass: 'border-blue-300 bg-gradient-to-r from-blue-50 to-indigo-50',
    };
  }
  if (score10 >= 5) {
    return {
      label: 'Đạt yêu cầu',
      comment: 'Bé đã hiểu phần cơ bản. Nên luyện thêm các dạng bài đề nghị bổ trợ bên dưới để chắc tay hơn.',
      badgeClass: 'bg-amber-500 text-slate-900',
      boxClass: 'border-amber-300 bg-gradient-to-r from-amber-50 to-yellow-50',
    };
  }
  return {
    label: 'Cần cố gắng thêm',
    comment: 'Không sao đâu! Bé hãy đọc kỹ phần giải thích và bấm luyện thêm các dạng bài còn yếu bên dưới nhé.',
    badgeClass: 'bg-rose-600 text-white',
    boxClass: 'border-rose-300 bg-gradient-to-r from-rose-50 to-orange-50',
  };
}

export function QuizPage({
  quizzes,
  byId,
  progress,
  initialTab,
  onConsumedInitialTab,
  autoStartQuick,
  onConsumedAutoStart,
  onOpenTopic,
  onRecordResult,
}: QuizPageProps) {
  const [activeTab, setActiveTab] = useState<QuizTab>('Toán');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, 'A' | 'B' | 'C' | 'D'>>({});
  const [submitted, setSubmitted] = useState(false);
  const [showReviewAll, setShowReviewAll] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [instantFeedback, setInstantFeedback] = useState(true);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
      setSession(null);
      onConsumedInitialTab?.();
    }
  }, [initialTab, onConsumedInitialTab]);

  const questionsBySet = useMemo(() => {
    const map = new Map<string, QuizQuestion[]>();
    for (const q of quizzes.questions) {
      const list = map.get(q.setId) || [];
      list.push(q);
      map.set(q.setId, list);
    }
    return map;
  }, [quizzes.questions]);

  const skillMetaMap = useMemo(() => {
    const map = new Map<string, QuizSkillMeta>();
    for (const sk of quizzes.skills || []) {
      map.set(sk.id, sk);
    }
    return map;
  }, [quizzes.skills]);

  const startSession = (next: ActiveSession) => {
    setSession(next);
    setCurrentIdx(0);
    setAnswers({});
    setSubmitted(false);
    setShowReviewAll(false);
    setElapsedSec(0);
  };

  useEffect(() => {
    if (autoStartQuick) {
      const pool = shuffle(quizzes.questions).slice(0, 10);
      startSession({
        title: 'Luyện nhanh 10 câu tổng hợp',
        subject: 'Toán',
        questions: pool,
        isReviewWrong: false,
      });
      onConsumedAutoStart?.();
    }
  }, [autoStartQuick, quizzes.questions, onConsumedAutoStart]);

  useEffect(() => {
    if (!session || submitted) return;
    const t = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [session, submitted]);

  const weakSkillsOverall = useMemo(() => {
    const list: {
      meta: QuizSkillMeta;
      correct: number;
      total: number;
      pct: number;
      wrongCountInNotebook: number;
    }[] = [];
    const wrongSet = new Set(progress.wrongQuestionIds);

    for (const sk of quizzes.skills || []) {
      const st = progress.skillStats[sk.id];
      const wrongCountInNotebook = quizzes.questions.filter(
        (q) => q.skillId === sk.id && wrongSet.has(q.id)
      ).length;
      if (st && st.total > 0) {
        const pct = Math.round((st.correct / st.total) * 100);
        if (pct < 65 || wrongCountInNotebook > 0) {
          list.push({ meta: sk, correct: st.correct, total: st.total, pct, wrongCountInNotebook });
        }
      } else if (wrongCountInNotebook > 0) {
        list.push({ meta: sk, correct: 0, total: wrongCountInNotebook, pct: 0, wrongCountInNotebook });
      }
    }
    return list.sort((a, b) => a.pct - b.pct);
  }, [quizzes.skills, quizzes.questions, progress.skillStats, progress.wrongQuestionIds]);

  const handleStartSet = (setItem: QuizSet) => {
    const qs = questionsBySet.get(setItem.id) || [];
    if (qs.length === 0) return;
    startSession({
      setId: setItem.id,
      title: setItem.title,
      subject: setItem.subject,
      questions: qs,
      isReviewWrong: false,
    });
  };

  const handleStartQuick = (subj: 'Toán' | 'Tiếng Việt' | 'Tiếng Anh') => {
    const pool = quizzes.questions.filter((q) => q.subject === subj);
    startSession({
      title: `Luyện nhanh 10 câu ${subj}`,
      subject: subj,
      questions: shuffle(pool).slice(0, 10),
      isReviewWrong: false,
    });
  };

  const handleStartWrongReview = (subj?: 'Toán' | 'Tiếng Việt' | 'Tiếng Anh') => {
    const set = new Set(progress.wrongQuestionIds);
    const list = quizzes.questions.filter(
      (q) => set.has(q.id) && (!subj || q.subject === subj)
    );
    if (list.length === 0) return;
    startSession({
      title: subj ? `Ôn lại ${list.length} câu làm sai (${subj})` : `Ôn lại ${list.length} câu làm sai`,
      subject: subj || list[0].subject,
      questions: list,
      isReviewWrong: true,
    });
  };

  const handleStartSkillRemediation = (skillId: string, limit = 10) => {
    const meta = skillMetaMap.get(skillId);
    const wrongSet = new Set(progress.wrongQuestionIds);
    const allOfSkill = quizzes.questions.filter((q) => q.skillId === skillId);
    if (allOfSkill.length === 0) return;
    const wrongFirst = shuffle(allOfSkill.filter((q) => wrongSet.has(q.id)));
    const rest = shuffle(allOfSkill.filter((q) => !wrongSet.has(q.id)));
    const picked = [...wrongFirst, ...rest].slice(0, Math.min(limit, allOfSkill.length));
    startSession({
      title: `Bổ trợ: ${meta?.name || skillId} (${picked.length} câu)`,
      subject: meta?.subject || picked[0].subject,
      questions: picked,
      isReviewWrong: false,
      isRemediation: true,
      remediationSkillId: skillId,
    });
  };

  const handleSubmit = () => {
    if (!session || submitted) return;
    setSubmitted(true);
    let correctCount = 0;
    const wrongToAdd: string[] = [];
    const resolvedWrong: string[] = [];
    const skillDeltas: Record<string, { correct: number; total: number }> = {};

    for (const q of session.questions) {
      const picked = answers[q.id];
      const isOk = picked === q.answer;
      if (isOk) {
        correctCount++;
        resolvedWrong.push(q.id);
      } else {
        wrongToAdd.push(q.id);
      }
      if (q.skillId) {
        if (!skillDeltas[q.skillId]) skillDeltas[q.skillId] = { correct: 0, total: 0 };
        skillDeltas[q.skillId].total += 1;
        if (isOk) skillDeltas[q.skillId].correct += 1;
      }
    }

    const total = session.questions.length;
    const score10 = total > 0 ? Number(((correctCount / total) * 10).toFixed(2)) : 0;
    const earnedStars = Math.max(2, correctCount * 2);
    onRecordResult(
      session.title,
      session.subject,
      score10,
      correctCount,
      total,
      elapsedSec,
      wrongToAdd,
      resolvedWrong,
      earnedStars,
      session.setId,
      skillDeltas
    );
  };

  // --- ACTIVE QUIZ SESSION VIEW ---
  if (session) {
    const curQ = session.questions[currentIdx];
    const picked = answers[curQ.id];
    const showAnswerNow = submitted || (instantFeedback && Boolean(picked));
    const answeredCount = Object.keys(answers).length;
    const correctCount = session.questions.filter((q) => answers[q.id] === q.answer).length;
    const score10 =
      session.questions.length > 0 ? (correctCount / session.questions.length) * 10 : 0;
    const evalInfo = getEvaluationInfo(score10);
    const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
    const secs = String(elapsedSec % 60).padStart(2, '0');

    // Per-skill breakdown for current session
    const sessionSkillBreakdown = (() => {
      if (!submitted) return [];
      const map = new Map<
        string,
        { id: string; name: string; correct: number; total: number; relatedTopicIds: string[] }
      >();
      for (const q of session.questions) {
        const sid = q.skillId || 'khac';
        const sname = q.skillName || 'Tổng hợp';
        const cur = map.get(sid) || {
          id: sid,
          name: sname,
          correct: 0,
          total: 0,
          relatedTopicIds: q.relatedTopicIds || [],
        };
        cur.total += 1;
        if (answers[q.id] === q.answer) cur.correct += 1;
        map.set(sid, cur);
      }
      return Array.from(map.values()).sort((a, b) => a.correct / a.total - b.correct / b.total);
    })();

    const weakInSession = sessionSkillBreakdown.filter((s) => s.correct / s.total < 0.7);

    return (
      <div className="space-y-5">
        {/* Top bar */}
        <div className="clay-card flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSession(null)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-[#2563EB] hover:bg-blue-100"
            >
              <ArrowLeft className="h-4 w-4" />
              Chọn đề khác
            </button>
            <div>
              <h1 className="font-heading text-lg font-bold text-slate-900">{session.title}</h1>
              <div className="text-xs text-slate-500">
                Đã chọn {answeredCount}/{session.questions.length} câu
                {session.setId && progress.completedQuizSets[session.setId]
                  ? ` • Đã làm ${progress.completedQuizSets[session.setId].attempts} lần`
                  : ''}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600">
              <input
                type="checkbox"
                checked={instantFeedback}
                onChange={(e) => setInstantFeedback(e.target.checked)}
                className="h-4 w-4 rounded accent-[#2563EB]"
              />
              Hiện đáp án ngay khi chọn
            </label>
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-blue-50 px-3 py-1.5 text-sm font-bold text-[#2563EB]">
              <Clock className="h-4 w-4" />
              {mins}:{secs}
            </div>
            {!submitted && (
              <button
                type="button"
                onClick={handleSubmit}
                className="clay-btn clay-btn-primary px-4 py-2 text-sm"
              >
                Nộp bài &amp; Chấm điểm
              </button>
            )}
          </div>
        </div>

        {/* Result & Lesson Evaluation Panel */}
        {submitted && (
          <div className={`clay-card border-2 p-5 space-y-5 ${evalInfo.boxClass}`}>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow">
                  <Trophy className="h-7 w-7" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-heading text-2xl font-extrabold text-slate-900">
                      {correctCount}/{session.questions.length} câu đúng ({score10.toFixed(1)}/10)
                    </h2>
                    <span className={`rounded-full px-3 py-0.5 text-xs font-extrabold ${evalInfo.badgeClass}`}>
                      {evalInfo.label}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-700">{evalInfo.comment}</p>
                  <p className="mt-0.5 text-xs font-semibold text-slate-500">
                    Bé nhận thêm +{Math.max(2, correctCount * 2)} sao!
                    {session.setId ? ' Đề này đã được đánh dấu "Đã làm".' : ''}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setShowReviewAll((v) => !v)}
                  className="clay-btn inline-flex items-center gap-2 border-2 border-blue-200 bg-white px-4 py-2.5 text-sm text-[#2563EB] hover:bg-blue-50"
                >
                  <ListChecks className="h-4 w-4" />
                  {showReviewAll ? 'Quay lại từng câu' : 'Xem lại toàn bộ đáp án & giải thích'}
                </button>
                <button
                  type="button"
                  onClick={() => startSession({ ...session })}
                  className="clay-btn clay-btn-secondary inline-flex items-center gap-2 px-4 py-2.5 text-sm"
                >
                  <RotateCcw className="h-4 w-4" />
                  Làm lại bài này
                </button>
              </div>
            </div>

            {/* Per-skill breakdown */}
            {sessionSkillBreakdown.length > 0 && (
              <div className="rounded-2xl border border-white/80 bg-white/90 p-4 space-y-3">
                <div className="flex items-center gap-2 font-heading text-base font-bold text-slate-900">
                  <BarChart3 className="h-5 w-5 text-[#2563EB]" />
                  Đánh giá theo từng dạng bài trong đề này
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {sessionSkillBreakdown.map((sk) => {
                    const pct = Math.round((sk.correct / sk.total) * 100);
                    const isWeak = pct < 70;
                    const barColor =
                      pct >= 85 ? 'bg-emerald-500' : pct >= 70 ? 'bg-blue-500' : 'bg-rose-500';
                    const textColor =
                      pct >= 85 ? 'text-emerald-700' : pct >= 70 ? 'text-blue-700' : 'text-rose-700';
                    return (
                      <div key={sk.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                        <div className="flex items-center justify-between gap-2 text-xs font-bold">
                          <span className="text-slate-800 truncate">{sk.name}</span>
                          <span className={`shrink-0 ${textColor}`}>
                            {sk.correct}/{sk.total} ({pct}%)
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                          <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                        </div>
                        {isWeak && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleStartSkillRemediation(sk.id, 10)}
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-700"
                            >
                              <Target className="h-3 w-3" />
                              Luyện thêm dạng này
                            </button>
                            {sk.relatedTopicIds.length > 0 && byId.has(sk.relatedTopicIds[0]) && (
                              <button
                                type="button"
                                onClick={() => onOpenTopic(sk.relatedTopicIds[0])}
                                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#2563EB] hover:bg-blue-50"
                              >
                                <BookOpen className="h-3 w-3" />
                                Xem chuyên đề ôn lại
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Remediation suggestion callout if weak skills exist */}
            {weakInSession.length > 0 && (
              <div className="rounded-2xl border-2 border-rose-200 bg-rose-50/90 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="h-5 w-5 shrink-0 text-rose-600 mt-0.5" />
                  <div className="text-sm text-rose-950">
                    <div className="font-bold">Đề nghị ôn tập bổ sung</div>
                    <p className="text-xs text-rose-800 mt-0.5">
                      Bé còn nhầm ở {weakInSession.length} dạng:{' '}
                      <strong>{weakInSession.map((s) => s.name).join(', ')}</strong>. Bấm nút bên phải để làm
                      bài tập củng cố riêng ngay!
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleStartSkillRemediation(weakInSession[0].id, 10)}
                  className="clay-btn shrink-0 bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-[0_3px_0_0_#be123c]"
                >
                  Bổ trợ: {weakInSession[0].name}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Full Review All Mode */}
        {submitted && showReviewAll ? (
          <div className="space-y-4">
            {session.questions.map((q, idx) => {
              const userAns = answers[q.id];
              const isOk = userAns === q.answer;
              return (
                <div key={q.id} className="clay-card p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-[#2563EB]">
                        Câu {idx + 1} / {session.questions.length}
                      </span>
                      {q.skillName && (
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                          {q.skillName}
                        </span>
                      )}
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                        isOk ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {isOk ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Đúng (chọn {userAns})
                        </>
                      ) : (
                        <>
                          <XCircle className="h-3.5 w-3.5" />
                          {userAns
                            ? `Sai (chọn ${userAns}, đúng là ${q.answer})`
                            : `Chưa chọn (đúng là ${q.answer})`}
                        </>
                      )}
                    </span>
                  </div>
                  <div
                    className="text-base font-medium text-slate-900 leading-relaxed"
                    dangerouslySetInnerHTML={{ __html: q.questionHtml }}
                  />
                  <div className="grid gap-2 sm:grid-cols-2">
                    {q.options.map((opt) => {
                      const isCorrectOpt = opt.key === q.answer;
                      const isPicked = userAns === opt.key;
                      return (
                        <div
                          key={opt.key}
                          className={`flex items-center gap-2.5 rounded-xl border-2 px-3 py-2 text-sm ${
                            isCorrectOpt
                              ? 'border-emerald-500 bg-emerald-50 font-semibold text-emerald-950'
                              : isPicked
                              ? 'border-rose-400 bg-rose-50 text-rose-950'
                              : 'border-slate-200 bg-slate-50/50 text-slate-700'
                          }`}
                        >
                          <span className="font-extrabold">{opt.key}.</span>
                          <span dangerouslySetInnerHTML={{ __html: opt.html }} />
                        </div>
                      );
                    })}
                  </div>
                  {q.explanation && (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 text-sm text-slate-800">
                      <div className="flex items-center gap-1.5 font-bold text-amber-900 mb-1">
                        <Lightbulb className="h-4 w-4 text-amber-600" />
                        Hướng dẫn &amp; Giải thích
                      </div>
                      <p className="whitespace-pre-line leading-relaxed m-0">{q.explanation}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-4">
            {/* Palette */}
            <div className="clay-card p-4 lg:order-2">
              <div className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-3">
                Danh sách câu hỏi
              </div>
              <div className="grid grid-cols-6 sm:grid-cols-8 lg:grid-cols-5 gap-2">
                {session.questions.map((q, idx) => {
                  const userAns = answers[q.id];
                  const isCurrent = idx === currentIdx;
                  let cls = 'bg-slate-100 text-slate-700 border-slate-200';
                  if (submitted || (instantFeedback && userAns)) {
                    if (userAns === q.answer) {
                      cls = 'bg-emerald-100 text-emerald-800 border-emerald-300';
                    } else if (userAns) {
                      cls = 'bg-rose-100 text-rose-800 border-rose-300';
                    }
                  } else if (userAns) {
                    cls = 'bg-blue-100 text-blue-800 border-blue-300';
                  }
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentIdx(idx)}
                      className={`h-9 rounded-xl border-2 text-xs font-bold transition ${cls} ${
                        isCurrent ? 'ring-2 ring-[#2563EB] ring-offset-1' : ''
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Question Card */}
            <div className="clay-card p-6 lg:col-span-3 lg:order-1 flex flex-col justify-between gap-6">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-[#2563EB]">
                      Câu {currentIdx + 1} / {session.questions.length} • {curQ.subject}
                    </span>
                    {curQ.skillName && (
                      <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                        Dạng: {curQ.skillName}
                      </span>
                    )}
                  </div>
                  {curQ.schoolYear && (
                    <span className="text-xs font-medium text-slate-500">
                      Năm học {curQ.schoolYear}
                    </span>
                  )}
                </div>

                <div
                  className="text-base sm:text-lg font-medium text-slate-900 leading-relaxed"
                  dangerouslySetInnerHTML={{ __html: curQ.questionHtml }}
                />

                <div className="mt-5 grid gap-3">
                  {curQ.options.map((opt) => {
                    const isSelected = picked === opt.key;
                    const isCorrectOpt = opt.key === curQ.answer;
                    let style = 'border-[#DCE7FE] bg-white hover:border-blue-400 hover:bg-blue-50/50';
                    if (showAnswerNow) {
                      if (isCorrectOpt) {
                        style = 'border-emerald-500 bg-emerald-50 text-emerald-950';
                      } else if (isSelected && !isCorrectOpt) {
                        style = 'border-rose-400 bg-rose-50 text-rose-950';
                      } else {
                        style = 'border-slate-200 bg-slate-50/60 opacity-80';
                      }
                    } else if (isSelected) {
                      style = 'border-[#2563EB] bg-blue-50 ring-2 ring-[#2563EB]/20';
                    }

                    return (
                      <button
                        key={opt.key}
                        type="button"
                        disabled={submitted}
                        onClick={() =>
                          setAnswers((prev) => ({
                            ...prev,
                            [curQ.id]: opt.key,
                          }))
                        }
                        className={`flex items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3.5 text-left transition ${style}`}
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold ${
                              isSelected
                                ? 'bg-[#2563EB] text-white'
                                : 'bg-blue-100 text-[#2563EB]'
                            }`}
                          >
                            {opt.key}
                          </span>
                          <span
                            className="text-base font-medium"
                            dangerouslySetInnerHTML={{ __html: opt.html }}
                          />
                        </div>
                        {showAnswerNow && isCorrectOpt && (
                          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                        )}
                        {showAnswerNow && isSelected && !isCorrectOpt && (
                          <XCircle className="h-5 w-5 shrink-0 text-rose-600" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {showAnswerNow && (
                  <div className="mt-4 space-y-3">
                    <div
                      className={`rounded-2xl border p-3.5 text-sm font-semibold ${
                        picked === curQ.answer
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-amber-200 bg-amber-50 text-amber-900'
                      }`}
                    >
                      {picked === curQ.answer
                        ? `Chính xác! Đáp án đúng là ${curQ.answer}.`
                        : `Đáp án đúng là ${curQ.answer}. Hãy xem hướng dẫn bên dưới nhé!`}
                    </div>
                    {curQ.explanation && (
                      <div className="rounded-2xl border-2 border-blue-100 bg-[#F8FAFF] p-4 text-sm text-slate-800">
                        <div className="flex items-center gap-2 font-bold text-[#2563EB] mb-1.5">
                          <Lightbulb className="h-4 w-4 text-amber-500" />
                          Hướng dẫn &amp; Giải thích
                        </div>
                        <p className="whitespace-pre-line leading-relaxed m-0">{curQ.explanation}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-blue-100">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                  className="clay-btn border-2 border-blue-200 bg-white px-4 py-2 text-sm text-slate-700 disabled:opacity-40"
                >
                  Câu trước
                </button>
                {currentIdx < session.questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentIdx((i) => Math.min(session.questions.length - 1, i + 1))
                    }
                    className="clay-btn clay-btn-primary px-5 py-2 text-sm"
                  >
                    Câu tiếp theo
                  </button>
                ) : !submitted ? (
                  <button
                    type="button"
                    onClick={handleSubmit}
                    className="clay-btn clay-btn-secondary px-5 py-2 text-sm"
                  >
                    Hoàn thành &amp; Nộp bài
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- SUBJECT COUNTS FOR TABS ---
  const subjectTabs: { id: 'Toán' | 'Tiếng Việt' | 'Tiếng Anh'; done: number; total: number }[] = (
    ['Toán', 'Tiếng Việt', 'Tiếng Anh'] as const
  ).map((subj) => {
    const sets = quizzes.sets.filter((s) => s.subject === subj);
    const done = sets.filter((s) => Boolean(progress.completedQuizSets[s.id])).length;
    return { id: subj, done, total: sets.length };
  });

  const activeSubjectSets = activeTab === 'analysis' ? [] : quizzes.sets.filter((s) => s.subject === activeTab);
  const filteredSets = activeSubjectSets.filter((s) => {
    if (sourceFilter === 'local' && s.province) return false;
    if (sourceFilter === 'provincial' && !s.province) return false;
    const isDone = Boolean(progress.completedQuizSets[s.id]);
    if (statusFilter === 'done') return isDone;
    if (statusFilter === 'todo') return !isDone;
    return true;
  });

  const activeWrongCount =
    activeTab === 'analysis'
      ? progress.wrongQuestionIds.length
      : quizzes.questions.filter(
          (q) => q.subject === activeTab && progress.wrongQuestionIds.includes(q.id)
        ).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-slate-900">
          Luyện Trắc Nghiệm Tương Tác
        </h1>
        <p className="text-sm text-slate-600">
          Phân tách riêng từng môn học, tự động đánh dấu đề đã làm, đánh giá từng dạng bài và đề xuất bài
          tập bổ trợ khi còn yếu.
        </p>
      </div>

      {/* Prominent Subject & Analysis Tabs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {subjectTabs.map((t) => {
          const isActive = activeTab === t.id;
          const accent =
            t.id === 'Toán'
              ? isActive
                ? 'bg-[#2563EB] text-white border-[#1D4ED8] shadow-[0_4px_0_0_#1D4ED8]'
                : 'bg-white text-slate-800 border-[#DCE7FE] hover:border-blue-300'
              : t.id === 'Tiếng Việt'
              ? isActive
                ? 'bg-amber-500 text-slate-900 border-amber-600 shadow-[0_4px_0_0_#d97706]'
                : 'bg-white text-slate-800 border-[#DCE7FE] hover:border-amber-300'
              : isActive
              ? 'bg-[#EC4899] text-white border-pink-600 shadow-[0_4px_0_0_#be185d]'
              : 'bg-white text-slate-800 border-[#DCE7FE] hover:border-pink-300';
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setActiveTab(t.id);
                setStatusFilter('all');
              }}
              className={`rounded-2xl border-2 p-3.5 text-left transition ${accent}`}
            >
              <div className="font-heading text-base font-extrabold">{t.id}</div>
              <div className={`text-xs font-semibold mt-0.5 ${isActive && t.id !== 'Tiếng Việt' ? 'text-white/90' : 'text-slate-500'}`}>
                Đã làm: {t.done}/{t.total} đề
              </div>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setActiveTab('analysis')}
          className={`rounded-2xl border-2 p-3.5 text-left transition ${
            activeTab === 'analysis'
              ? 'bg-emerald-600 text-white border-emerald-700 shadow-[0_4px_0_0_#15803d]'
              : 'bg-white text-slate-800 border-[#DCE7FE] hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="font-heading text-base font-extrabold">Đánh giá &amp; Bổ trợ</span>
            {weakSkillsOverall.length > 0 && (
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                  activeTab === 'analysis'
                    ? 'bg-white text-rose-600'
                    : 'bg-rose-100 text-rose-700'
                }`}
              >
                {weakSkillsOverall.length} yếu
              </span>
            )}
          </div>
          <div className={`text-xs font-semibold mt-0.5 ${activeTab === 'analysis' ? 'text-emerald-100' : 'text-slate-500'}`}>
            Phân tích &amp; ôn dạng yếu
          </div>
        </button>
      </div>

      {/* --- TAB: ĐÁNH GIÁ & BỔ TRỢ --- */}
      {activeTab === 'analysis' ? (
        <div className="space-y-6">
          {/* Subject Mastery Summary */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {(['Toán', 'Tiếng Việt', 'Tiếng Anh'] as const).map((subj) => {
              const skillsOfSubj = (quizzes.skills || []).filter((s) => s.subject === subj);
              const totalCorrect = skillsOfSubj.reduce(
                (acc, s) => acc + (progress.skillStats[s.id]?.correct || 0),
                0
              );
              const totalAttempted = skillsOfSubj.reduce(
                (acc, s) => acc + (progress.skillStats[s.id]?.total || 0),
                0
              );
              const pct = totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 100) : null;
              const doneSets = quizzes.sets.filter(
                (s) => s.subject === subj && progress.completedQuizSets[s.id]
              ).length;
              const totalSets = quizzes.sets.filter((s) => s.subject === subj).length;
              return (
                <div key={subj} className="clay-card p-5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-heading text-lg font-extrabold text-slate-900">{subj}</span>
                    <Award className="h-5 w-5 text-amber-500" />
                  </div>
                  <div className="text-2xl font-heading font-extrabold text-[#2563EB]">
                    {pct !== null ? `${pct}% chính xác` : 'Chưa làm bài'}
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-blue-100">
                    <div
                      className={`h-full rounded-full transition-all ${
                        pct === null
                          ? 'bg-slate-200'
                          : pct >= 85
                          ? 'bg-emerald-500'
                          : pct >= 65
                          ? 'bg-[#2563EB]'
                          : 'bg-rose-500'
                      }`}
                      style={{ width: `${pct || 0}%` }}
                    />
                  </div>
                  <div className="text-xs text-slate-500 font-medium">
                    Đã làm {doneSets}/{totalSets} đề • {totalAttempted} lượt câu hỏi
                  </div>
                </div>
              );
            })}
          </div>

          {/* Recommended Remediation Exercises */}
          <div className="clay-card border-rose-200 bg-rose-50/50 p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Target className="h-5 w-5 text-rose-600" />
              <h2 className="font-heading text-xl font-extrabold text-slate-900">
                Bài tập đề nghị bổ sung ôn tập
              </h2>
            </div>
            {weakSkillsOverall.length === 0 ? (
              <div className="rounded-2xl border border-blue-100 bg-white p-5 text-center text-sm text-slate-600">
                {Object.keys(progress.skillStats).length === 0
                  ? 'Bé chưa làm bài trắc nghiệm nào. Hãy chọn một môn ở trên để làm thử, hệ thống sẽ tự phân tích điểm mạnh/yếu và đề xuất bài tập bổ trợ nhé!'
                  : 'Tuyệt vời! Hiện không có dạng bài nào dưới 65%. Bé có thể tiếp tục luyện đề nâng cao hoặc chọn bất kỳ dạng nào bên dưới để củng cố.'}
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {weakSkillsOverall.map((item) => (
                  <div
                    key={item.meta.id}
                    className="rounded-2xl border-2 border-rose-200 bg-white p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                          {item.meta.subject} • Cần bổ trợ
                        </span>
                        <span className="text-xs font-extrabold text-rose-600">
                          {item.correct}/{item.total} đúng ({item.pct}%)
                        </span>
                      </div>
                      <h3 className="mt-2 font-heading text-base font-bold text-slate-900">
                        {item.meta.name}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Có {item.meta.questionCount} câu cùng dạng trong kho
                        {item.wrongCountInNotebook > 0
                          ? ` • ${item.wrongCountInNotebook} câu đang nằm trong Sổ tay lỗi sai`
                          : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleStartSkillRemediation(item.meta.id, 10)}
                        className="clay-btn flex-1 bg-rose-600 py-2 px-3 text-xs font-bold text-white shadow-[0_3px_0_0_#be123c] inline-flex items-center justify-center gap-1.5"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Luyện bổ trợ ngay
                      </button>
                      {item.meta.relatedTopicIds.length > 0 &&
                        byId.has(item.meta.relatedTopicIds[0]) && (
                          <button
                            type="button"
                            onClick={() => onOpenTopic(item.meta.relatedTopicIds[0])}
                            className="clay-btn border-2 border-blue-200 bg-white py-2 px-3 text-xs font-bold text-[#2563EB] hover:bg-blue-50 inline-flex items-center gap-1"
                          >
                            <BookOpen className="h-3.5 w-3.5" />
                            Ôn chuyên đề
                          </button>
                        )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* All 17 Skills Detailed Table */}
          <div className="clay-card p-5 space-y-4">
            <h2 className="font-heading text-xl font-extrabold text-slate-900 flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-[#2563EB]" />
              Chi tiết theo tất cả dạng bài ({(quizzes.skills || []).length} dạng)
            </h2>
            <div className="grid gap-3 md:grid-cols-2">
              {(quizzes.skills || []).map((sk) => {
                const st = progress.skillStats[sk.id];
                const pct = st && st.total > 0 ? Math.round((st.correct / st.total) * 100) : null;
                let statusBadge = {
                  label: 'Chưa luyện tập',
                  cls: 'bg-slate-100 text-slate-600',
                  bar: 'bg-slate-200',
                };
                if (pct !== null) {
                  if (pct >= 85) {
                    statusBadge = {
                      label: 'Đã nắm vững',
                      cls: 'bg-emerald-100 text-emerald-700',
                      bar: 'bg-emerald-500',
                    };
                  } else if (pct >= 65) {
                    statusBadge = {
                      label: 'Đang tiến bộ',
                      cls: 'bg-blue-100 text-blue-700',
                      bar: 'bg-blue-500',
                    };
                  } else {
                    statusBadge = {
                      label: 'Cần bổ trợ ngay',
                      cls: 'bg-rose-100 text-rose-700',
                      bar: 'bg-rose-500',
                    };
                  }
                }
                return (
                  <div
                    key={sk.id}
                    className="rounded-2xl border border-[#DCE7FE] bg-[#F8FAFF] p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-bold text-slate-500">{sk.subject}</div>
                        <div className="font-bold text-sm text-slate-900">{sk.name}</div>
                      </div>
                      <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${statusBadge.cls}`}>
                        {statusBadge.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
                        <div
                          className={`h-full rounded-full ${statusBadge.bar}`}
                          style={{ width: `${pct || 0}%` }}
                        />
                      </div>
                      <span className="text-xs font-extrabold text-slate-700 min-w-16 text-right">
                        {st && st.total > 0 ? `${st.correct}/${st.total} (${pct}%)` : `${sk.questionCount} câu`}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleStartSkillRemediation(sk.id, 10)}
                        className="rounded-xl border border-blue-200 bg-white px-3 py-1.5 text-xs font-bold text-[#2563EB] hover:bg-blue-50"
                      >
                        Luyện tập dạng này
                      </button>
                      {sk.relatedTopicIds.length > 0 && byId.has(sk.relatedTopicIds[0]) && (
                        <button
                          type="button"
                          onClick={() => onOpenTopic(sk.relatedTopicIds[0])}
                          className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Mở chuyên đề
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* --- TAB: MÔN HỌC RIÊNG (Toán / Tiếng Việt / Tiếng Anh) --- */
        <div className="space-y-5">
          {/* Quick Modes for current subject */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="clay-hero p-5 flex items-center justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-blue-100">
                  <Sparkles className="h-4 w-4 text-amber-300" />
                  Thử thách nhanh • {activeTab}
                </div>
                <h2 className="mt-1 font-heading text-xl font-bold">
                  Luyện ngẫu nhiên 10 câu {activeTab}
                </h2>
                <p className="mt-1 text-xs text-blue-100">
                  Khởi động nhanh và tự động chấm điểm, đánh giá từng dạng bài.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleStartQuick(activeTab)}
                className="clay-btn clay-btn-secondary shrink-0 inline-flex items-center gap-2 px-4 py-3 text-sm"
              >
                <Play className="h-4 w-4 fill-slate-900" />
                Bắt đầu
              </button>
            </div>

            <div className="clay-card border-rose-200 bg-rose-50/70 p-5 flex items-center justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-rose-600">
                  <HelpCircle className="h-4 w-4" />
                  Sổ tay lỗi sai • {activeTab}
                </div>
                <h2 className="mt-1 font-heading text-xl font-bold text-slate-900">
                  {activeWrongCount} câu cần ôn lại
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Làm đúng lại sẽ tự động gỡ khỏi Sổ tay lỗi sai.
                </p>
              </div>
              <button
                type="button"
                disabled={activeWrongCount === 0}
                onClick={() => handleStartWrongReview(activeTab)}
                className="clay-btn shrink-0 bg-rose-600 px-4 py-3 text-sm text-white shadow-[0_4px_0_0_#be123c] disabled:opacity-40"
              >
                Ôn lại ngay
              </button>
            </div>
          </div>

          {/* Filter by source & completion status */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="font-heading text-lg font-extrabold text-slate-900">
              Bộ đề {activeTab} ({filteredSets.length}/{activeSubjectSets.length} đề)
            </div>
            <div className="flex flex-wrap gap-2">
              <div className="flex gap-1.5 rounded-2xl border border-violet-200 bg-violet-50/70 p-1">
                {(
                  [
                    { id: 'all', label: 'Tất cả nguồn' },
                    { id: 'local', label: 'Bắc Ninh & Bắc Giang' },
                    { id: 'provincial', label: 'Các tỉnh khác' },
                  ] as { id: SourceFilter; label: string }[]
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSourceFilter(f.id)}
                    className={`rounded-xl px-3 py-1 text-xs font-bold transition ${
                      sourceFilter === f.id
                        ? 'bg-violet-600 text-white'
                        : 'text-violet-800 hover:bg-violet-100'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <div className="flex gap-1.5">
                {(
                  [
                    { id: 'all', label: 'Tất cả' },
                    { id: 'todo', label: 'Chưa làm' },
                    { id: 'done', label: 'Đã làm' },
                  ] as { id: StatusFilter; label: string }[]
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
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
          </div>

          {/* Sets Grid */}
          {filteredSets.length === 0 ? (
            <div className="clay-card p-8 text-center text-sm text-slate-500">
              Không có bộ đề nào khớp với bộ lọc hiện tại.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredSets.map((s) => {
                const comp = progress.completedQuizSets[s.id];
                const isDone = Boolean(comp);
                const badgeColor =
                  s.subject === 'Toán'
                    ? 'bg-blue-100 text-blue-800'
                    : s.subject === 'Tiếng Việt'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-pink-100 text-pink-800';
                return (
                  <div
                    key={s.id}
                    className={`clay-card clay-card-interactive p-5 flex flex-col justify-between gap-4 ${
                      isDone ? 'border-emerald-300 bg-emerald-50/30' : ''
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${badgeColor}`}>
                            {s.subject}
                          </span>
                          {s.province && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 border border-violet-200 px-2.5 py-0.5 text-xs font-bold text-violet-700">
                              <MapPin className="h-3 w-3" />
                              {s.province}
                            </span>
                          )}
                        </div>
                        {isDone ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Đã làm
                          </span>
                        ) : (
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-500">
                            Chưa làm
                          </span>
                        )}
                      </div>
                      <h3 className="mt-3 font-heading text-lg font-bold text-slate-900">{s.title}</h3>
                      <p className="mt-1 text-xs text-slate-500">
                        {s.questionCount} câu trắc nghiệm kèm giải thích chi tiết
                      </p>
                      {comp && (
                        <div className="mt-2.5 rounded-xl bg-white/90 border border-emerald-200 px-3 py-2 text-xs text-slate-700 flex items-center justify-between gap-2">
                          <span>
                            Cao nhất:{' '}
                            <strong className="text-emerald-700">{comp.bestScore.toFixed(1)}/10</strong>
                          </span>
                          <span className="text-slate-500">Lần làm: {comp.attempts}</span>
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleStartSet(s)}
                      className={`clay-btn w-full py-2.5 text-sm inline-flex items-center justify-center gap-2 ${
                        isDone
                          ? 'border-2 border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50 shadow-[0_3px_0_0_#a7f3d0]'
                          : 'clay-btn-primary'
                      }`}
                    >
                      {isDone ? <RotateCcw className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                      {isDone ? 'Làm lại đề' : 'Làm bài ngay'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
