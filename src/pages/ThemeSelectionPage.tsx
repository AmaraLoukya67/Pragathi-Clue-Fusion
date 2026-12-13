import {
  AlertCircle,
  AlertOctagon,
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  Eye,
  Lock,
  Play,
  Puzzle,
  Smile,
  Trophy,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import {
  THEME_META,
  type CsvImportStatus,
  type EventSettings,
  type StudentPublic,
  type ThemeId,
  type ThemeProgress,
  type ThemeSheetPayload,
} from '../types.ts';
import { apiRequest } from '../utils/api.ts';
import { soundFX } from '../utils/sound.ts';

interface ThemeSelectionPageProps {
  student: StudentPublic;
  onStartTheme: (theme: ThemeId, sheet?: ThemeSheetPayload) => void;
  onViewResults: () => void;
}

const THEME_VISUALS: Record<
  ThemeId,
  { icon: typeof Puzzle; accentText: string; gradient: string; borderGlow: string }
> = {
  'words-to-words': {
    icon: Puzzle,
    accentText: 'text-blue-700',
    gradient: 'from-sky-100/90 via-blue-50/40 to-transparent',
    borderGlow: 'hover:border-blue-500',
  },
  'emojis-to-words': {
    icon: Smile,
    accentText: 'text-indigo-700',
    gradient: 'from-indigo-100/80 via-purple-50/40 to-transparent',
    borderGlow: 'hover:border-indigo-500',
  },
  'riddles-four-clues': {
    icon: BrainCircuit,
    accentText: 'text-sky-700',
    gradient: 'from-amber-100/70 via-sky-50/40 to-transparent',
    borderGlow: 'hover:border-sky-500',
  },
};

export function ThemeSelectionPage({
  student,
  onStartTheme,
  onViewResults,
}: ThemeSelectionPageProps) {
  const [themes, setThemes] = useState<ThemeProgress[]>([]);
  const [settings, setSettings] = useState<EventSettings | null>(null);
  const [csvStatus, setCsvStatus] = useState<CsvImportStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [startingTheme, setStartingTheme] = useState<ThemeId | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadThemes = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{
        themes: ThemeProgress[];
        settings: EventSettings;
        csvImportStatus?: CsvImportStatus;
      }>('/api/quiz/themes');
      setThemes(res.themes);
      setSettings(res.settings);
      if (res.csvImportStatus) {
        setCsvStatus(res.csvImportStatus);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load themes.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadThemes();
  }, []);

  const handleSelectTheme = async (theme: ThemeId) => {
    setError(null);
    setStartingTheme(theme);
    try {
      const res = await apiRequest<{ sheet: ThemeSheetPayload }>('/api/quiz/start-theme', {
        method: 'POST',
        body: JSON.stringify({ theme }),
      });
      soundFX.submit();
      onStartTheme(theme, res.sheet);
    } catch (err) {
      soundFX.error();
      setError(err instanceof Error ? err.message : 'Could not open theme.');
    } finally {
      setStartingTheme(null);
    }
  };

  const allCompleted = themes.length > 0 && themes.every((t) => t.status === 'completed');
  const isTerminated = student.disqualified || themes.some((t) => t.status === 'terminated');
  const displayBranch =
    student.branch === 'Other' && student.customBranch ? student.customBranch : student.branch;

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold tracking-[0.16em] text-sky-700 uppercase">
            {student.fullName} · {student.rollNumber} · {displayBranch} ({student.section})
          </p>
          <h1 className="mt-2 font-display text-3xl font-extrabold text-slate-950 sm:text-4xl">
            Select Your Challenge Theme
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {settings?.themeOrderMode === 'fixed'
              ? 'Organizer setting: Fixed sequential order is active. Complete each theme to unlock the next.'
              : 'Organizer setting: Free theme selection is active. Your typed answers are preserved when navigating between themes and pages.'}
          </p>
        </div>

        {allCompleted && (
          <button
            type="button"
            onClick={() => {
              soundFX.victory();
              onViewResults();
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-blue-700 px-6 py-3 text-sm font-bold text-white shadow-md hover:brightness-110 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Trophy className="h-4 w-4" />
            <span>View Competition Results</span>
          </button>
        )}
      </div>

      {csvStatus && !csvStatus.ok && (
        <div
          role="alert"
          className="mb-6 rounded-2xl border border-rose-300 bg-rose-50 px-5 py-4 text-sm text-rose-900"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 text-rose-600 shrink-0" />
            <div>
              <strong>Question Sheet Access Error:</strong>{' '}
              {csvStatus.error || 'Unable to load the attached 45 questions CSV sheet.'}
            </div>
          </div>
        </div>
      )}

      {isTerminated && (
        <div className="mb-6 rounded-2xl border border-rose-300 bg-rose-50 px-5 py-4 text-sm text-rose-900">
          <div className="flex items-start gap-3">
            <AlertOctagon className="mt-0.5 h-5 w-5 text-rose-600 shrink-0" />
            <div>
              <strong>Session Locked:</strong> Your competition session was terminated because a tab
              switch or window exit was detected ({student.violationReason || 'Focus lost'}). Ask
              an organizer in the Admin Portal if you believe this occurred due to a hardware error.
            </div>
          </div>
        </div>
      )}

      {settings && settings.competitionStatus !== 'active' && (
        <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm text-amber-900">
          Arena status is currently{' '}
          <strong className="uppercase">{settings.competitionStatus.replace('_', ' ')}</strong>.
          Organizers will activate theme entry shortly.
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-6 rounded-xl border border-rose-300 bg-rose-50 px-5 py-4 text-sm text-rose-800"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="glass-panel h-80 animate-pulse rounded-2xl p-6" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {themes.map((item, idx) => {
            const meta = THEME_META[item.theme];
            const vis = THEME_VISUALS[item.theme];
            const Icon = vis.icon;
            const isLocked = item.status === 'locked' || item.status === 'terminated';
            const isCompleted = item.status === 'completed';
            const isActive = item.status === 'in_progress';
            const isBusy = startingTheme === item.theme;
            const csvBroken = Boolean(csvStatus && !csvStatus.ok);

            return (
              <motion.div
                key={item.theme}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.08 }}
                className={`glass-panel relative flex flex-col justify-between overflow-hidden rounded-2xl p-7 transition-all duration-200 ${
                  isLocked ? 'opacity-70' : `glass-panel-hover ${vis.borderGlow}`
                }`}
              >
                <div
                  className={`pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b ${vis.gradient}`}
                />

                <div className="relative">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-600">
                      Theme 0{meta.orderIndex} · {meta.subtitle}
                    </span>
                    <Icon className={`h-6 w-6 ${vis.accentText}`} />
                  </div>

                  <h2 className="mt-4 font-display text-2xl font-extrabold tracking-tight text-slate-950">
                    {meta.title}
                  </h2>

                  <p className="mt-3 text-sm leading-relaxed text-slate-600">{meta.description}</p>

                  {/* Difficulty Breakdown */}
                  <div className="mt-6 space-y-2 border-t border-sky-100 pt-4 text-xs">
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Difficulty Levels</span>
                      <span className="font-mono font-semibold text-slate-800">
                        Easy · Moderate · Hard
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Saved Progress</span>
                      <span className="font-mono font-bold text-blue-700">
                        {item.answeredCount} / {item.totalQuestions} Answered
                      </span>
                    </div>
                  </div>
                </div>

                <div className="relative mt-7">
                  {item.status === 'terminated' ? (
                    <div className="flex items-center justify-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
                      <AlertOctagon className="h-4 w-4" />
                      <span>Locked (Violation)</span>
                    </div>
                  ) : isCompleted ? (
                    <button
                      type="button"
                      disabled={isBusy || csvBroken}
                      onClick={() => handleSelectTheme(item.theme)}
                      className="flex w-full items-center justify-between rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        <span>Submitted ({item.answeredCount}/{item.totalQuestions})</span>
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-xs text-emerald-700">
                        <Eye className="h-3.5 w-3.5" />
                        View
                      </span>
                    </button>
                  ) : isLocked ? (
                    <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-4 py-3 text-sm font-semibold text-slate-500">
                      <Lock className="h-4 w-4" />
                      <span>Complete Previous Theme First</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy || settings?.competitionStatus !== 'active' || csvBroken}
                      onClick={() => handleSelectTheme(item.theme)}
                      className="group flex w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-blue-700 via-sky-600 to-indigo-700 px-5 py-3.5 text-sm font-bold text-white shadow-md transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                    >
                      {isActive ? <Play className="h-4 w-4" /> : null}
                      <span>
                        {isBusy
                          ? 'Opening Arena...'
                          : isActive
                          ? 'Continue Theme'
                          : 'Enter Theme Arena'}
                      </span>
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </main>
  );
}
