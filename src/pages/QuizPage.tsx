import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  HelpCircle,
  Lightbulb,
  ListChecks,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import type { QuizQuestion, QuizSet, QuizzesData, UserProgress } from '../types';

interface QuizPageProps {
  quizzes: QuizzesData;
  progress: UserProgress;
  autoStartQuick?: boolean;
  onConsumedAutoStart?: () => void;
  onRecordResult: (
    title: string,
    subject: 'Toán' | 'Tiếng Việt' | 'Tiếng Anh',
    score: number,
    correctCount: number,
    totalQuestions: number,
    durationSec: number,
    wrongIdsToAdd: string[],
    resolvedWrongIds: string[],
    earnedStars: number
  ) => void;
}

type SubjectFilter = 'Tất cả' | 'Toán' | 'Tiếng Việt' | 'Tiếng Anh';

interface ActiveSession {
  title: string;
  subject: 'Toán' | 'Tiếng Việt' | 'Tiếng Anh';
  questions: QuizQuestion[];
  isReviewWrong: boolean;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function QuizPage({
  quizzes,
  progress,
  autoStartQuick,
  onConsumedAutoStart,
  onRecordResult,
}: QuizPageProps) {
  const [subjectFilter, setSubjectFilter] = useState<SubjectFilter>('Tất cả');
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, 'A' | 'B' | 'C' | 'D'>>({});
  const [submitted, setSubmitted] = useState(false);
  const [showReviewAll, setShowReviewAll] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [instantFeedback, setInstantFeedback] = useState(true);

  const questionsBySet = useMemo(() => {
    const map = new Map<string, QuizQuestion[]>();
    for (const q of quizzes.questions) {
      const list = map.get(q.setId) || [];
      list.push(q);
      map.set(q.setId, list);
    }
    return map;
  }, [quizzes.questions]);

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

  const filteredSets = useMemo(() => {
    if (subjectFilter === 'Tất cả') return quizzes.sets;
    return quizzes.sets.filter((s) => s.subject === subjectFilter);
  }, [quizzes.sets, subjectFilter]);

  const wrongQuestions = useMemo(() => {
    const set = new Set(progress.wrongQuestionIds);
    return quizzes.questions.filter((q) => set.has(q.id));
  }, [quizzes.questions, progress.wrongQuestionIds]);

  const handleStartSet = (setItem: QuizSet) => {
    const qs = questionsBySet.get(setItem.id) || [];
    if (qs.length === 0) return;
    startSession({
      title: setItem.title,
      subject: setItem.subject,
      questions: qs,
      isReviewWrong: false,
    });
  };

  const handleStartQuick = (subj: SubjectFilter) => {
    const pool =
      subj === 'Tất cả'
        ? quizzes.questions
        : quizzes.questions.filter((q) => q.subject === subj);
    startSession({
      title: subj === 'Tất cả' ? 'Luyện nhanh 10 câu tổng hợp' : `Luyện nhanh 10 câu ${subj}`,
      subject: subj === 'Tất cả' ? 'Toán' : subj,
      questions: shuffle(pool).slice(0, 10),
      isReviewWrong: false,
    });
  };

  const handleStartWrongReview = () => {
    if (wrongQuestions.length === 0) return;
    startSession({
      title: `Ôn lại ${wrongQuestions.length} câu làm sai`,
      subject: wrongQuestions[0].subject,
      questions: wrongQuestions,
      isReviewWrong: true,
    });
  };

  const handleSubmit = () => {
    if (!session || submitted) return;
    setSubmitted(true);
    let correctCount = 0;
    const wrongToAdd: string[] = [];
    const resolvedWrong: string[] = [];

    for (const q of session.questions) {
      const picked = answers[q.id];
      if (picked === q.answer) {
        correctCount++;
        resolvedWrong.push(q.id);
      } else {
        wrongToAdd.push(q.id);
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
      earnedStars
    );
  };

  if (session) {
    const curQ = session.questions[currentIdx];
    const picked = answers[curQ.id];
    const showAnswerNow = submitted || (instantFeedback && Boolean(picked));
    const answeredCount = Object.keys(answers).length;
    const correctCount = session.questions.filter((q) => answers[q.id] === q.answer).length;
    const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
    const secs = String(elapsedSec % 60).padStart(2, '0');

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

        {/* Result Banner if submitted */}
        {submitted && (
          <div className="clay-card border-emerald-200 bg-gradient-to-r from-emerald-50 to-blue-50 p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow">
                  <Trophy className="h-7 w-7" />
                </div>
                <div>
                  <h2 className="font-heading text-2xl font-extrabold text-slate-900">
                    Kết quả: {correctCount}/{session.questions.length} câu đúng (
                    {((correctCount / session.questions.length) * 10).toFixed(1)} điểm)
                  </h2>
                  <p className="text-sm text-slate-600">
                    Bé nhận thêm +{Math.max(2, correctCount * 2)} sao! Các câu làm sai đã được lưu vào Sổ tay
                    để ôn lại.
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
                  onClick={() =>
                    startSession({
                      ...session,
                    })
                  }
                  className="clay-btn clay-btn-secondary inline-flex items-center gap-2 px-4 py-2.5 text-sm"
                >
                  <RotateCcw className="h-4 w-4" />
                  Làm lại bài này
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Full Review All Mode after submission */}
        {submitted && showReviewAll ? (
          <div className="space-y-4">
            {session.questions.map((q, idx) => {
              const userAns = answers[q.id];
              const isOk = userAns === q.answer;
              return (
                <div key={q.id} className="clay-card p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-[#2563EB]">
                      Câu {idx + 1} / {session.questions.length}
                    </span>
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
                          {userAns ? `Sai (chọn ${userAns}, đúng là ${q.answer})` : `Chưa chọn (đúng là ${q.answer})`}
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
        /* Question Palette + Active Question */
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
                <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-[#2563EB]">
                  Câu {currentIdx + 1} / {session.questions.length} • {curQ.subject}
                </span>
                {curQ.schoolYear && (
                  <span className="text-xs font-medium text-slate-500">Năm học {curQ.schoolYear}</span>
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-slate-900">
            Luyện Trắc Nghiệm Tương Tác
          </h1>
          <p className="text-sm text-slate-600">
            {quizzes.totalQuestions} câu hỏi tuyển chọn từ {quizzes.totalSets} bộ đề kèm đáp án chuẩn tự
            động chấm điểm.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(['Tất cả', 'Toán', 'Tiếng Việt', 'Tiếng Anh'] as SubjectFilter[]).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSubjectFilter(s)}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                subjectFilter === s
                  ? 'bg-[#2563EB] text-white shadow-[0_3px_0_0_#1D4ED8]'
                  : 'bg-white text-slate-700 border border-blue-200 hover:bg-blue-50'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Quick Modes */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="clay-hero p-5 flex items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-blue-100">
              <Sparkles className="h-4 w-4 text-amber-300" />
              Thử thách nhanh
            </div>
            <h2 className="mt-1 font-heading text-xl font-bold">
              Luyện ngẫu nhiên 10 câu ({subjectFilter})
            </h2>
            <p className="mt-1 text-xs text-blue-100">
              Trộn ngẫu nhiên câu hỏi từ kho đề thực tế để bé khởi động mỗi ngày.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleStartQuick(subjectFilter)}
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
              Sổ tay lỗi sai
            </div>
            <h2 className="mt-1 font-heading text-xl font-bold text-slate-900">
              {wrongQuestions.length} câu cần ôn lại
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Làm đúng lại sẽ tự động gỡ khỏi Sổ tay lỗi sai.
            </p>
          </div>
          <button
            type="button"
            disabled={wrongQuestions.length === 0}
            onClick={handleStartWrongReview}
            className="clay-btn shrink-0 bg-rose-600 px-4 py-3 text-sm text-white shadow-[0_4px_0_0_#be123c] disabled:opacity-40"
          >
            Ôn lại ngay
          </button>
        </div>
      </div>

      {/* Sets Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filteredSets.map((s) => {
          const badgeColor =
            s.subject === 'Toán'
              ? 'bg-blue-100 text-blue-800'
              : s.subject === 'Tiếng Việt'
              ? 'bg-amber-100 text-amber-800'
              : 'bg-pink-100 text-pink-800';
          return (
            <div key={s.id} className="clay-card clay-card-interactive p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${badgeColor}`}>
                    {s.subject}
                  </span>
                  {s.schoolYear && (
                    <span className="text-xs font-semibold text-slate-500">{s.schoolYear}</span>
                  )}
                </div>
                <h3 className="mt-3 font-heading text-lg font-bold text-slate-900">{s.title}</h3>
                <p className="mt-1 text-xs text-slate-500">
                  {s.questionCount} câu trắc nghiệm kèm đáp án chuẩn
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleStartSet(s)}
                className="clay-btn clay-btn-primary w-full py-2.5 text-sm inline-flex items-center justify-center gap-2"
              >
                <Play className="h-4 w-4" />
                Làm bài ngay
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
