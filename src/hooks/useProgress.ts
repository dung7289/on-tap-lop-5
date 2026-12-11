import { useCallback, useEffect, useState } from 'react';
import type { ExamHistoryEntry, UserProgress } from '../types';

const STORAGE_KEY = 'on_tap_lop_5_progress_v1';

function todayKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function yesterdayKey(): string {
  const d = new Date(Date.now() - 86_400_000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const DEFAULT_PROGRESS: UserProgress = {
  studentName: 'Bé Lớp 5',
  stars: 0,
  streak: 1,
  lastActiveDate: todayKey(),
  completedDocIds: [],
  wrongQuestionIds: [],
  examHistory: [],
  notes: {},
  pageBookmarks: {},
};

function loadProgress(): UserProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<UserProgress>;
    const today = todayKey();
    let streak = typeof parsed.streak === 'number' ? parsed.streak : 1;
    const last = parsed.lastActiveDate || today;
    if (last !== today) {
      streak = last === yesterdayKey() ? streak + 1 : 1;
    }
    return {
      studentName: parsed.studentName || DEFAULT_PROGRESS.studentName,
      stars: typeof parsed.stars === 'number' ? parsed.stars : 0,
      streak,
      lastActiveDate: today,
      completedDocIds: Array.isArray(parsed.completedDocIds) ? parsed.completedDocIds : [],
      wrongQuestionIds: Array.isArray(parsed.wrongQuestionIds) ? parsed.wrongQuestionIds : [],
      examHistory: Array.isArray(parsed.examHistory) ? parsed.examHistory : [],
      notes: parsed.notes && typeof parsed.notes === 'object' ? parsed.notes : {},
      pageBookmarks:
        parsed.pageBookmarks && typeof parsed.pageBookmarks === 'object' ? parsed.pageBookmarks : {},
    };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

export function useProgress() {
  const [progress, setProgress] = useState<UserProgress>(loadProgress);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Ignore storage quota errors
    }
  }, [progress]);

  const setStudentName = useCallback((name: string) => {
    setProgress((prev) => ({
      ...prev,
      studentName: name.trim() || 'Bé Lớp 5',
      lastActiveDate: todayKey(),
    }));
  }, []);

  const toggleDocCompleted = useCallback((docId: string, bonusStars = 10) => {
    setProgress((prev) => {
      const exists = prev.completedDocIds.includes(docId);
      return {
        ...prev,
        lastActiveDate: todayKey(),
        completedDocIds: exists
          ? prev.completedDocIds.filter((id) => id !== docId)
          : [...prev.completedDocIds, docId],
        stars: exists ? Math.max(0, prev.stars - bonusStars) : prev.stars + bonusStars,
      };
    });
  }, []);

  const recordQuizResult = useCallback(
    (
      entry: Omit<ExamHistoryEntry, 'id' | 'timestamp'>,
      wrongIdsToAdd: string[],
      resolvedWrongIds: string[],
      earnedStars: number
    ) => {
      setProgress((prev) => {
        const wrongSet = new Set(prev.wrongQuestionIds);
        for (const id of resolvedWrongIds) wrongSet.delete(id);
        for (const id of wrongIdsToAdd) wrongSet.add(id);
        const newEntry: ExamHistoryEntry = {
          ...entry,
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: new Date().toISOString(),
        };
        return {
          ...prev,
          lastActiveDate: todayKey(),
          stars: prev.stars + earnedStars,
          wrongQuestionIds: Array.from(wrongSet),
          examHistory: [newEntry, ...prev.examHistory].slice(0, 60),
        };
      });
    },
    []
  );

  const recordSelfGradedExam = useCallback(
    (entry: Omit<ExamHistoryEntry, 'id' | 'timestamp'>, earnedStars = 15) => {
      setProgress((prev) => ({
        ...prev,
        lastActiveDate: todayKey(),
        stars: prev.stars + earnedStars,
        examHistory: [
          {
            ...entry,
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            timestamp: new Date().toISOString(),
          },
          ...prev.examHistory,
        ].slice(0, 60),
      }));
    },
    []
  );

  const saveNote = useCallback((docId: string, text: string) => {
    setProgress((prev) => ({
      ...prev,
      notes: {
        ...prev.notes,
        [docId]: text,
      },
    }));
  }, []);

  const savePageBookmark = useCallback((docId: string, page: number) => {
    setProgress((prev) => ({
      ...prev,
      pageBookmarks: {
        ...prev.pageBookmarks,
        [docId]: page,
      },
    }));
  }, []);

  const resetProgress = useCallback(() => {
    const fresh: UserProgress = {
      ...DEFAULT_PROGRESS,
      lastActiveDate: todayKey(),
    };
    setProgress(fresh);
  }, []);

  return {
    progress,
    setStudentName,
    toggleDocCompleted,
    recordQuizResult,
    recordSelfGradedExam,
    saveNote,
    savePageBookmark,
    resetProgress,
  };
}
