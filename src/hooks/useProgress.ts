import { useCallback, useEffect, useRef, useState } from 'react';
import type { ExamHistoryEntry, UserProfileMeta, UserProgress } from '../types';

const LEGACY_STORAGE_KEY = 'on_tap_lop_5_progress_v1';
const USERS_STORAGE_KEY = 'on_tap_lop_5_users_v1';
const PROFILE_PREFIX = 'on_tap_lop_5_progress_profile_';

export const AVATAR_OPTIONS = ['🦊', '🐼', '🦁', '🐰', '🐸', '🦄', '🚀', '⭐'] as const;

interface StoredUsersState {
  activeUserId: string;
  users: UserProfileMeta[];
}

interface ExportPayloadSingle {
  version: 1;
  kind: 'single_profile';
  exportedAt: string;
  profile: UserProfileMeta;
  progress: UserProgress;
}

interface ExportPayloadAll {
  version: 1;
  kind: 'all_profiles';
  exportedAt: string;
  entries: { profile: UserProfileMeta; progress: UserProgress }[];
}

type ExportPayload = ExportPayloadSingle | ExportPayloadAll;

function profileKey(userId: string): string {
  return `${PROFILE_PREFIX}${userId}`;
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

function loadProgressRaw(key: string, fallbackName = 'Bé Lớp 5', fallbackAvatar = '🦊'): UserProgress {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return makeDefaultProgress(fallbackName, fallbackAvatar);
    return normalizeProgress(JSON.parse(raw) as Partial<UserProgress>, fallbackName, fallbackAvatar);
  } catch {
    return makeDefaultProgress(fallbackName, fallbackAvatar);
  }
}

