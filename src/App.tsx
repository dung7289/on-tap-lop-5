import { useState } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { AccountModal } from './components/AccountModal';
import { Layout } from './components/Layout';
import { useAppData } from './hooks/useAppData';
import { useAuth } from './hooks/useAuth';
import { useProgress } from './hooks/useProgress';
import { formatAccountHandle } from './lib/supabase';
import { Dashboard } from './pages/Dashboard';
import { ExamRoomPage } from './pages/ExamRoomPage';
import { LibraryPage } from './pages/LibraryPage';
import { QuizPage, type QuizTab } from './pages/QuizPage';
import { TopicsPage } from './pages/TopicsPage';
import type { AppTab } from './types';

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [autoStartQuick, setAutoStartQuick] = useState(false);
  const [requestedQuizTab, setRequestedQuizTab] = useState<QuizTab | undefined>(undefined);
  const [requestedTopicId, setRequestedTopicId] = useState<string | null>(null);
  const [requestedTopicLevel, setRequestedTopicLevel] = useState<'basic' | 'advanced' | undefined>(
    undefined
  );
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const { catalog, searchMap, quizzes, topicsContentMap, loading, error, byId } = useAppData();
  const auth = useAuth();
  const {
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
  } = useProgress(auth.user);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#EFF6FF] flex flex-col items-center justify-center gap-3 p-6 text-center">
        <Loader2 className="h-10 w-10 animate-spin text-[#2563EB]" />
        <p className="font-heading text-xl font-bold text-[#2563EB]">
          Đang tải kho ôn tập lớp 5...
        </p>
      </div>
    );
  }

  if (error || !catalog || !quizzes) {
    return (
      <div className="min-h-screen bg-[#EFF6FF] flex items-center justify-center p-6">
        <div className="clay-card max-w-md p-6 text-center space-y-3">
          <AlertTriangle className="mx-auto h-10 w-10 text-rose-600" />
          <h1 className="font-heading text-xl font-bold text-slate-900">Không tải được dữ liệu</h1>
          <p className="text-sm text-slate-600">{error || 'Dữ liệu chỉ mục chưa sẵn sàng.'}</p>
        </div>
      </div>
    );
  }

  return (
    <Layout
      activeTab={activeTab}
      onChangeTab={setActiveTab}
      progress={progress}
      onUpdateName={setStudentName}
      accountLabel={auth.user ? formatAccountHandle(auth.user.email) : undefined}
      isSignedIn={Boolean(auth.user)}
      syncStatus={syncStatus}
      onOpenAccount={() => {
        auth.clearAuthError();
        setAccountModalOpen(true);
      }}
    >
      {activeTab === 'dashboard' && (
        <Dashboard
          catalog={catalog}
          quizzes={quizzes}
          progress={progress}
          onNavigate={setActiveTab}
          onOpenTopicsLevel={(lvl) => {
            setRequestedTopicId(null);
            setRequestedTopicLevel(lvl);
            setActiveTab('topics');
          }}
          onOpenAnalysis={() => {
            setRequestedQuizTab('analysis');
            setActiveTab('quiz');
          }}
          onQuickQuiz={() => {
            setAutoStartQuick(true);
            setActiveTab('quiz');
          }}
          onResetProgress={resetProgress}
        />
      )}

      {activeTab === 'quiz' && (
        <QuizPage
          quizzes={quizzes}
          byId={byId}
          progress={progress}
          initialTab={requestedQuizTab}
          onConsumedInitialTab={() => setRequestedQuizTab(undefined)}
          autoStartQuick={autoStartQuick}
          onConsumedAutoStart={() => setAutoStartQuick(false)}
          onOpenTopic={(topicId) => {
            setRequestedTopicId(topicId);
            setActiveTab('topics');
          }}
          onRecordResult={(
            title,
            subject,
            score,
            correctCount,
            totalQuestions,
            durationSec,
            wrongIdsToAdd,
            resolvedWrongIds,
            earnedStars,
            setId,
            skillDeltas
          ) =>
            recordQuizResult(
              {
                title,
                subject,
                score,
                maxScore: 10,
                correctCount,
                totalQuestions,
                durationSec,
                mode: 'quiz',
              },
              wrongIdsToAdd,
              resolvedWrongIds,
              earnedStars,
              setId,
              skillDeltas
            )
          }
        />
      )}

      {activeTab === 'topics' && (
        <TopicsPage
          catalog={catalog}
          byId={byId}
          topicsContentMap={topicsContentMap}
          progress={progress}
          initialTopicId={requestedTopicId}
          initialLevel={requestedTopicLevel}
          onConsumedInitialTopic={() => setRequestedTopicId(null)}
          onConsumedInitialLevel={() => setRequestedTopicLevel(undefined)}
          onToggleCompleted={(docId) => toggleDocCompleted(docId, 10)}
          onToggleProblemDone={(topicId, num) => toggleTopicProblemDone(topicId, num, 2)}
          onMarkProblemDone={(topicId, num) => markTopicProblemDone(topicId, num, 3)}
          onSaveNote={saveNote}
        />
      )}

      {activeTab === 'exam' && (
        <ExamRoomPage
          catalog={catalog}
          byId={byId}
          progress={progress}
          onRecordSelfScore={(title, subject, score, examDocId) =>
            recordSelfGradedExam(
              {
                title,
                subject,
                score,
                maxScore: 10,
                mode: 'exam',
              },
              15,
              examDocId
            )
          }
          onSavePageBookmark={savePageBookmark}
        />
      )}

      {activeTab === 'library' && (
        <LibraryPage
          catalog={catalog}
          byId={byId}
          searchMap={searchMap}
          progress={progress}
          onSavePageBookmark={savePageBookmark}
        />
      )}
      <AccountModal
        open={accountModalOpen}
        onClose={() => setAccountModalOpen(false)}
        user={auth.user}
        authLoading={auth.loading}
        configured={auth.configured}
        configSource={auth.configSource}
        configUrl={auth.configUrl}
        authError={auth.authError}
        clearAuthError={auth.clearAuthError}
        progress={progress}
        syncStatus={syncStatus}
        syncError={syncError}
        lastSyncedAt={lastSyncedAt}
        hasGuestLocalData={hasGuestLocalData}
        onSignIn={auth.signIn}
        onSignUp={auth.signUp}
        onSignOut={auth.signOut}
        onSaveConfig={auth.saveConfig}
        onClearConfig={auth.clearConfig}
        onSyncNow={syncNow}
        onImportGuestData={importGuestProgressToAccount}
        onUpdateName={setStudentName}
        onUpdateAvatar={setAvatar}
      />
    </Layout>
  );
}

export default App;
