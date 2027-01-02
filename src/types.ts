export type Subject = 'Toán' | 'Tiếng Việt' | 'Tiếng Anh' | 'Tập làm văn' | 'Tổng hợp';

export type GroupId =
  | 'luyen_tap_co_ban'
  | 'chuyen_de_toan'
  | 'ti_so_phan_tram'
  | 'nguyen_dang_dao'
  | 'le_quy_don_clc'
  | 'de_thi_thu_toan'
  | 'de_tham_khao_cac_tinh'
  | 'tap_lam_van';

export type RenderMode =
  | 'pdf_native'
  | 'html'
  | 'pdf_pages'
  | 'archive_mirror'
  | 'empty_fallback';

export type DocRole =
  | 'de_thi'
  | 'dap_an'
  | 'chuyen_de'
  | 'de_va_dap_an'
  | 'sach_tham_khao'
  | 'tai_lieu_luu_tru';

export interface CatalogGroup {
  id: GroupId;
  name: string;
  description: string;
  subject: Subject;
  count: number;
}

export interface CatalogItem {
  id: string;
  title: string;
  fileName: string;
  relativePath: string;
  fileUrl: string;
  format: string;
  sizeBytes: number;
  sha256: string;
  groupId: GroupId;
  groupName: string;
  subject: Subject;
  schoolYear: string | null;
  role: DocRole;
  renderMode: RenderMode;
  renderedHtmlUrl: string | null;
  pageImages: string[];
  pageCount: number | null;
  isScanned: boolean;
  hasTextLayer: boolean;
  excerpt: string;
  pairedDocIds: string[];
  duplicateOfId: string | null;
  fallbackTargetId: string | null;
  warnings: string[];
}

export interface CatalogData {
  generatedAt: string;
  totalFilesOnDisk: number;
  countsByExtension: Record<string, number>;
  groups: CatalogGroup[];
  items: CatalogItem[];
}

export interface SearchIndexEntry {
  id: string;
  titleFolded: string;
  text: string;
  textFolded: string;
}

export interface QuizOption {
  key: 'A' | 'B' | 'C' | 'D';
  html: string;
  text: string;
}

export interface QuizQuestion {
  id: string;
  setId: string;
  subject: 'Toán' | 'Tiếng Việt' | 'Tiếng Anh';
  schoolYear: string | null;
  sourceDocId: string;
  number: number;
  questionHtml: string;
  questionText: string;
  options: QuizOption[];
  answer: 'A' | 'B' | 'C' | 'D';
  explanation?: string;
  skillId?: string;
  skillName?: string;
  relatedTopicIds?: string[];
}

export interface QuizSkillMeta {
  id: string;
  name: string;
  subject: 'Toán' | 'Tiếng Việt' | 'Tiếng Anh';
  questionCount: number;
  relatedTopicIds: string[];
}

export interface QuizSet {
  id: string;
  title: string;
  subject: 'Toán' | 'Tiếng Việt' | 'Tiếng Anh';
  schoolYear: string | null;
  province?: string;
  school?: string;
  sourceDocId: string;
  answerDocId: string;
  questionCount: number;
}

export interface QuizzesData {
  totalSets: number;
  totalQuestions: number;
  sets: QuizSet[];
  skills?: QuizSkillMeta[];
  questions: QuizQuestion[];
}

export interface QuizSetCompletion {
  attempts: number;
  bestScore: number;
  lastScore: number;
  lastCorrect: number;
  totalQuestions: number;
  lastCompletedAt: string;
}

export interface ExamCompletion {
  attempts: number;
  bestScore: number;
  lastCompletedAt: string;
}

export interface SkillStat {
  correct: number;
  total: number;
  lastUpdatedAt: string;
}

export interface ExamHistoryEntry {
  id: string;
  title: string;
  subject: Subject;
  score: number;
  maxScore: number;
  correctCount?: number;
  totalQuestions?: number;
  durationSec?: number;
  mode: 'quiz' | 'exam';
  timestamp: string;
}

export interface TopicFormulaItem {
  title: string;
  formula: string;
  note: string;
}

export interface TopicAnswerPart {
  label: string;
  answerDisplay: string;
  expectedNumbers: string[];
}

export interface TopicProblemItem {
  number: number;
  originalLabel: string;
  problemHtml: string;
  solutionHtml: string;
  answerDisplay?: string;
  expectedNumbers?: string[];
  answerParts?: TopicAnswerPart[];
}

export interface TopicContentEntry {
  id: string;
  order: number;
  level?: 'basic' | 'advanced';
  title: string;
  summary: string;
  formulas: TopicFormulaItem[];
  steps: string[];
  tips: string;
  example: {
    question: string;
    solution: string;
  };
  problemCount: number;
  solutionCount: number;
  problems: TopicProblemItem[];
}

export interface TopicsContentData {
  totalTopics: number;
  totalProblems: number;
  topics: Record<string, TopicContentEntry>;
}

export interface UserProfileMeta {
  id: string;
  name: string;
  avatar: string;
  pin?: string;
  stars: number;
  streak: number;
  createdAt: string;
  lastActiveAt: string;
}

export interface UserProgress {
  studentName: string;
  avatar?: string;
  stars: number;
  streak: number;
  lastActiveDate: string;
  completedDocIds: string[];
  completedTopicProblems: Record<string, number[]>;
  wrongQuestionIds: string[];
  completedQuizSets: Record<string, QuizSetCompletion>;
  completedExamIds: Record<string, ExamCompletion>;
  skillStats: Record<string, SkillStat>;
  examHistory: ExamHistoryEntry[];
  notes: Record<string, string>;
  pageBookmarks: Record<string, number>;
}

export type AppTab = 'dashboard' | 'quiz' | 'topics' | 'exam' | 'library';