function makeUserId(): string {
  return `u-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function slugifyFileName(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'hoc-sinh'
  );
}

function loadInitialUsersState(): { usersState: StoredUsersState; initialProgress: UserProgress } {
  const nowIso = new Date().toISOString();
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredUsersState>;
      if (Array.isArray(parsed.users) && parsed.users.length > 0) {
        const activeId =
          parsed.activeUserId && parsed.users.some((u) => u.id === parsed.activeUserId)
            ? parsed.activeUserId
            : parsed.users[0].id;
        const activeMeta = parsed.users.find((u) => u.id === activeId) || parsed.users[0];
        const prog = loadProgressRaw(profileKey(activeMeta.id), activeMeta.name, activeMeta.avatar);
        return {
          usersState: { activeUserId: activeMeta.id, users: parsed.users },
          initialProgress: prog,
        };
      }
    }
  } catch {
    // Fallback to legacy migration below
  }

  // First-time migration from legacy single-user localStorage key (never loses existing progress!)
  const migrated = loadProgressRaw(LEGACY_STORAGE_KEY, 'Bé Lớp 5', '🦊');
  const defaultMeta: UserProfileMeta = {
    id: 'default',
    name: migrated.studentName || 'Bé Lớp 5',
    avatar: migrated.avatar || '🦊',
    stars: migrated.stars,
    streak: migrated.streak,
    createdAt: nowIso,
    lastActiveAt: nowIso,
  };
  try {
    localStorage.setItem(profileKey('default'), JSON.stringify(migrated));
    localStorage.setItem(
      USERS_STORAGE_KEY,
      JSON.stringify({ activeUserId: 'default', users: [defaultMeta] })
    );
  } catch {
    // Ignore storage quota errors
  }
  return {
    usersState: { activeUserId: 'default', users: [defaultMeta] },
    initialProgress: migrated,
  };
}

function triggerJsonDownload(filename: string, payload: ExportPayload): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function useProgress() {
  const initRef = useRef<{ usersState: StoredUsersState; initialProgress: UserProgress } | null>(null);
  if (!initRef.current) {
    initRef.current = loadInitialUsersState();
  }

  const [usersState, setUsersState] = useState<StoredUsersState>(initRef.current.usersState);
  const [progress, setProgress] = useState<UserProgress>(initRef.current.initialProgress);

  const activeUser =
    usersState.users.find((u) => u.id === usersState.activeUserId) || usersState.users[0];
  const activeUserIdRef = useRef<string>(activeUser.id);
  activeUserIdRef.current = activeUser.id;

  // Save users list whenever it changes
  useEffect(() => {
    try {
      localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(usersState));
    } catch {
      // Ignore quota errors
    }
  }, [usersState]);

  // Persist current user's progress & keep metadata (name, avatar, stars, streak) in sync
  useEffect(() => {
    const uid = activeUserIdRef.current;
    try {
      localStorage.setItem(profileKey(uid), JSON.stringify(progress));
      // Also mirror default user into legacy key? No — keep profiles strictly isolated!
    } catch {
      // Ignore quota errors
    }

    setUsersState((prev) => {
      const idx = prev.users.findIndex((u) => u.id === uid);
      if (idx === -1) return prev;
      const cur = prev.users[idx];
      const nextName = progress.studentName || cur.name;
      const nextAvatar = progress.avatar || cur.avatar || '🦊';
      if (
        cur.name === nextName &&
        cur.avatar === nextAvatar &&
        cur.stars === progress.stars &&
        cur.streak === progress.streak
      ) {
        return prev;
      }
      const nextUsers = [...prev.users];
      nextUsers[idx] = {
        ...cur,
        name: nextName,
        avatar: nextAvatar,
        stars: progress.stars,
        streak: progress.streak,
        lastActiveAt: new Date().toISOString(),
      };
      return { ...prev, users: nextUsers };
    });
  }, [progress]);

  const createUser = useCallback((name: string, avatar: string, pin?: string): UserProfileMeta => {
    const cleanName = name.trim() || 'Học sinh mới';
    const cleanAvatar = avatar.trim() || '🦊';
    const cleanPin = pin?.trim() ? pin.trim().slice(0, 4) : undefined;
    const id = makeUserId();
    const nowIso = new Date().toISOString();
    const freshProgress = makeDefaultProgress(cleanName, cleanAvatar);
    const meta: UserProfileMeta = {
      id,
      name: cleanName,
      avatar: cleanAvatar,
      pin: cleanPin,
      stars: 0,
      streak: 1,
      createdAt: nowIso,
      lastActiveAt: nowIso,
    };

    try {
      localStorage.setItem(profileKey(id), JSON.stringify(freshProgress));
    } catch {
      // Ignore quota errors
    }

    activeUserIdRef.current = id;
    setUsersState((prev) => ({
      activeUserId: id,
      users: [...prev.users, meta],
    }));
    setProgress(freshProgress);
    return meta;
  }, []);

  const switchUser = useCallback(
    (userId: string, pinAttempt?: string): { ok: boolean; error?: string } => {
      const target = usersState.users.find((u) => u.id === userId);
      if (!target) {
        return { ok: false, error: 'Không tìm thấy hồ sơ học sinh.' };
      }
      if (target.pin && target.pin !== (pinAttempt || '').trim()) {
        return { ok: false, error: 'Mã PIN chưa đúng. Bé kiểm tra lại nhé!' };
      }

      const loaded = loadProgressRaw(profileKey(target.id), target.name, target.avatar);
      activeUserIdRef.current = target.id;
      setUsersState((prev) => ({
        activeUserId: target.id,
        users: prev.users.map((u) =>
          u.id === target.id ? { ...u, lastActiveAt: new Date().toISOString() } : u
        ),
      }));
      setProgress(loaded);
      return { ok: true };
    },
    [usersState.users]
  );

  const updateActiveProfile = useCallback(
    (patch: { name?: string; avatar?: string; pin?: string | null }) => {
      const uid = activeUserIdRef.current;
      if (patch.name !== undefined || patch.avatar !== undefined) {
        setProgress((prev) => ({
          ...prev,
          studentName: patch.name !== undefined ? patch.name.trim() || 'Bé Lớp 5' : prev.studentName,
          avatar: patch.avatar !== undefined ? patch.avatar || '🦊' : prev.avatar,
          lastActiveDate: todayKey(),
        }));
      }
      if (patch.pin !== undefined) {
        setUsersState((prev) => ({
          ...prev,
          users: prev.users.map((u) =>
            u.id === uid
              ? {
                  ...u,
                  pin: patch.pin && patch.pin.trim() ? patch.pin.trim().slice(0, 4) : undefined,
                }
              : u
          ),
        }));
      }
    },
    []
  );

  const deleteUser = useCallback(
    (userId: string) => {
      try {
        localStorage.removeItem(profileKey(userId));
      } catch {
        // Ignore errors
      }
      const remaining = usersState.users.filter((u) => u.id !== userId);
      if (remaining.length === 0) {
        const nowIso = new Date().toISOString();
        const freshProg = makeDefaultProgress('Bé Lớp 5', '🦊');
        const defaultMeta: UserProfileMeta = {
          id: 'default',
          name: 'Bé Lớp 5',
          avatar: '🦊',
          stars: 0,
          streak: 1,
          createdAt: nowIso,
          lastActiveAt: nowIso,
        };
        try {
          localStorage.setItem(profileKey('default'), JSON.stringify(freshProg));
        } catch {
          // Ignore
        }
        activeUserIdRef.current = 'default';
        setUsersState({ activeUserId: 'default', users: [defaultMeta] });
        setProgress(freshProg);
        return;
      }

      if (usersState.activeUserId === userId) {
        const nextActive = remaining[0];
        const loaded = loadProgressRaw(profileKey(nextActive.id), nextActive.name, nextActive.avatar);
        activeUserIdRef.current = nextActive.id;
        setUsersState({ activeUserId: nextActive.id, users: remaining });
        setProgress(loaded);
      } else {
        setUsersState((prev) => ({
          ...prev,
          users: prev.users.filter((u) => u.id !== userId),
        }));
      }
    },
    [usersState]
  );

  const exportProfileData = useCallback(
    (mode: 'current' | 'all') => {
      const dateStr = todayKey();
      if (mode === 'current') {
        const payload: ExportPayloadSingle = {
          version: 1,
          kind: 'single_profile',
          exportedAt: new Date().toISOString(),
          profile: {
            ...activeUser,
            name: progress.studentName,
            avatar: progress.avatar || activeUser.avatar,
            stars: progress.stars,
            streak: progress.streak,
          },
          progress,
        };
        triggerJsonDownload(`tien-do-${slugifyFileName(progress.studentName)}-${dateStr}.json`, payload);
      } else {
        const entries = usersState.users.map((u) => ({
          profile: u,
          progress:
            u.id === activeUser.id
              ? progress
              : loadProgressRaw(profileKey(u.id), u.name, u.avatar),
        }));
        const payload: ExportPayloadAll = {
          version: 1,
          kind: 'all_profiles',
          exportedAt: new Date().toISOString(),
          entries,
        };
        triggerJsonDownload(`tat-ca-ho-so-on-tap-lop-5-${dateStr}.json`, payload);
      }
    },
    [activeUser, progress, usersState.users]
  );

  const importProfileData = useCallback(
    (jsonText: string, mode: 'new' | 'overwrite'): { ok: boolean; message: string } => {
      try {
        const raw = JSON.parse(jsonText) as Partial<ExportPayload> & {
          studentName?: string;
        };
        const nowIso = new Date().toISOString();

        // Support importing legacy raw progress JSON directly
        const isAll = raw.kind === 'all_profiles' && Array.isArray((raw as ExportPayloadAll).entries);
        const isSingle =
          raw.kind === 'single_profile' &&
          (raw as ExportPayloadSingle).progress &&
          typeof (raw as ExportPayloadSingle).progress === 'object';

        if (isAll) {
          const entries = (raw as ExportPayloadAll).entries.filter(
            (e) => e && e.profile && e.progress
          );
          if (entries.length === 0) {
            return { ok: false, message: 'File sao lưu không có dữ liệu học sinh nào.' };
          }
          if (mode === 'overwrite') {
            const first = entries[0];
            const norm = normalizeProgress(first.progress, first.profile.name, first.profile.avatar);
            setProgress((prev) => ({
              ...norm,
              studentName: norm.studentName || prev.studentName,
              avatar: norm.avatar || prev.avatar || '🦊',
            }));
            return {
              ok: true,
              message: `Đã ghi đè tiến độ của "${first.profile.name}" vào hồ sơ hiện tại!`,
            };
          }
          const createdMetas: UserProfileMeta[] = [];
          let lastProg: UserProgress | null = null;
          for (const e of entries) {
            const id = makeUserId();
            const norm = normalizeProgress(e.progress, e.profile.name, e.profile.avatar);
            const meta: UserProfileMeta = {
              id,
              name: norm.studentName || e.profile.name || 'Học sinh nhập',
              avatar: norm.avatar || e.profile.avatar || '🦊',
              pin: e.profile.pin,
              stars: norm.stars,
              streak: norm.streak,
              createdAt: e.profile.createdAt || nowIso,
              lastActiveAt: nowIso,
            };
            localStorage.setItem(profileKey(id), JSON.stringify(norm));
            createdMetas.push(meta);
            lastProg = norm;
          }
          const lastMeta = createdMetas[createdMetas.length - 1];
          activeUserIdRef.current = lastMeta.id;
          setUsersState((prev) => ({
            activeUserId: lastMeta.id,
            users: [...prev.users, ...createdMetas],
          }));
          if (lastProg) setProgress(lastProg);
          return {
            ok: true,
            message: `Đã nhập thành công ${createdMetas.length} hồ sơ học sinh mới!`,
          };
        }

        const sourceProgress = isSingle
          ? (raw as ExportPayloadSingle).progress
          : (raw as Partial<UserProgress>);
        const sourceProfile = isSingle ? (raw as ExportPayloadSingle).profile : undefined;
        const norm = normalizeProgress(
          sourceProgress,
          sourceProfile?.name || sourceProgress?.studentName || 'Học sinh nhập',
          sourceProfile?.avatar || sourceProgress?.avatar || '🦊'
        );

        if (mode === 'overwrite') {
          setProgress(norm);
          return {
            ok: true,
            message: `Đã ghi đè tiến độ từ file vào hồ sơ "${activeUser.name}"!`,
          };
        }

        const newId = makeUserId();
        const meta: UserProfileMeta = {
          id: newId,
          name: norm.studentName,
          avatar: norm.avatar || '🦊',
          pin: sourceProfile?.pin,
          stars: norm.stars,
          streak: norm.streak,
          createdAt: nowIso,
          lastActiveAt: nowIso,
        };
        localStorage.setItem(profileKey(newId), JSON.stringify(norm));
        activeUserIdRef.current = newId;
        setUsersState((prev) => ({
          activeUserId: newId,
          users: [...prev.users, meta],
        }));
        setProgress(norm);
        return {
          ok: true,
          message: `Đã tạo hồ sơ mới "${meta.name}" với toàn bộ tiến độ từ file!`,
        };
      } catch {
        return {
          ok: false,
          message: 'File không đúng định dạng JSON của ứng dụng Ôn Thi Lớp 5.',
        };
      }
    },
    [activeUser.name]
  );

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
    setProgress((prev) => makeDefaultProgress(prev.studentName, prev.avatar || '🦊'));
  }, []);

  return {
    users: usersState.users,
    activeUser,
    progress,
    createUser,
    switchUser,
    updateActiveProfile,
    deleteUser,
    exportProfileData,
    importProfileData,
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
