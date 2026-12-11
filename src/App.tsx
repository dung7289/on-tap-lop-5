import { useState } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { Layout } from './components/Layout';
import { useAppData } from './hooks/useAppData';
import { useProgress } from './hooks/useProgress';
import { Dashboard } from './pages/Dashboard';
import { ExamRoomPage } from './pages/ExamRoomPage';
import { LibraryPage } from './pages/LibraryPage';
import { QuizPage } from './pages/QuizPage';
import { TopicsPage } from './pages/TopicsPage';
import type { AppTab } from './types';

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [autoStartQuick, setAutoStartQuick] = useState(false);
  const { catalog, searchMap, quizzes, loading, error, byId } = useAppData();
  const {
    progress,
    setStudentName,
    toggleDocCompleted,
    recordQuizResult,
    recordSelfGradedExam,
    saveNote,
    savePageBookmark,
    resetProgress,
  } = useProgress();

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
    >
      {activeTab === 'dashboard' && (
        <Dashboard
          catalog={catalog}
          quizzes={quizzes}
          progress={progress}
          onNavigate={setActiveTab}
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
          progress={progress}
          autoStartQuick={autoStartQuick}
          onConsumedAutoStart={() => setAutoStartQuick(false)}
          onRecordResult={(
            title,
            subject,
            score,
            correctCount,
            totalQuestions,
            durationSec,
            wrongIdsToAdd,
            resolvedWrongIds,
            earnedStars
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
              earnedStars
            )
          }
        />
      )}

      {activeTab === 'topics' && (
        <TopicsPage
          catalog={catalog}
          byId={byId}
          progress={progress}
          onToggleCompleted={(docId) => toggleDocCompleted(docId, 10)}
          onSaveNote={saveNote}
        />
      )}

      {activeTab === 'exam' && (
        <ExamRoomPage
          catalog={catalog}
          byId={byId}
          progress={progress}
          onRecordSelfScore={(title, subject, score) =>
            recordSelfGradedExam(
              {
                title,
                subject,
                score,
                maxScore: 10,
                mode: 'exam',
              },
              15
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
    </Layout>
  );
}

export default App;
