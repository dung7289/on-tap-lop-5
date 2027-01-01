import {
  Award,
  BookOpen,
  ClipboardCheck,
  Flame,
  FolderOpen,
  Play,
  RotateCcw,
  Sparkles,
  Star,
  Target,
  TrendingUp,
} from 'lucide-react';
import type { AppTab, CatalogData, QuizzesData, UserProgress } from '../types';

interface DashboardProps {
  catalog: CatalogData;
  quizzes: QuizzesData;
  progress: UserProgress;
  onNavigate: (tab: AppTab) => void;
  onOpenTopicsLevel: (level: 'basic' | 'advanced') => void;
  onOpenAnalysis: () => void;
  onQuickQuiz: () => void;
  onResetProgress: () => void;
}

export function Dashboard({
  catalog,
  quizzes,
  progress,
  onNavigate,
  onOpenTopicsLevel,
  onOpenAnalysis,
  onQuickQuiz,
  onResetProgress,
}: DashboardProps) {
  const basicTopicsCount = catalog.items.filter((it) => it.groupId === 'luyen_tap_co_ban').length;
  const completedBasicTopics = catalog.items.filter(
    (it) => it.groupId === 'luyen_tap_co_ban' && progress.completedDocIds.includes(it.id)
  ).length;
  const advancedTopicsCount = catalog.items.filter(
    (it) => it.groupId === 'chuyen_de_toan' || it.groupId === 'ti_so_phan_tram'
  ).length;
  const completedAdvancedTopics = catalog.items.filter(
    (it) =>
      (it.groupId === 'chuyen_de_toan' || it.groupId === 'ti_so_phan_tram') &&
      progress.completedDocIds.includes(it.id)
  ).length;
  const mathTopicsCount = basicTopicsCount + advancedTopicsCount;
  const completedTopics = completedBasicTopics + completedAdvancedTopics;
  const examDocsCount = catalog.items.filter(
    (it) => (it.role === 'de_thi' || it.role === 'de_va_dap_an') && !it.duplicateOfId
  ).length;

  const recentScores = progress.examHistory.slice(0, 8).reverse();
  const avgScore =
    progress.examHistory.length > 0
      ? (
          progress.examHistory.reduce((acc, e) => acc + (e.score / e.maxScore) * 10, 0) /
          progress.examHistory.length
        ).toFixed(1)
      : '—';

  const badges = [
    {
      id: 'start',
      title: 'Khởi hành',
      desc: 'Hoàn thành bài đầu tiên',
      unlocked: progress.examHistory.length >= 1 || completedTopics >= 1,
    },
    {
      id: 'stars-50',
      title: 'Ngôi sao chăm chỉ',
      desc: 'Tích lũy 50 sao trở lên',
      unlocked: progress.stars >= 50,
    },
    {
      id: 'topic-5',
      title: 'Nhà toán học nhí',
      desc: 'Xong 5 chuyên đề Toán 5',
      unlocked: completedTopics >= 5,
    },
    {
      id: 'score-9',
      title: 'Điểm 9+ xuất sắc',
      desc: 'Đạt từ 9.0/10 điểm một bài',
      unlocked: progress.examHistory.some((e) => (e.score / e.maxScore) * 10 >= 9),
    },
  ];

  const weakTop3 = (quizzes.skills || [])
    .map((sk) => {
      const st = progress.skillStats[sk.id];
      if (!st || st.total === 0) return null;
      const pct = Math.round((st.correct / st.total) * 100);
      return pct < 70 ? { ...sk, correct: st.correct, total: st.total, pct } : null;
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .sort((a, b) => a.pct - b.pct)
    .slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="clay-hero p-6 sm:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/20 px-3.5 py-1 text-xs font-bold backdrop-blur">
              <Sparkles className="h-4 w-4 text-amber-300" />
              Kho ôn luyện vào lớp 6 chất lượng cao • {catalog.items.length} tài liệu
            </div>
            <h1 className="font-heading text-2xl sm:text-4xl font-extrabold leading-tight">
              Chào {progress.studentName}, hôm nay mình cùng ôn tập nhé!
            </h1>
            <p className="text-blue-100 text-sm sm:text-base">
              Lộ trình rõ ràng từ <strong>Cơ bản</strong> (12 chủ đề Luyện tập) đến{' '}
              <strong>Nâng cao</strong> (22 chuyên đề Toán, đề Nguyễn Đăng Đạo &amp; Lê Quý Đôn, 20 đề
              thi thử, đề 7 tỉnh khác) và sách Tập Làm Văn Kỳ 1.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => onOpenTopicsLevel('basic')}
                className="clay-btn clay-btn-secondary inline-flex items-center gap-2 px-5 py-3 text-sm font-bold text-slate-900"
              >
                <BookOpen className="h-4 w-4" />
                Học Toán Cơ Bản (12 chủ đề)
              </button>
              <button
                type="button"
                onClick={onQuickQuiz}
                className="clay-btn inline-flex items-center gap-2 bg-white px-5 py-3 text-sm font-bold text-[#2563EB] hover:bg-blue-50"
              >
                <Play className="h-4 w-4 fill-[#2563EB]" />
                Luyện nhanh 10 câu
              </button>
              <button
                type="button"
                onClick={() => onOpenTopicsLevel('advanced')}
                className="clay-btn inline-flex items-center gap-2 border-2 border-white/40 bg-white/15 px-5 py-3 text-sm font-bold text-white hover:bg-white/25"
              >
                <ClipboardCheck className="h-4 w-4" />
                Phần Nâng Cao
              </button>
            </div>
          </div>

          {/* Right Quick Streak Box */}
          <div className="grid grid-cols-2 gap-3 shrink-0 sm:w-72">
            <div className="rounded-2xl bg-white/15 p-4 backdrop-blur border border-white/20">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-100">
                <Star className="h-4 w-4 fill-amber-300 text-amber-300" />
                Tổng sao
              </div>
              <div className="mt-1 font-heading text-3xl font-extrabold">{progress.stars}</div>
            </div>
            <div className="rounded-2xl bg-white/15 p-4 backdrop-blur border border-white/20">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-100">
                <Flame className="h-4 w-4 text-amber-300" />
                Chuỗi ngày
              </div>
              <div className="mt-1 font-heading text-3xl font-extrabold">{progress.streak}</div>
            </div>
            <div className="col-span-2 rounded-2xl bg-white/15 p-3.5 backdrop-blur border border-white/20 flex items-center justify-between">
              <span className="text-xs font-semibold text-blue-100">Câu cần ôn lại</span>
              <button
                type="button"
                onClick={() => onNavigate('quiz')}
                className="rounded-xl bg-white px-3 py-1 text-xs font-bold text-[#2563EB] hover:bg-blue-50"
              >
                {progress.wrongQuestionIds.length} câu sai
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 2-Tier Learning Path: Cơ bản -> Nâng cao */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="clay-card border-2 border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-50/60 p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1 text-xs font-extrabold text-white">
                <BookOpen className="h-3.5 w-3.5" />
                MỨC CƠ BẢN • MỚI THÊM
              </span>
              <span className="text-xs font-bold text-emerald-800">
                Đã học: {completedBasicTopics}/{basicTopicsCount} chủ đề
              </span>
            </div>
            <h2 className="font-heading text-xl sm:text-2xl font-extrabold text-emerald-950">
              Luyện Tập Toán Cơ Bản (12 chủ đề)
            </h2>
            <p className="text-sm text-emerald-900/80">
              Tổng hợp toàn bộ tài liệu trong thư mục <strong>Luyện tập</strong> — giúp bé nắm chắc nền
              tảng từng dạng toán (Cấu tạo số, Dãy số, Phân số, Tỉ số %, Tỉ lệ, Tính ngược, Giả thiết tạm,
              Công việc chung, Hình học, Chuyển động) với ô chấm đúng/sai tự động.
            </p>
            <div className="h-2 w-full overflow-hidden rounded-full bg-emerald-200/70">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all"
                style={{
                  width: `${basicTopicsCount ? (completedBasicTopics / basicTopicsCount) * 100 : 0}%`,
                }}
              />
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenTopicsLevel('basic')}
            className="clay-btn w-full sm:w-auto self-start bg-emerald-600 text-white px-5 py-2.5 text-sm font-extrabold shadow-[0_4px_0_0_#15803d]"
          >
            Học Toán Cơ Bản ngay →
          </button>
        </div>

        <div className="clay-card border-2 border-blue-200 bg-gradient-to-br from-blue-50 to-indigo-50/70 p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#2563EB] px-3 py-1 text-xs font-extrabold text-white">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                MỨC NÂNG CAO • ÔN THI CLC
              </span>
              <span className="text-xs font-bold text-blue-900">
                Đã học: {completedAdvancedTopics}/{advancedTopicsCount} chuyên đề
              </span>
            </div>
            <h2 className="font-heading text-xl sm:text-2xl font-extrabold text-slate-900">
              Chuyên Đề Nâng Cao &amp; Luyện Đề Thi CLC
            </h2>
            <p className="text-sm text-slate-700">
              Toàn bộ các phần trước đây: <strong>22 chuyên đề Toán nâng cao</strong>,{' '}
              <strong>{quizzes.totalSets} bộ trắc nghiệm ({quizzes.totalQuestions} câu)</strong>, đề
              Nguyễn Đăng Đạo, Lê Quý Đôn, 20 đề thi thử và 12 đề tham khảo từ 7 tỉnh/thành phố khác.
            </p>
            <div className="h-2 w-full overflow-hidden rounded-full bg-blue-200/70">
              <div
                className="h-full rounded-full bg-[#2563EB] transition-all"
                style={{
                  width: `${
                    advancedTopicsCount ? (completedAdvancedTopics / advancedTopicsCount) * 100 : 0
                  }%`,
                }}
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onOpenTopicsLevel('advanced')}
              className="clay-btn clay-btn-primary px-4 py-2.5 text-xs sm:text-sm font-extrabold"
            >
              22 Chuyên đề nâng cao
            </button>
            <button
              type="button"
              onClick={() => onNavigate('quiz')}
              className="clay-btn border-2 border-blue-200 bg-white px-4 py-2.5 text-xs sm:text-sm font-bold text-[#2563EB] hover:bg-blue-50"
            >
              Luyện Trắc Nghiệm
            </button>
            <button
              type="button"
              onClick={() => onNavigate('exam')}
              className="clay-btn border-2 border-amber-300 bg-amber-50 px-4 py-2.5 text-xs sm:text-sm font-bold text-amber-900 hover:bg-amber-100"
            >
              Phòng Thi Thử
            </button>
          </div>
        </div>
      </section>

      {/* 4 Stat Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('quiz')}
          className="clay-card clay-card-interactive p-5 text-left"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-500">Ngân hàng trắc nghiệm</span>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-pink-100 text-[#EC4899]">
              <Sparkles className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-2 font-heading text-3xl font-extrabold text-slate-900">
            {quizzes.totalQuestions} câu
          </div>
          <div className="mt-1 text-xs font-medium text-slate-500">
            {quizzes.totalSets} bộ đề Toán • Tiếng Việt • Tiếng Anh
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('topics')}
          className="clay-card clay-card-interactive p-5 text-left"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-500">Chuyên đề Toán 5</span>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-[#2563EB]">
              <BookOpen className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-2 font-heading text-3xl font-extrabold text-slate-900">
            {completedTopics} / {mathTopicsCount}
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-blue-100">
            <div
              className="h-full rounded-full bg-[#2563EB] transition-all"
              style={{ width: `${mathTopicsCount ? (completedTopics / mathTopicsCount) * 100 : 0}%` }}
            />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('exam')}
          className="clay-card clay-card-interactive p-5 text-left"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-500">Đề thi &amp; thi thử</span>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
              <ClipboardCheck className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-2 font-heading text-3xl font-extrabold text-slate-900">
            {examDocsCount} đề
          </div>
          <div className="mt-1 text-xs font-medium text-slate-500">
            Kèm hướng dẫn chấm &amp; đồng hồ bấm giờ
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('library')}
          className="clay-card clay-card-interactive p-5 text-left"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-500">Điểm trung bình đã làm</span>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600">
              <TrendingUp className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-2 font-heading text-3xl font-extrabold text-slate-900">{avgScore}</div>
          <div className="mt-1 text-xs font-medium text-slate-500">
            Đã lưu {progress.examHistory.length} lượt làm bài
          </div>
        </button>
      </section>

      {/* Weak Skills / Evaluation Callout */}
      {weakTop3.length > 0 && (
        <section className="clay-card border-rose-200 bg-rose-50/60 p-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-heading text-lg font-extrabold text-rose-800">
              <Target className="h-5 w-5 text-rose-600" />
              Góc Đánh Giá &amp; Dạng Cần Ôn Thêm
            </div>
            <div className="flex flex-wrap gap-2">
              {weakTop3.map((sk) => (
                <span
                  key={sk.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-white px-3 py-1 text-xs font-bold text-slate-800"
                >
                  {sk.subject}: {sk.name}{' '}
                  <span className="text-rose-600">({sk.pct}%)</span>
                </span>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenAnalysis}
            className="clay-btn shrink-0 bg-rose-600 px-5 py-2.5 text-sm font-bold text-white shadow-[0_4px_0_0_#be123c]"
          >
            Xem đánh giá &amp; Bổ trợ
          </button>
        </section>
      )}

      {/* Catalog Groups + Score Chart & Badges */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Groups Overview */}
        <section className="clay-card p-6 lg:col-span-2">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="font-heading text-xl font-bold text-slate-900 flex items-center gap-2">
              <FolderOpen className="h-5 w-5 text-[#2563EB]" />
              {catalog.groups.length} Kho Học Liệu Đã Tổng Hợp ({catalog.items.length} tệp)
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('library')}
              className="text-sm font-semibold text-[#2563EB] hover:underline"
            >
              Xem tất cả
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {catalog.groups.map((grp) => {
              const handleGroupClick = () => {
                if (grp.id === 'luyen_tap_co_ban') {
                  onOpenTopicsLevel('basic');
                } else if (grp.id === 'chuyen_de_toan' || grp.id === 'ti_so_phan_tram') {
                  onOpenTopicsLevel('advanced');
                } else if (grp.id === 'tap_lam_van') {
                  onNavigate('library');
                } else {
                  onNavigate('exam');
                }
              };
              const isBasic = grp.id === 'luyen_tap_co_ban';
              return (
                <button
                  key={grp.id}
                  type="button"
                  onClick={handleGroupClick}
                  className={`rounded-2xl border-2 p-4 text-left transition ${
                    isBasic
                      ? 'border-emerald-300 bg-emerald-50/50 hover:bg-emerald-50'
                      : 'border-[#DCE7FE] bg-[#F8FAFF] hover:border-blue-300 hover:bg-blue-50/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{grp.name}</span>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        isBasic
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-blue-100 text-[#2563EB]'
                      }`}
                    >
                      {grp.count} tệp
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600 line-clamp-2">{grp.description}</p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Badges & Recent History */}
        <section className="clay-card p-6 flex flex-col justify-between gap-5">
          <div>
            <h2 className="font-heading text-xl font-bold text-slate-900 flex items-center gap-2 mb-3">
              <Award className="h-5 w-5 text-amber-500" />
              Huy hiệu &amp; Lịch sử điểm
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              {badges.map((b) => (
                <div
                  key={b.id}
                  className={`rounded-2xl border p-3 text-xs ${
                    b.unlocked
                      ? 'border-amber-300 bg-amber-50 text-amber-900'
                      : 'border-slate-200 bg-slate-50 text-slate-400'
                  }`}
                >
                  <div className="font-bold">{b.title}</div>
                  <div className="mt-0.5 leading-snug">{b.desc}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-blue-100 bg-[#F8FAFF] p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                8 lần làm bài gần nhất (thang 10)
              </span>
              {progress.examHistory.length > 0 && (
                <button
                  type="button"
                  onClick={onResetProgress}
                  title="Đặt lại tiến độ"
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-red-600"
                >
                  <RotateCcw className="h-3 w-3" />
                  Đặt lại
                </button>
              )}
            </div>
            {recentScores.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                Chưa có lượt làm bài nào. Hãy thử làm 1 bài trắc nghiệm nhé!
              </p>
            ) : (
              <div className="space-y-2">
                <svg viewBox="0 0 240 80" className="w-full h-20 overflow-visible" aria-label="Biểu đồ điểm số">
                  <line x1="0" y1="70" x2="240" y2="70" stroke="#CBD5E1" strokeWidth="1" />
                  <line x1="0" y1="35" x2="240" y2="35" stroke="#E2E8F0" strokeDasharray="3 3" strokeWidth="1" />
                  {recentScores.map((item, idx) => {
                    const norm = Math.max(0, Math.min(10, (item.score / item.maxScore) * 10));
                    const barW = 20;
                    const gap = recentScores.length > 1 ? (240 - barW) / (recentScores.length - 1) : 0;
                    const x = recentScores.length === 1 ? 110 : idx * gap;
                    const h = (norm / 10) * 58;
                    const y = 70 - h;
                    return (
                      <g key={item.id}>
                        <rect
                          x={x}
                          y={y}
                          width={barW}
                          height={Math.max(4, h)}
                          rx="6"
                          fill={norm >= 8 ? '#16A34A' : norm >= 5 ? '#2563EB' : '#F59E0B'}
                        />
                        <text
                          x={x + barW / 2}
                          y={Math.max(10, y - 4)}
                          textAnchor="middle"
                          fontSize="9"
                          fontWeight="700"
                          fill="#0F172A"
                        >
                          {norm.toFixed(1)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
                <div className="max-h-24 overflow-y-auto space-y-1 text-xs">
                  {progress.examHistory.slice(0, 4).map((e) => (
                    <div key={e.id} className="flex items-center justify-between gap-2 text-slate-700">
                      <span className="truncate">{e.title}</span>
                      <span className="shrink-0 font-bold text-[#2563EB]">
                        {e.score.toFixed(1)}/{e.maxScore}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
