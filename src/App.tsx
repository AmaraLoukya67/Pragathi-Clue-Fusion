import { useEffect, useState } from 'react';
import { CyberBackground } from './components/CyberBackground.tsx';
import { HeaderBar, type AppView } from './components/HeaderBar.tsx';
import { AdminPortalPage } from './pages/AdminPortalPage.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { InstructionsPage } from './pages/InstructionsPage.tsx';
import { PosterPage } from './pages/PosterPage.tsx';
import { QuizArenaPage } from './pages/QuizArenaPage.tsx';
import { ResultsPage } from './pages/ResultsPage.tsx';
import { ThemeSelectionPage } from './pages/ThemeSelectionPage.tsx';
import { WelcomePage } from './pages/WelcomePage.tsx';
import type {
  ActiveQuizState,
  AdminPublic,
  AppMode,
  EventSettings,
  StudentPublic,
  ThemeId,
  ThemeSheetPayload,
} from './types.ts';
import { apiRequest } from './utils/api.ts';
import { soundFX } from './utils/sound.ts';

export default function App() {
  const [view, setView] = useState<AppView>('welcome');
  const [mode, setMode] = useState<AppMode>('live');
  const [student, setStudent] = useState<StudentPublic | null>(null);
  const [admin, setAdmin] = useState<AdminPublic | null>(null);
  const [activeTheme, setActiveTheme] = useState<ThemeId | null>(null);
  const [initialSheet, setInitialSheet] = useState<ThemeSheetPayload | null>(null);
  const [settings, setSettings] = useState<EventSettings | null>(null);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const me = await apiRequest<{
          authenticated: boolean;
          role: 'student' | 'admin' | null;
          mode?: AppMode;
          user: StudentPublic | null;
          admin: AdminPublic | null;
          activeQuiz: ActiveQuizState | null;
          settings?: EventSettings;
        }>('/api/auth/me');

        if (me.authenticated && me.role === 'student' && me.user) {
          setStudent(me.user);
          if (me.mode) setMode(me.mode);
          if (me.settings) setSettings(me.settings);
          if (
            me.activeQuiz &&
            (me.activeQuiz.status === 'in_progress' || me.activeQuiz.status === 'terminated')
          ) {
            setActiveTheme(me.activeQuiz.theme);
            setView('quiz');
          } else if (!me.user.instructionsAccepted) {
            setView('instructions');
          } else {
            setView('themes');
          }
        } else if (me.authenticated && me.role === 'admin' && me.admin) {
          setAdmin(me.admin);
          setView('admin');
        } else {
          const ev = await apiRequest<{ settings: EventSettings }>(`/api/event/status?mode=${mode}`);
          setSettings(ev.settings);
        }
      } catch {
        // fallback cleanly to welcome view
      } finally {
        setBootstrapping(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (bootstrapping) return;
    apiRequest<{ settings: EventSettings }>(`/api/event/status?mode=${mode}`)
      .then((res) => setSettings(res.settings))
      .catch(() => {});
  }, [mode, bootstrapping]);

  const handleToggleMute = () => {
    const next = !muted;
    soundFX.setMuted(next);
    setMuted(next);
    if (!next) soundFX.click();
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST', body: JSON.stringify({}) });
    } catch {
      // ignore
    }
    setStudent(null);
    setAdmin(null);
    setActiveTheme(null);
    setInitialSheet(null);
    setView('welcome');
  };

  const handleNavigate = (target: AppView) => {
    if (view === 'quiz' && target !== 'quiz' && student) {
      apiRequest('/api/quiz/exit-arena', { method: 'POST', body: JSON.stringify({}) }).catch(
        () => {}
      );
      setInitialSheet(null);
    }

    if (target === 'admin') {
      setView('admin');
      return;
    }
    if (target === 'welcome' || target === 'poster') {
      setView(target);
      return;
    }
    if (!student) {
      setView('auth');
      return;
    }
    if (!student.instructionsAccepted && target === 'themes') {
      setView('instructions');
      return;
    }
    setView(target);
  };

  if (bootstrapping) {
    return (
      <div className="min-h-screen bg-[#F4F8FF] text-slate-900">
        <CyberBackground />
        <div className="flex min-h-screen items-center justify-center px-4">
          <div className="glass-panel rounded-2xl px-8 py-6 text-center">
            <div className="font-display text-lg font-bold text-slate-950">
              CLUE FUSION · STRIDES 2K27
            </div>
            <p className="mt-1 text-xs font-medium text-blue-700">Synchronizing Arena Session...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen text-slate-900 flex flex-col">
      <CyberBackground />
      <HeaderBar
        view={view}
        mode={mode}
        student={student}
        admin={admin}
        muted={muted}
        onToggleMute={handleToggleMute}
        onNavigate={handleNavigate}
        onLogout={handleLogout}
      />

      <div className="flex-1">
        {view === 'welcome' && (
          <WelcomePage
            mode={mode}
            settings={settings}
            onSelectMode={(m) => setMode(m)}
            onContinue={() => setView('poster')}
            onOpenAdmin={() => setView('admin')}
          />
        )}

        {view === 'poster' && (
          <PosterPage
            onBack={() => setView('welcome')}
            onProceedToRegistration={() =>
              setView(
                student ? (student.instructionsAccepted ? 'themes' : 'instructions') : 'auth'
              )
            }
          />
        )}

        {view === 'auth' && (
          <AuthPage
            mode={mode}
            settings={settings}
            onSelectMode={(m) => setMode(m)}
            onAuthenticated={({ student: stu, mode: authMode, activeQuiz: resumedQuiz }) => {
              setStudent(stu);
              setMode(authMode);
              if (
                resumedQuiz &&
                (resumedQuiz.status === 'in_progress' || resumedQuiz.status === 'terminated')
              ) {
                setActiveTheme(resumedQuiz.theme);
                setView('quiz');
              } else if (!stu.instructionsAccepted) {
                setView('instructions');
              } else {
                setView('themes');
              }
            }}
          />
        )}

        {view === 'instructions' && student && (
          <InstructionsPage
            student={student}
            settings={settings}
            onAccepted={(updated) => {
              setStudent(updated);
              setView('themes');
            }}
          />
        )}

        {view === 'themes' && student && (
          <ThemeSelectionPage
            student={student}
            onStartTheme={(theme, sheet) => {
              setActiveTheme(theme);
              setInitialSheet(sheet ?? null);
              setView('quiz');
            }}
            onViewResults={() => setView('results')}
          />
        )}

        {view === 'quiz' && activeTheme && (
          <QuizArenaPage
            theme={activeTheme}
            initialSheet={initialSheet}
            settings={settings}
            onSelectTheme={(nextTheme) => {
              setInitialSheet(null);
              setActiveTheme(nextTheme);
            }}
            onThemeCompleted={(allCompleted) => {
              setActiveTheme(null);
              setInitialSheet(null);
              if (allCompleted) {
                setView('results');
              } else {
                setView('themes');
              }
            }}
            onBackToThemes={() => {
              setActiveTheme(null);
              setInitialSheet(null);
              setView('themes');
            }}
            onTerminated={(reason) => {
              setStudent((prev) =>
                prev ? { ...prev, disqualified: true, violationReason: reason } : prev
              );
            }}
          />
        )}

        {view === 'results' && student && (
          <ResultsPage onBackToThemes={() => setView('themes')} />
        )}

        {view === 'admin' && (
          <AdminPortalPage
            initialAdmin={admin}
            onAdminAuthenticated={(adm) => setAdmin(adm)}
          />
        )}
      </div>

      <footer className="border-t border-sky-200/80 bg-white/75 py-5 text-center text-xs text-slate-600">
        Pragati University · PATHUB – STRIDES 2K27 · CLUE FUSION · Think Beyond. Connect the Clues.
        Conquer the Challenge.
      </footer>
    </div>
  );
}
