import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Circle,
  NotebookPen,
  Search,
} from 'lucide-react';
import { DocumentViewer } from '../components/DocumentViewer';
import { foldVietnamese } from '../hooks/useAppData';
import type { CatalogData, CatalogItem, UserProgress } from '../types';

interface TopicsPageProps {
  catalog: CatalogData;
  byId: Map<string, CatalogItem>;
  progress: UserProgress;
  initialTopicId?: string | null;
  onConsumedInitialTopic?: () => void;
  onToggleCompleted: (docId: string) => void;
  onSaveNote: (docId: string, text: string) => void;
}

function extractTopicOrder(title: string): number {
  const m = title.match(/chuyên\s*đề\s*(\d+)/i) || title.match(/chuyen\s*de\s*(\d+)/i);
  if (m) return Number.parseInt(m[1], 10);
  if (/tỉ số phần trăm/i.test(title)) return 22;
  return 99;
}

const TOPIC_SUMMARIES: Record<number, string> = {
  1: 'Cấu tạo số tự nhiên, lập số từ các chữ số cho trước và các bài toán về chữ số tận cùng.',
  2: 'Tìm số trung bình cộng, dạng toán nhiều hơn/ít hơn trung bình cộng và ứng dụng.',
  3: 'So sánh, tính nhanh dãy phân số, tìm phân số và giải toán lời văn về phân số.',
  4: 'Bài toán tìm hai số khi biết hiệu và tỉ số của hai số đó (vẽ sơ đồ đoạn thẳng).',
  5: 'Bài toán tìm hai số khi biết tổng và tỉ số của hai số đó, nâng cao ẩn tổng hoặc ẩn tỉ.',
  6: 'Tìm hai số khi biết hiệu, các bài toán thêm bớt giữ nguyên hiệu hoặc thay đổi hiệu.',
  7: 'Tìm hai số khi biết tổng và hiệu của hai số đó, bài toán chu vi và diện tích.',
  8: 'Phương pháp tính ngược từ cuối cho các bài toán mua bán, cho nhận nhiều bước.',
  9: 'Quan hệ tỉ lệ thuận, tỉ lệ nghịch và phương pháp rút về đơn vị, tìm tỉ số.',
  10: 'Dấu hiệu chia hết cho 2, 3, 5, 9, phép chia có dư và tìm chữ số thay thế.',
  11: 'Tính tỉ số phần trăm, tăng giảm phần trăm, giá vốn – giá bán và bài toán thực tế.',
  12: 'Tính giá trị biểu thức, tính nhanh bằng tính chất giao hoán, kết hợp, phân phối.',
  13: 'Tìm quy luật dãy số cách đều, dãy Fibonacci, tính tổng và tìm số hạng thứ n.',
  14: 'Cấu tạo số thập phân, dịch dấu phẩy và bốn phép tính với số thập phân.',
  15: 'Chu vi, diện tích tam giác, hình thang, hình tròn; thể tích hình hộp chữ nhật, lập phương.',
  16: 'Chuyển động đều, cùng chiều, ngược chiều, ca nô xuôi/ngược dòng và tàu chạy qua cầu.',
  17: 'Toán trồng cây trên đường thẳng (hai đầu có cây/không cây) và trên đường khép kín.',
  18: 'Bài toán tính tuổi dựa vào hiệu số tuổi không đổi theo thời gian.',
  19: 'Bài toán công việc chung, hai vòi nước cùng chảy vào bể và quy ước công việc là 1 đơn vị.',
  20: 'Phương pháp giả thiết tạm giải các bài toán hai đối tượng (gà – chó, thuyền – người).',
  21: 'Suy luận logic, lập bảng loại trừ, nguyên lý Dirichlet và bài toán thực tế.',
  22: 'Hệ thống 36+ bài tập chọn lọc về Tỉ số phần trăm từ cơ bản đến nâng cao thi CLC.',
};

