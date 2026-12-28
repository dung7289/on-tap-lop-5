import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookMarked,
  BookOpen,
  FileText,
  Search,
} from 'lucide-react';
import { DocumentViewer } from '../components/DocumentViewer';
import { foldVietnamese } from '../hooks/useAppData';
import type { CatalogData, CatalogItem, SearchIndexEntry, UserProgress } from '../types';

interface LibraryPageProps {
  catalog: CatalogData;
  byId: Map<string, CatalogItem>;
  searchMap: Map<string, SearchIndexEntry>;
  progress: UserProgress;
  onSavePageBookmark: (docId: string, page: number) => void;
}

export function LibraryPage({
  catalog,
  byId,
  searchMap,
  progress,
  onSavePageBookmark,
}: LibraryPageProps) {
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState<string>('all');
  const [formatFilter, setFormatFilter] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const tlvBook = useMemo(
    () => catalog.items.find((it) => it.groupId === 'tap_lam_van') || null,
    [catalog.items]
  );

  const filteredItems = useMemo(() => {
    const q = foldVietnamese(search);
    return catalog.items.filter((it) => {
      if (groupFilter !== 'all' && it.groupId !== groupFilter) return false;
      if (formatFilter !== 'all' && it.format.toLowerCase() !== formatFilter) return false;
      if (!q) return true;
      const idx = searchMap.get(it.id);
      if (idx) {
        return idx.titleFolded.includes(q) || idx.textFolded.includes(q);
      }
      return (
        foldVietnamese(it.title).includes(q) ||
        foldVietnamese(it.relativePath).includes(q) ||
        foldVietnamese(it.excerpt || '').includes(q)
      );
    });
  }, [catalog.items, groupFilter, formatFilter, search, searchMap]);

  const selectedDoc = selectedId ? byId.get(selectedId) || null : null;

  if (selectedDoc) {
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
              Quay lại Thư viện
            </button>
            <div>
              <div className="text-xs font-bold text-[#2563EB]">{selectedDoc.groupName}</div>
              <h1 className="font-heading text-lg sm:text-xl font-extrabold text-slate-900">
                {selectedDoc.title}
              </h1>
            </div>
          </div>
          <div className="text-xs font-medium text-slate-500">{selectedDoc.relativePath}</div>
        </div>

        <DocumentViewer
          doc={selectedDoc}
          byId={byId}
          allItems={catalog.items}
          onSelectDoc={(d) => setSelectedId(d.id)}
          savedPage={progress.pageBookmarks[selectedDoc.id]}
          onSavePage={onSavePageBookmark}
          heightClass="h-[76vh] min-h-[540px]"
        />
      </div>
    );
  }

  const tlvBookmark = tlvBook ? progress.pageBookmarks[tlvBook.id] : undefined;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-slate-900">
          Góc Tập Làm Văn &amp; Thư Viện Toàn Bộ {catalog.items.length} Tài Liệu
        </h1>
        <p className="text-sm text-slate-600">
          Đọc sách Tập Làm Văn Kỳ 1 (71 trang, tự lưu trang đang đọc) và tìm kiếm toàn văn trong toàn bộ
          kho tài liệu.
        </p>
      </div>

      {/* Featured Tap Lam Van Book Card */}
      {tlvBook && (
        <div className="clay-card bg-gradient-to-r from-amber-50 via-white to-pink-50 border-amber-200 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-amber-500 text-white shadow-[0_4px_0_0_#d97706]">
              <BookMarked className="h-7 w-7" />
            </div>
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-amber-100 px-3 py-0.5 text-xs font-bold text-amber-800">
                Sách tham khảo • {tlvBook.pageCount || 71} trang
                {tlvBookmark ? ` • Đang đọc trang ${tlvBookmark}` : ''}
              </div>
              <h2 className="mt-1.5 font-heading text-xl font-extrabold text-slate-900">
                {tlvBook.title}
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-600">
                Đã tối ưu thành từng trang ảnh WebP sắc nét để bé lật trang đọc mượt mà ngay trên trình
                duyệt mà không phải tải file gốc 280 MB.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSelectedId(tlvBook.id)}
            className="clay-btn clay-btn-secondary shrink-0 inline-flex items-center gap-2 px-5 py-3 text-sm"
          >
            <BookOpen className="h-4 w-4" />
            {tlvBookmark ? `Đọc tiếp trang ${tlvBookmark}` : 'Mở đọc sách ngay'}
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="clay-card p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm kiếm toàn văn (có dấu hoặc không dấu, vd: ti so phan tram, cau ghep, vocabulary...)"
              className="w-full rounded-2xl border-2 border-[#DCE7FE] bg-[#F8FAFF] py-2.5 pl-10 pr-4 text-sm focus:border-[#2563EB] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            aria-label="Lọc theo nhóm"
            className="rounded-2xl border-2 border-[#DCE7FE] bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700"
          >
            <option value="all">Tất cả nhóm ({catalog.items.length})</option>
            {catalog.groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} ({g.count})
              </option>
            ))}
          </select>

          <select
            value={formatFilter}
            onChange={(e) => setFormatFilter(e.target.value)}
            aria-label="Lọc theo định dạng"
            className="rounded-2xl border-2 border-[#DCE7FE] bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700"
          >
            <option value="all">Mọi định dạng</option>
            <option value="pdf">PDF ({catalog.countsByExtension.pdf || 0})</option>
            <option value="doc">DOC ({catalog.countsByExtension.doc || 0})</option>
            <option value="docx">DOCX ({catalog.countsByExtension.docx || 0})</option>
            <option value="rar">RAR ({catalog.countsByExtension.rar || 0})</option>
          </select>
        </div>
        <div className="text-xs font-semibold text-slate-500">
          Hiển thị {filteredItems.length} / {catalog.items.length} tài liệu trong kho
        </div>
      </div>

      {/* Document List */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {filteredItems.map((it) => (
          <button
            key={it.id}
            type="button"
            onClick={() => setSelectedId(it.id)}
            className="clay-card clay-card-interactive p-4 text-left flex items-start justify-between gap-3"
          >
            <div className="flex items-start gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-[#2563EB]">
                <FileText className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="font-bold text-slate-900 truncate">{it.title}</div>
                <div className="mt-0.5 text-xs text-slate-500 truncate">
                  {it.groupName} • {it.subject}
                  {it.schoolYear ? ` • ${it.schoolYear}` : ''}
                </div>
                {it.excerpt && (
                  <p className="mt-1.5 text-xs text-slate-600 line-clamp-2">{it.excerpt}</p>
                )}
              </div>
            </div>
            <span className="shrink-0 rounded-xl bg-blue-50 px-2.5 py-1 text-[11px] font-bold uppercase text-[#2563EB] border border-blue-100">
              {it.format}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
