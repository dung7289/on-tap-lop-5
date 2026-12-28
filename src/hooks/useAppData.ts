import { useEffect, useMemo, useState } from 'react';
import type {
  CatalogData,
  CatalogItem,
  QuizzesData,
  SearchIndexEntry,
  TopicContentEntry,
  TopicsContentData,
} from '../types';
import { resolveAssetUrl } from '../utils/url';

export function foldVietnamese(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

interface AppDataState {
  catalog: CatalogData | null;
  searchIndex: SearchIndexEntry[];
  quizzes: QuizzesData | null;
  topicsContent: TopicsContentData | null;
  loading: boolean;
  error: string | null;
}

export function useAppData() {
  const [state, setState] = useState<AppDataState>({
    catalog: null,
    searchIndex: [],
    quizzes: null,
    topicsContent: null,
    loading: true,
    error: null,
  });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [catRes, idxRes, quizRes, topicsRes] = await Promise.all([
          fetch(resolveAssetUrl('/data/catalog.json')),
          fetch(resolveAssetUrl('/data/search-index.json')),
          fetch(resolveAssetUrl('/data/quizzes.json')),
          fetch(resolveAssetUrl('/data/topics_content.json')),
        ]);
        if (!catRes.ok) throw new Error(`Không tải được catalog.json (${catRes.status})`);
        if (!idxRes.ok) throw new Error(`Không tải được search-index.json (${idxRes.status})`);
        if (!quizRes.ok) throw new Error(`Không tải được quizzes.json (${quizRes.status})`);
        if (!topicsRes.ok) throw new Error(`Không tải được topics_content.json (${topicsRes.status})`);
        const [catalog, searchIndex, quizzes, topicsContent] = await Promise.all([
          catRes.json() as Promise<CatalogData>,
          idxRes.json() as Promise<SearchIndexEntry[]>,
          quizRes.json() as Promise<QuizzesData>,
          topicsRes.json() as Promise<TopicsContentData>,
        ]);
        if (!cancelled) {
          setState({ catalog, searchIndex, quizzes, topicsContent, loading: false, error: null });
        }
      } catch (err) {
        if (!cancelled) {
          setState({
            catalog: null,
            searchIndex: [],
            quizzes: null,
            topicsContent: null,
            loading: false,
            error: err instanceof Error ? err.message : 'Lỗi tải dữ liệu ứng dụng',
          });
        }
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const byId = useMemo(() => {
    const map = new Map<string, CatalogItem>();
    if (state.catalog) {
      for (const item of state.catalog.items) {
        map.set(item.id, item);
      }
    }
    return map;
  }, [state.catalog]);

  const searchMap = useMemo(() => {
    const map = new Map<string, SearchIndexEntry>();
    for (const entry of state.searchIndex) {
      map.set(entry.id, entry);
    }
    return map;
  }, [state.searchIndex]);

  const topicsContentMap = useMemo(() => {
    const map = new Map<string, TopicContentEntry>();
    if (state.topicsContent) {
      for (const [k, v] of Object.entries(state.topicsContent.topics)) {
        map.set(k, v);
      }
    }
    return map;
  }, [state.topicsContent]);

  return { ...state, byId, searchMap, topicsContentMap };
}
