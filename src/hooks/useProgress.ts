import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { formatAccountHandle, getSupabaseClient } from '../lib/supabase';
import type { ExamHistoryEntry, SyncStatus, UserProgress } from '../types';

const GUEST_STORAGE_KEY = 'on_tap_lop_5_progress_v1';

function storageKeyForUser(userId?: string | null): string {
  return userId ? `on_tap_lop_5_progress_u_${userId}` : GUEST_STORAGE_KEY;
}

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

function makeDefaultProgress(studentName = 'Bé Lớp 5', avatar = '🦊'): UserProgress {
  return {
    studentName,
    avatar,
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
}

function normalizeProgress(
  parsed: Partial<UserProgress> | null | undefined,
  fallbackName = 'Bé Lớp 5',
  fallbackAvatar = '🦊'
): UserProgress {
  const today = todayKey();
  if (!parsed || typeof parsed !== 'object') {
    return makeDefaultProgress(fallbackName, fallbackAvatar);
  }
  let streak = typeof parsed.streak === 'number' ? parsed.streak : 1;
  const last = parsed.lastActiveDate || today;
  if (last !== today) {
    streak = last === yesterdayKey() ? streak + 1 : 1;
  }
  return {
    studentName:
      typeof parsed.studentName === 'string' && parsed.studentName.trim()
        ? parsed.studentName.trim()
        : fallbackName,
    avatar:
      typeof parsed.avatar === 'string' && parsed.avatar.trim()
        ? parsed.avatar.trim()
        : fallbackAvatar,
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
}

function loadProgressFromKey(key: string, fallbackName = 'Bé Lớp 5', fallbackAvatar = '🦊'): UserProgress {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return makeDefaultProgress(fallbackName, fallbackAvatar);
    return normalizeProgress(JSON.parse(raw) as Partial<UserProgress>, fallbackName, fallbackAvatar);
  } catch {
    return makeDefaultProgress(fallbackName, fallbackAvatar);
  }
}

function hasMeaningfulProgress(p: UserProgress): boolean {
  return (
    p.stars > 0 ||
    p.completedDocIds.length > 0 ||
    Object.values(p.completedTopicProblems).some((arr) => arr.length > 0) ||
    Object.keys(p.completedQuizSets).length > 0 ||
    Object.keys(p.completedExamIds).length > 0 ||
    p.examHistory.length > 0
  );
}

function checkGuestLocalData(): boolean {
  try {
    const raw = localStorage.getItem(GUEST_STORAGE_KEY);
    if (!raw) return false;
    const p = normalizeProgress(JSON.parse(raw) as Partial<UserProgress>);
    return hasMeaningfulProgress(p);
  } catch {
    return false;
  }
}

export function useProgress(user: User | null = null) {
  const userId = user?.id ?? null;
  const metaName =
    (user?.user_metadata?.student_name as string | undefined)?.trim() ||
    (user?.email ? formatAccountHandle(user.email).replace(/^@/, '') : '') ||
    'Bé Lớp 5';
  const metaAvatar = (user?.user_metadata?.avatar as string | undefined)?.trim() || '🦊';

  const [progress, setProgress] = useState<UserProgress>(() =>
    loadProgressFromKey(storageKeyForUser(userId), metaName, metaAvatar)
  );
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(userId ? 'syncing' : 'local');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [hasGuestLocalData, setHasGuestLocalData] = useState<boolean>(() => checkGuestLocalData());

  const activeUserIdRef = useRef<string | null>(userId);
  const skipNextCloudSaveRef = useRef<boolean>(true);
  const cloudReadyRef = useRef<boolean>(false);
  const debounceTimerRef = useRef<number | null>(null);
  const latestProgressRef = useRef<UserProgress>(progress);
  latestProgressRef.current = progress;

  const pushToCloud = useCallback(async (targetUser: User, dataToSave: UserProgress) => {
    const client = getSupabaseClient();
    if (!client) return false;
    setSyncStatus('syncing');
    setSyncError(null);
    const { error } = await client.from('student_progress').upsert(
      {
        user_id: targetUser.id,
        username: formatAccountHandle(targetUser.email).replace(/^@/, '') || null,
        student_name: dataToSave.studentName,
        avatar: dataToSave.avatar || '🦊',
        progress: dataToSave,
      },
      { onConflict: 'user_id' }
    );
    if (activeUserIdRef.current !== targetUser.id) return false;
    if (error) {
      setSyncStatus('error');
      setSyncError(
        error.message.includes('relation') && error.message.includes('student_progress')
          ? 'Chưa chạy lệnh SQL tạo bảng student_progress trong Supabase.'
          : error.message
      );
      return false;
    }
    setSyncStatus('synced');
    setLastSyncedAt(new Date().toISOString());
    return true;
  }, []);

  // Hydrate when switching between guest and logged-in user (or between accounts)
  useEffect(() => {
    activeUserIdRef.current = userId;
    cloudReadyRef.current = false;
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    setHasGuestLocalData(checkGuestLocalData());
    const localKey = storageKeyForUser(userId);
    const localCached = loadProgressFromKey(localKey, metaName, metaAvatar);
    skipNextCloudSaveRef.current = true;
    setProgress(localCached);

    if (!user) {
      setSyncStatus('local');
      setSyncError(null);
      return;
    }

    const client = getSupabaseClient();
    if (!client) {
      setSyncStatus('local');
      return;
    }

    let cancelled = false;
    setSyncStatus('syncing');
    setSyncError(null);

    (async () => {
      try {
        const { data, error } = await client
          .from('student_progress')
          .select('student_name, avatar, progress, updated_at')
          .eq('user_id', user.id)
          .maybeSingle();

        if (cancelled || activeUserIdRef.current !== user.id) return;

        if (error) {
          setSyncStatus('error');
          setSyncError(
            error.message.includes('relation') && error.message.includes('student_progress')
              ? 'Chưa chạy lệnh SQL tạo bảng student_progress trong Supabase.'
              : error.message
          );
          cloudReadyRef.current = false;
          return;
        }

        if (data && data.progress && typeof data.progress === 'object') {
          const remote = normalizeProgress(
            data.progress as Partial<UserProgress>,
            (data.student_name as string | undefined) || metaName,
            (data.avatar as string | undefined) || metaAvatar
          );
          skipNextCloudSaveRef.current = true;
          setProgress(remote);
          try {
            localStorage.setItem(localKey, JSON.stringify(remote));
          } catch {
            // Ignore quota errors
          }
          setLastSyncedAt((data.updated_at as string | undefined) || new Date().toISOString());
          setSyncStatus('synced');
          cloudReadyRef.current = true;
        } else {
          // Brand new account: initialize row on Supabase
          cloudReadyRef.current = true;
          await pushToCloud(user, localCached);
        }
      } catch (err) {
        if (cancelled) return;
        setSyncStatus('error');
        setSyncError(err instanceof Error ? err.message : 'Không tải được tiến độ đám mây.');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userId, metaName, metaAvatar, user, pushToCloud]);

  // Persist to per-user localStorage & debounced cloud upsert
  useEffect(() => {
    const key = storageKeyForUser(userId);
    try {
      localStorage.setItem(key, JSON.stringify(progress));
    } catch {
      // Ignore storage quota errors
    }

    if (!userId) {
      setHasGuestLocalData(hasMeaningfulProgress(progress));
      return;
    }

    if (skipNextCloudSaveRef.current) {
      skipNextCloudSaveRef.current = false;
      return;
    }

    if (!user || !cloudReadyRef.current) return;

    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }
    setSyncStatus('syncing');
    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      void pushToCloud(user, latestProgressRef.current);
    }, 800);

    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [progress, userId, user, pushToCloud]);

  const syncNow = useCallback(async () => {
    if (!user) return false;
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    cloudReadyRef.current = true;
    return pushToCloud(user, latestProgressRef.current);
  }, [user, pushToCloud]);

  const importGuestProgressToAccount = useCallback(async () => {
    if (!user) return false;
    const guest = loadProgressFromKey(GUEST_STORAGE_KEY, metaName, metaAvatar);
    const merged: UserProgress = {
      ...guest,
      studentName: latestProgressRef.current.studentName || guest.studentName,
      avatar: latestProgressRef.current.avatar || guest.avatar || '🦊',
      lastActiveDate: todayKey(),
    };
    setProgress(merged);
    cloudReadyRef.current = true;
    return pushToCloud(user, merged);
  }, [user, metaName, metaAvatar, pushToCloud]);

  const setStudentName = useCallback((name: string) => {
    setProgress((prev) => ({
      ...prev,
      studentName: name.trim() || 'Bé Lớp 5',
      lastActiveDate: todayKey(),
    }));
  }, []);

  const setAvatar = useCallback((avatar: string) => {
    setProgress((prev) => ({
      ...prev,
      avatar: avatar || '🦊',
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
    setProgress((prev) => makeDefaultProgress(prev.studentName, prev.avatar || '🦊'));
  }, []);

  return {
    progress,
    syncStatus,
    syncError,
    lastSyncedAt,
    hasGuestLocalData,
    syncNow,
    importGuestProgressToAccount,
    setStudentName,
    setAvatar,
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