function getTopicSummary(order: number, rawExcerpt: string): string {
  if (TOPIC_SUMMARIES[order]) return TOPIC_SUMMARIES[order];
  const collapsed = rawExcerpt
    .replace(/\s+/g, ' ')
    .trim();
  return collapsed || 'Tài liệu lý thuyết và hệ thống bài tập nâng cao Toán lớp 5.';
}

export function TopicsPage({
  catalog,
  byId,
  progress,
  initialTopicId,
  onConsumedInitialTopic,
  onToggleCompleted,
  onSaveNote,
}: TopicsPageProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'todo' | 'done'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (initialTopicId) {
      setSelectedId(initialTopicId);
      onConsumedInitialTopic?.();
    }
  }, [initialTopicId, onConsumedInitialTopic]);

  const topics = useMemo(() => {
    return catalog.items
      .filter((it) => it.groupId === 'chuyen_de_toan' || it.groupId === 'ti_so_phan_tram')
      .sort((a, b) => extractTopicOrder(a.title) - extractTopicOrder(b.title));
  }, [catalog.items]);

  const completedCount = topics.filter((t) => progress.completedDocIds.includes(t.id)).length;

  const filteredTopics = useMemo(() => {
    const q = foldVietnamese(search);
    return topics.filter((t) => {
      const done = progress.completedDocIds.includes(t.id);
      if (statusFilter === 'done' && !done) return false;
      if (statusFilter === 'todo' && done) return false;
      if (!q) return true;
      return (
        foldVietnamese(t.title).includes(q) || foldVietnamese(t.excerpt || '').includes(q)
      );
    });
  }, [topics, search, statusFilter, progress.completedDocIds]);

  const selectedDoc = selectedId ? byId.get(selectedId) || null : null;

  if (selectedDoc) {
    const isDone = progress.completedDocIds.includes(selectedDoc.id);
    const noteText = progress.notes[selectedDoc.id] || '';
    const order = extractTopicOrder(selectedDoc.title);

    return (
      <div className="space-y-4">
        <div className="clay-card flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-[#2563EB] hover:bg-blue-100"
            >
              <ArrowLeft className="h-4 w-4" />
              Danh sách chuyên đề
            </button>
            <div>
              <div className="text-xs font-bold text-[#2563EB]">
                {order <= 21 ? `Chuyên đề ${order}/21` : 'Chuyên đề bổ sung'}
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

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-4">
          <div className="xl:col-span-3">
            <DocumentViewer
              doc={selectedDoc}
              byId={byId}
              allItems={catalog.items}
              onSelectDoc={(d) => setSelectedId(d.id)}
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
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-slate-900">
            21 Chuyên Đề Nâng Cao Toán 5 &amp; Tỉ Số Phần Trăm
          </h1>
          <p className="text-sm text-slate-600">
            Giữ nguyên đầy đủ công thức, phân số, sơ đồ đoạn thẳng và hình vẽ từ tài liệu gốc.
          </p>
        </div>
        <div className="clay-card px-4 py-2.5 flex items-center gap-3">
          <span className="text-xs font-bold text-slate-500">Tiến độ:</span>
          <span className="font-heading text-lg font-extrabold text-[#2563EB]">
            {completedCount}/{topics.length} chuyên đề
          </span>
        </div>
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
          const order = extractTopicOrder(topic.title);
          const done = progress.completedDocIds.includes(topic.id);
          return (
            <div
              key={topic.id}
              className={`clay-card clay-card-interactive p-5 flex flex-col justify-between gap-4 ${
                done ? 'border-emerald-200 bg-emerald-50/30' : ''
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-8 items-center rounded-xl bg-blue-100 px-3 text-xs font-extrabold text-[#2563EB]">
                    {order <= 21 ? `Chuyên đề ${order}` : 'Tỉ số phần trăm'}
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
                  {getTopicSummary(order, topic.excerpt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(topic.id)}
                className="clay-btn clay-btn-primary w-full py-2.5 text-sm inline-flex items-center justify-center gap-2"
              >
                <BookOpen className="h-4 w-4" />
                Mở học chuyên đề
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
