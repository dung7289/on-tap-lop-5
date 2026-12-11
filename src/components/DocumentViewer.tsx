import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Download,
  ExternalLink,
  FileWarning,
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { CatalogItem } from '../types';
import { isStaticPagesHost, resolveAssetUrl } from '../utils/url';

interface DocumentViewerProps {
  doc: CatalogItem;
  byId: Map<string, CatalogItem>;
  allItems: CatalogItem[];
  onSelectDoc?: (doc: CatalogItem) => void;
  savedPage?: number;
  onSavePage?: (docId: string, page: number) => void;
  splitAnswerDoc?: CatalogItem | null;
  heightClass?: string;
}

function SinglePane({
  doc,
  byId,
  allItems,
  onSelectDoc,
  savedPage,
  onSavePage,
  heightClass = 'h-[70vh] min-h-[480px]',
}: {
  doc: CatalogItem;
  byId: Map<string, CatalogItem>;
  allItems: CatalogItem[];
  onSelectDoc?: (doc: CatalogItem) => void;
  savedPage?: number;
  onSavePage?: (docId: string, page: number) => void;
  heightClass?: string;
}) {
  const totalPages = doc.pageImages?.length || 0;
  const [pageIdx, setPageIdx] = useState<number>(() => {
    if (savedPage && savedPage >= 1 && savedPage <= totalPages) return savedPage - 1;
    return 0;
  });
  const [zoom, setZoom] = useState<number>(100);
  const [pageInput, setPageInput] = useState<string>(String(pageIdx + 1));

  useEffect(() => {
    const start = savedPage && savedPage >= 1 && savedPage <= totalPages ? savedPage - 1 : 0;
    setPageIdx(start);
    setPageInput(String(start + 1));
  }, [doc.id, savedPage, totalPages]);

  const goToPage = (nextZeroBased: number) => {
    if (totalPages === 0) return;
    const clamped = Math.max(0, Math.min(totalPages - 1, nextZeroBased));
    setPageIdx(clamped);
    setPageInput(String(clamped + 1));
    onSavePage?.(doc.id, clamped + 1);
  };

  if (doc.renderMode === 'empty_fallback') {
    const fallbackDoc = doc.fallbackTargetId ? byId.get(doc.fallbackTargetId) : undefined;
    return (
      <div className={`clay-card flex flex-col items-center justify-center p-8 text-center ${heightClass}`}>
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-100 text-amber-600">
          <FileWarning className="h-8 w-8" />
        </div>
        <h3 className="text-xl font-bold text-slate-900">Tệp gốc bị rỗng (0 byte)</h3>
        <p className="mt-2 max-w-md text-slate-600">
          Tệp <span className="font-semibold text-slate-800">{doc.fileName}</span> trong thư mục gốc có kích
          thước 0 byte nên không chứa nội dung.
        </p>
        {fallbackDoc && (
          <div className="mt-5 rounded-2xl border-2 border-blue-200 bg-blue-50 p-4">
            <p className="text-sm font-medium text-blue-900">
              Đã tìm thấy bản đầy đủ thay thế: <strong>{fallbackDoc.title}</strong>
            </p>
            {onSelectDoc && (
              <button
                type="button"
                onClick={() => onSelectDoc(fallbackDoc)}
                className="clay-btn clay-btn-primary mt-3 inline-flex items-center gap-2 px-5 py-2.5 text-sm"
              >
                Mở bản đầy đủ ngay
                <ChevronRight className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  const staticMode = isStaticPagesHost();
  const hasOriginalFile =
    !staticMode || (doc.format.toLowerCase() === 'pdf' && doc.sizeBytes <= 50 * 1024 * 1024);
  const resolvedFileUrl = resolveAssetUrl(doc.fileUrl);

  if (doc.renderMode === 'archive_mirror') {
    const related = allItems.filter(
      (it) => it.groupId === 'le_quy_don_clc' && it.schoolYear === '2023-2024' && it.id !== doc.id
    );
    return (
      <div className={`clay-card overflow-y-auto p-6 ${heightClass}`}>
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-blue-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-600">
              <Archive className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">{doc.title}</h3>
              <p className="text-sm text-slate-600">
                Tệp nén đã được giải nén sẵn thành các đề thi bên dưới để bé xem trực tiếp.
              </p>
            </div>
          </div>
          {hasOriginalFile && (
            <a
              href={resolvedFileUrl}
              download={doc.fileName}
              className="clay-btn inline-flex items-center gap-2 border-2 border-blue-200 bg-white px-4 py-2 text-sm text-blue-700 hover:bg-blue-50"
            >
              <Download className="h-4 w-4" />
              Tải file .rar gốc
            </a>
          )}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {related.map((rel) => (
            <button
              key={rel.id}
              type="button"
              onClick={() => onSelectDoc?.(rel)}
              className="flex items-center justify-between rounded-2xl border-2 border-blue-100 bg-blue-50/50 p-3.5 text-left transition hover:border-blue-300 hover:bg-blue-50"
            >
              <div>
                <div className="font-semibold text-slate-900">{rel.title}</div>
                <div className="text-xs text-slate-500">
                  {rel.subject} • {rel.format.toUpperCase()}
                </div>
              </div>
              <ChevronRight className="h-5 w-5 text-blue-600" />
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (doc.renderMode === 'pdf_pages' && totalPages > 0) {
    const imgSrc = resolveAssetUrl(doc.pageImages[pageIdx]);
    return (
      <div className={`clay-card flex flex-col overflow-hidden ${heightClass}`}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-100 bg-blue-50/70 px-3 py-2.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={pageIdx === 0}
              onClick={() => goToPage(pageIdx - 1)}
              aria-label="Trang trước"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-blue-200 bg-white text-slate-700 hover:bg-blue-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = Number.parseInt(pageInput, 10);
                if (Number.isFinite(parsed)) goToPage(parsed - 1);
              }}
              className="flex items-center gap-1.5 text-sm font-medium text-slate-700"
            >
              <span>Trang</span>
              <input
                type="number"
                min={1}
                max={totalPages}
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                onBlur={() => {
                  const parsed = Number.parseInt(pageInput, 10);
                  if (Number.isFinite(parsed)) goToPage(parsed - 1);
                }}
                aria-label="Số trang"
                className="w-14 rounded-lg border border-blue-200 bg-white px-2 py-1 text-center font-semibold text-slate-900"
              />
              <span className="text-slate-500">/ {totalPages}</span>
            </form>
            <button
              type="button"
              disabled={pageIdx >= totalPages - 1}
              onClick={() => goToPage(pageIdx + 1)}
              aria-label="Trang sau"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-blue-200 bg-white text-slate-700 hover:bg-blue-50 disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(60, z - 15))}
              aria-label="Thu nhỏ"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-blue-200 bg-white text-slate-700 hover:bg-blue-50"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <span className="min-w-12 text-center text-xs font-semibold text-slate-600">{zoom}%</span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(180, z + 15))}
              aria-label="Phóng to"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-blue-200 bg-white text-slate-700 hover:bg-blue-50"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            {hasOriginalFile && (
              <a
                href={resolvedFileUrl}
                target="_blank"
                rel="noreferrer"
                className="ml-1 inline-flex h-9 items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3 text-xs font-semibold text-blue-700 hover:bg-blue-50"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Mở PDF gốc
              </a>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-slate-100 p-4 text-center">
          <img
            src={imgSrc}
            alt={`${doc.title} - Trang ${pageIdx + 1}`}
            style={{ width: `${zoom}%` }}
            className="mx-auto max-w-none rounded-xl border border-slate-200 bg-white shadow-md transition-all duration-150"
          />
        </div>
      </div>
    );
  }

  const frameUrl = resolveAssetUrl(
    doc.renderMode === 'html' && doc.renderedHtmlUrl ? doc.renderedHtmlUrl : doc.fileUrl
  );

  if (!frameUrl) {
    return (
      <div className={`clay-card flex flex-col items-center justify-center p-8 text-center ${heightClass}`}>
        <AlertTriangle className="mb-3 h-10 w-10 text-amber-500" />
        <p className="font-semibold text-slate-800">Không có đường dẫn hiển thị cho tài liệu này.</p>
      </div>
    );
  }

  return (
    <div className={`clay-card flex flex-col overflow-hidden ${heightClass}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-100 bg-blue-50/70 px-4 py-2">
        <div className="truncate text-sm font-semibold text-slate-800">
          {doc.title}{' '}
          <span className="ml-1 rounded-full bg-white px-2 py-0.5 text-xs font-medium text-blue-700 border border-blue-100">
            {doc.format.toUpperCase()}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <a
            href={frameUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Mở tab mới
          </a>
          {hasOriginalFile && (
            <a
              href={resolvedFileUrl}
              download={doc.fileName}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Tải gốc
            </a>
          )}
        </div>
      </div>
      <iframe
        key={frameUrl}
        src={frameUrl}
        title={doc.title}
        className="h-full w-full flex-1 border-0 bg-white"
      />
    </div>
  );
}

export function DocumentViewer({
  doc,
  byId,
  allItems,
  onSelectDoc,
  savedPage,
  onSavePage,
  splitAnswerDoc,
  heightClass = 'h-[72vh] min-h-[500px]',
}: DocumentViewerProps) {
  const [showSplit, setShowSplit] = useState<boolean>(Boolean(splitAnswerDoc));
  const [expanded, setExpanded] = useState<boolean>(false);

  useEffect(() => {
    setShowSplit(Boolean(splitAnswerDoc));
  }, [splitAnswerDoc?.id, doc.id]);

  const pairedDocs = useMemo(
    () => (doc.pairedDocIds || []).map((id) => byId.get(id)).filter((x): x is CatalogItem => Boolean(x)),
    [doc.pairedDocIds, byId]
  );

  const activeAnswer = splitAnswerDoc ?? (showSplit ? pairedDocs[0] : null);

  return (
    <div className={expanded ? 'fixed inset-3 z-50 flex flex-col rounded-3xl bg-blue-50 p-3 shadow-2xl border-2 border-blue-200' : 'space-y-3'}>
      {(pairedDocs.length > 0 || expanded) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {pairedDocs.length > 0 && (
              <button
                type="button"
                onClick={() => setShowSplit((s) => !s)}
                className={`clay-btn inline-flex items-center gap-2 px-4 py-2 text-sm ${
                  showSplit
                    ? 'bg-emerald-600 text-white shadow-[0_4px_0_0_#15803d]'
                    : 'border-2 border-blue-200 bg-white text-blue-700 hover:bg-blue-50'
                }`}
              >
                <Columns2 className="h-4 w-4" />
                {showSplit ? 'Đang xem song song Đề & Đáp án' : 'Xem song song Đáp án / HDC'}
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-blue-50"
          >
            {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            {expanded ? 'Thu gọn' : 'Mở rộng toàn màn hình'}
          </button>
        </div>
      )}

      <div
        className={`grid gap-4 ${
          showSplit && activeAnswer ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'
        } ${expanded ? 'flex-1 min-h-0' : ''}`}
      >
        <SinglePane
          doc={doc}
          byId={byId}
          allItems={allItems}
          onSelectDoc={onSelectDoc}
          savedPage={savedPage}
          onSavePage={onSavePage}
          heightClass={expanded ? 'h-full min-h-0' : heightClass}
        />
        {showSplit && activeAnswer && (
          <SinglePane
            doc={activeAnswer}
            byId={byId}
            allItems={allItems}
            onSelectDoc={onSelectDoc}
            heightClass={expanded ? 'h-full min-h-0' : heightClass}
          />
        )}
      </div>
    </div>
  );
}
