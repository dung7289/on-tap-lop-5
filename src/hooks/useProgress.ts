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
  completedTopicProblems: {},
  wrongQuestionIds: [],
  completedQuizSets: {},
  completedExamIds: {},
  skillStats: {},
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
      completedTopicProblems:
        parsed.completedTopicProblems && typeof parsed.completedTopicProblems === 'object'
          ? parsed.completedTopicProblems
          : {},
      wrongQuestionIds: Array.isArray(parsed.wrongQuestionIds) ? parsed.wrongQuestionIds : [],
      completedQuizSets:
        parsed.completedQuizSets && typeof parsed.completedQuizSets === 'object'
          ? parsed.completedQuizSets
          : {},
      completedExamIds:
        parsed.completedExamIds && typeof parsed.completedExamIds === 'object'
          ? parsed.completedExamIds
          : {},
      skillStats:
        parsed.skillStats && typeof parsed.skillStats === 'object' ? parsed.skillStats : {},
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

  const toggleTopicProblemDone = useCallback((topicId: string, problemNumber: number, bonusStars = 2) => {
    setProgress((prev) => {
      const list = prev.completedTopicProblems[topicId] || [];
      const exists = list.includes(problemNumber);
      const nextList = exists
        ? list.filter((n) => n !== problemNumber)
        : [...list, problemNumber].sort((a, b) => a - b);
      return {
        ...prev,
        lastActiveDate: todayKey(),
        completedTopicProblems: {
          ...prev.completedTopicProblems,
          [topicId]: nextList,
        },
        stars: exists ? Math.max(0, prev.stars - bonusStars) : prev.stars + bonusStars,
      };
    });
  }, []);

  const markTopicProblemDone = useCallback((topicId: string, problemNumber: number, bonusStars = 3) => {
    setProgress((prev) => {
      const list = prev.completedTopicProblems[topicId] || [];
      if (list.includes(problemNumber)) return prev;
      const nextList = [...list, problemNumber].sort((a, b) => a - b);
      return {
        ...prev,
        lastActiveDate: todayKey(),
        completedTopicProblems: {
          ...prev.completedTopicProblems,
          [topicId]: nextList,
        },
        stars: prev.stars + bonusStars,
      };
    });
  }, []);

  const recordQuizResult = useCallback(
    (
      entry: Omit<ExamHistoryEntry, 'id' | 'timestamp'>,
      wrongIdsToAdd: string[],
      resolvedWrongIds: string[],
      earnedStars: number,
      setId?: string,
      skillDeltas?: Record<string, { correct: number; total: number }>
    ) => {
      setProgress((prev) => {
        const nowIso = new Date().toISOString();
        const wrongSet = new Set(prev.wrongQuestionIds);
        for (const id of resolvedWrongIds) wrongSet.delete(id);
        for (const id of wrongIdsToAdd) wrongSet.add(id);

        const nextCompletedQuizSets = { ...prev.completedQuizSets };
        if (setId) {
          const existing = nextCompletedQuizSets[setId];
          nextCompletedQuizSets[setId] = {
            attempts: (existing?.attempts || 0) + 1,
            bestScore: Math.max(existing?.bestScore || 0, entry.score),
            lastScore: entry.score,
            lastCorrect: entry.correctCount || 0,
            totalQuestions: entry.totalQuestions || 0,
            lastCompletedAt: nowIso,
          };
        }

        const nextSkillStats = { ...prev.skillStats };
        if (skillDeltas) {
          for (const [skillId, delta] of Object.entries(skillDeltas)) {
            const cur = nextSkillStats[skillId] || { correct: 0, total: 0, lastUpdatedAt: nowIso };
            nextSkillStats[skillId] = {
              correct: cur.correct + delta.correct,
              total: cur.total + delta.total,
              lastUpdatedAt: nowIso,
            };
          }
        }

        const newEntry: ExamHistoryEntry = {
          ...entry,
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: nowIso,
        };
        return {
          ...prev,
          lastActiveDate: todayKey(),
          stars: prev.stars + earnedStars,
          wrongQuestionIds: Array.from(wrongSet),
          completedQuizSets: nextCompletedQuizSets,
          skillStats: nextSkillStats,
          examHistory: [newEntry, ...prev.examHistory].slice(0, 60),
        };
      });
    },
    []
  );

  const recordSelfGradedExam = useCallback(
    (entry: Omit<ExamHistoryEntry, 'id' | 'timestamp'>, earnedStars = 15, examDocId?: string) => {
      setProgress((prev) => {
        const nowIso = new Date().toISOString();
        const nextCompletedExams = { ...prev.completedExamIds };
        if (examDocId) {
          const existing = nextCompletedExams[examDocId];
          nextCompletedExams[examDocId] = {
            attempts: (existing?.attempts || 0) + 1,
            bestScore: Math.max(existing?.bestScore || 0, entry.score),
            lastCompletedAt: nowIso,
          };
        }
        return {
          ...prev,
          lastActiveDate: todayKey(),
          stars: prev.stars + earnedStars,
          completedExamIds: nextCompletedExams,
          examHistory: [
            {
              ...entry,
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              timestamp: nowIso,
            },
            ...prev.examHistory,
          ].slice(0, 60),
        };
      });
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
    toggleTopicProblemDone,
    markTopicProblemDone,
    recordQuizResult,
    recordSelfGradedExam,
    saveNote,
    savePageBookmark,
    resetProgress,
  };
}
