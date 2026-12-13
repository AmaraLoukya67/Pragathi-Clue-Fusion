import {
  AlertCircle,
  AlertOctagon,
  ArrowLeft,
  CheckCircle2,
  Save,
  Send,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import {
  THEME_META,
  type CsvImportStatus,
  type Difficulty,
  type EventSettings,
  type ThemeId,
  type ThemeSheetPayload,
} from '../types.ts';
import { apiRequest } from '../utils/api.ts';
import { soundFX } from '../utils/sound.ts';

interface QuizArenaPageProps {
  theme: ThemeId;
  initialSheet?: ThemeSheetPayload | null;
  settings: EventSettings | null;
  onSelectTheme: (theme: ThemeId) => void;
  onThemeCompleted: (allCompleted: boolean) => void;
  onBackToThemes: () => void;
  onTerminated: (reason: string) => void;
}

const THEME_ORDER: ThemeId[] = ['words-to-words', 'emojis-to-words', 'riddles-four-clues'];
const DIFFICULTIES: Difficulty[] = ['Easy', 'Moderate', 'Hard'];

export function QuizArenaPage({
  theme,
  initialSheet,
  settings,
  onSelectTheme,
  onThemeCompleted,
  onBackToThemes,
  onTerminated,
}: QuizArenaPageProps) {
  const [sheet, setSheet] = useState<ThemeSheetPayload | null>(
    initialSheet && initialSheet.theme === theme ? initialSheet : null
  );
  const [answers, setAnswers] = useState<Record<string, string>>(
    initialSheet && initialSheet.theme === theme ? initialSheet.answers : {}
  );
  const [difficultyFilter, setDifficultyFilter] = useState<'ALL' | Difficulty>('ALL');
  const [loading, setLoading] = useState<boolean>(
    !(initialSheet && initialSheet.theme === theme)
  );
  const [savingStatus, setSavingStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [terminatedReason, setTerminatedReason] = useState<string | null>(
    initialSheet?.status === 'terminated'
      ? initialSheet.violationReason || 'Tab switch or window exit detected.'
      : null
  );

  const answersRef = useRef<Record<string, string>>(answers);
  const themeRef = useRef<ThemeId>(theme);
  const sheetStatusRef = useRef<ThemeSheetPayload['status'] | null>(sheet?.status ?? null);
  const saveTimerRef = useRef<number | null>(null);
  const violationTriggeredRef = useRef(false);
  const refreshingRef = useRef(false);

  answersRef.current = answers;
  themeRef.current = theme;
  sheetStatusRef.current = sheet?.status ?? null;

  // Load theme questions & preserved answers whenever theme changes
  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setError(null);
      setCsvError(null);
      setDifficultyFilter('ALL');
      try {
        const res = await apiRequest<{
          sheet: ThemeSheetPayload;
          csvImportStatus?: CsvImportStatus;
        }>(`/api/quiz/theme-sheet?theme=${theme}`);
        if (!active) return;
        if (res.csvImportStatus && !res.csvImportStatus.ok) {
          setCsvError(
            res.csvImportStatus.error || 'Attached question sheet could not be accessed.'
          );
        }
        setSheet(res.sheet);
        setAnswers(res.sheet.answers || {});
        if (res.sheet.status === 'terminated') {
          setTerminatedReason(
            res.sheet.violationReason || 'Tab switch or window exit detected during active quiz.'
          );
        } else {
          setTerminatedReason(null);
        }
      } catch (err) {
        if (!active) return;
        const msg = err instanceof Error ? err.message : 'Unable to load questions.';
        setError(msg);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [theme]);

  // Strict Anti-Cheat Tab-Switch & Window Focus Loss Lock (active while theme is in_progress)
  useEffect(() => {
    if (!sheet || terminatedReason || sheet.status !== 'in_progress') return;

    const triggerViolation = (reason: string) => {
      if (violationTriggeredRef.current || refreshingRef.current) return;
      violationTriggeredRef.current = true;
      soundFX.error();
      setTerminatedReason(reason);

      fetch('/api/quiz/violation', {
        method: 'POST',
        credentials: 'include',
        keepalive: true,
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'ClueFusion',
        },
        body: JSON.stringify({ reason }),
      }).catch(() => {});

      onTerminated(reason);

      try {
        window.close();
      } catch {
        // Browsers block window.close() on user-opened tabs; screen remains locked
      }
    };

    const onBeforeUnload = () => {
      refreshingRef.current = true;
      // Best-effort keepalive draft flush on refresh
      if (sheetStatusRef.current === 'in_progress') {
        fetch('/api/quiz/save-answers', {
          method: 'POST',
          credentials: 'include',
          keepalive: true,
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'ClueFusion',
          },
          body: JSON.stringify({
            theme: themeRef.current,
            answers: answersRef.current,
          }),
        }).catch(() => {});
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        triggerViolation('Switched away from active quiz tab or minimized window.');
      }
    };

    let blurTimer: number | undefined;
    const onWindowBlur = () => {
      blurTimer = window.setTimeout(() => {
        if (!document.hasFocus() && !refreshingRef.current) {
          triggerViolation('Opened another tab, window, or application during active quiz.');
        }
      }, 250);
    };

    const onWindowFocus = () => {
      if (blurTimer) {
        window.clearTimeout(blurTimer);
      }
    };

    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('focus', onWindowFocus);

    return () => {
      if (blurTimer) window.clearTimeout(blurTimer);
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('focus', onWindowFocus);
    };
  }, [sheet, terminatedReason, onTerminated]);

  const persistDraftAnswers = async (
    targetTheme: ThemeId,
    payload: Record<string, string>,
    clearActive = false
  ) => {
    if (sheetStatusRef.current !== 'in_progress') return;
    setSavingStatus('saving');
    try {
      await apiRequest<{ saved: boolean; sheet: ThemeSheetPayload }>('/api/quiz/save-answers', {
        method: 'POST',
        body: JSON.stringify({
          theme: targetTheme,
          answers: payload,
          clearActive,
        }),
      });
      setSavingStatus('saved');
    } catch {
      setSavingStatus('error');
    }
  };

  const handleAnswerChange = (questionId: string, value: string) => {
    const next = { ...answersRef.current, [questionId]: value };
    answersRef.current = next;
    setAnswers(next);
    setSavingStatus('saving');
    if (error) setError(null);

    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      persistDraftAnswers(theme, answersRef.current, false);
    }, 350);
  };

  const flushSave = async (clearActive = false) => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    await persistDraftAnswers(theme, answersRef.current, clearActive);
  };

  const handleSwitchThemeTab = async (nextTheme: ThemeId) => {
    if (nextTheme === theme) return;
    soundFX.click();
    await flushSave(false);
    onSelectTheme(nextTheme);
  };

  const handleSaveAndBackToThemes = async () => {
    soundFX.click();
    await flushSave(true);
    onBackToThemes();
  };

  const handleSubmitTheme = async () => {
    if (!sheet || sheet.status !== 'in_progress' || submitting) return;
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiRequest<{
        submitted: boolean;
        sheet: ThemeSheetPayload;
        allCompleted: boolean;
      }>('/api/quiz/submit-theme', {
        method: 'POST',
        body: JSON.stringify({
          theme,
          answers: answersRef.current,
        }),
      });
      soundFX.submit();
      setSheet(res.sheet);
      onThemeCompleted(res.allCompleted);
    } catch (err) {
      soundFX.error();
      setError(err instanceof Error ? err.message : 'Unable to submit theme answers.');
    } finally {
      setSubmitting(false);
    }
  };

  if (terminatedReason) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6">
        <div className="glass-panel rounded-3xl border-rose-300 bg-white p-8 sm:p-10">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
            <AlertOctagon className="h-9 w-9" />
          </div>
          <h1 className="mt-5 font-display text-3xl font-extrabold text-slate-950">
            Test Closed &amp; Locked
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            Your CLUE FUSION session was automatically terminated because you left the quiz tab or
            opened another window during an active round.
          </p>
          <p className="mt-2 rounded-xl bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800">
            Recorded Event: {terminatedReason}
          </p>
          <p className="mt-4 text-xs text-slate-500">
            All previously typed answers remain saved. Contact a PATHUB faculty coordinator if you
            need assistance.
          </p>
          <button
            type="button"
            onClick={onBackToThemes}
            className="mt-6 rounded-xl bg-slate-900 px-6 py-3 text-sm font-bold text-white hover:bg-slate-800 cursor-pointer"
          >
            Exit to Dashboard
          </button>
        </div>
      </main>
    );
  }

  if (csvError || (error && !sheet)) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="glass-panel rounded-2xl border-rose-300 p-8 text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-rose-600" />
          <h1 className="mt-4 font-display text-2xl font-bold text-slate-950">
            Unable to Load Questions
          </h1>
          <p className="mt-2 text-sm text-rose-700">{csvError || error}</p>
          <button
            type="button"
            onClick={onBackToThemes}
            className="mt-6 rounded-xl bg-blue-700 px-6 py-3 text-sm font-bold text-white cursor-pointer"
          >
            Return to Themes
          </button>
        </div>
      </main>
    );
  }

  if (loading || !sheet) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <div className="space-y-4">
          <div className="glass-panel h-28 animate-pulse rounded-2xl p-6" />
          <div className="glass-panel h-64 animate-pulse rounded-2xl p-6" />
        </div>
      </main>
    );
  }

  const themeMeta = THEME_META[sheet.theme];
  const isFinalized = sheet.status === 'completed';
  const totalQuestions = sheet.questions.length;
  const answeredCount = sheet.questions.filter(
    (q) => (answers[q.id] ?? '').trim().length > 0
  ).length;
  const progressPct = Math.round((answeredCount / Math.max(1, totalQuestions)) * 100);

  const visibleDifficulties =
    difficultyFilter === 'ALL' ? DIFFICULTIES : ([difficultyFilter] as Difficulty[]);

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      {/* Strict Focus Warning Strip */}
      {!isFinalized && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900">
          <span className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-amber-700 shrink-0" />
            Strict Focus Active: Leaving this tab or opening a new tab closes and locks your test immediately.
          </span>
          <span className="font-mono text-[11px] text-amber-800">
            {savingStatus === 'saving'
              ? 'Saving answers...'
              : savingStatus === 'saved'
              ? 'All answers preserved'
              : savingStatus === 'error'
              ? 'Auto-save retry pending'
              : 'Answers auto-save as you type'}
          </span>
        </div>
      )}

      {/* Arena Header & Theme Switcher */}
      <section className="glass-panel rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-blue-700">
              <span>Theme 0{themeMeta.orderIndex}</span>
              <span aria-hidden="true">·</span>
              <span>{themeMeta.subtitle}</span>
              {isFinalized && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-700 font-bold">Submitted (Read-Only)</span>
                </>
              )}
            </div>
            <h1 className="mt-1 font-display text-2xl font-extrabold text-slate-950 sm:text-3xl">
              {themeMeta.title}
            </h1>
          </div>

          <button
            type="button"
            onClick={handleSaveAndBackToThemes}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:border-blue-500 hover:text-blue-700 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{isFinalized ? 'Back to Themes' : 'Save & Back to Themes'}</span>
          </button>
        </div>

        {/* Theme Switcher Tabs (Preserves Answers) */}
        {settings?.themeOrderMode !== 'fixed' && (
          <div className="mt-4 flex flex-wrap gap-2 border-t border-sky-100 pt-4">
            {THEME_ORDER.map((tId, idx) => {
              const active = tId === sheet.theme;
              return (
                <button
                  key={tId}
                  type="button"
                  onClick={() => handleSwitchThemeTab(tId)}
                  className={`rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-gradient-to-r from-blue-700 to-sky-600 text-white shadow-sm'
                      : 'border border-slate-200 bg-white text-slate-700 hover:border-blue-400 hover:text-blue-700'
                  }`}
                >
                  {idx + 1}. {THEME_META[tId].title}
                </button>
              );
            })}
          </div>
        )}

        {/* Progress & Difficulty Filter */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-sky-100 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            {(['ALL', 'Easy', 'Moderate', 'Hard'] as const).map((level) => {
              const count =
                level === 'ALL'
                  ? sheet.questions.length
                  : sheet.questions.filter((q) => q.difficulty === level).length;
              const active = difficultyFilter === level;
              return (
                <button
                  key={level}
                  type="button"
                  onClick={() => {
                    soundFX.click();
                    setDifficultyFilter(level);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-700 text-white'
                      : 'border border-slate-200 bg-sky-50/70 text-slate-700 hover:border-blue-400'
                  }`}
                >
                  {level === 'ALL' ? `All Questions (${count})` : `${level} (${count})`}
                </button>
              );
            })}
          </div>

          <div className="min-w-[200px] flex-1 max-w-xs">
            <div className="mb-1 flex justify-between text-[11px] font-semibold text-slate-600">
              <span>Answered Progress</span>
              <span className="font-mono text-blue-700">
                {answeredCount} / {totalQuestions} ({progressPct}%)
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-600 to-sky-500 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="mt-5 flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Questions Grouped by Exact CSV Difficulty Levels */}
      <div className="mt-6 space-y-8">
        {visibleDifficulties.map((difficulty) => {
          const groupQuestions = sheet.questions.filter((q) => q.difficulty === difficulty);
          if (groupQuestions.length === 0) return null;

          return (
            <section key={difficulty} className="space-y-4">
              <div className="flex items-center justify-between border-b border-sky-200 pb-2">
                <h2 className="font-display text-lg font-extrabold text-slate-900">
                  {difficulty} Level
                </h2>
                <span className="font-mono text-xs font-semibold text-blue-700">
                  Questions {groupQuestions[0].questionNumber}–
                  {groupQuestions[groupQuestions.length - 1].questionNumber}
                </span>
              </div>

              <div className="space-y-5">
                {groupQuestions.map((q) => (
                  <motion.article
                    key={q.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2 }}
                    className="glass-panel rounded-2xl p-6"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="font-display text-base font-extrabold text-blue-800 sm:text-lg">
                          Question {q.questionNumber}
                        </span>
                        <span className="text-xs font-semibold text-slate-500">·</span>
                        <span
                          className={`text-xs font-bold uppercase tracking-wider ${
                            q.difficulty === 'Easy'
                              ? 'text-emerald-700'
                              : q.difficulty === 'Moderate'
                              ? 'text-indigo-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {q.difficulty}
                        </span>
                      </div>
                      <span className="font-mono text-xs font-semibold text-slate-500">
                        {q.marks} pts
                      </span>
                    </div>

                    {/* Question Clues Display */}
                    {sheet.theme === 'words-to-words' && (
                      <div className="mt-4 space-y-3">
                        <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 font-display text-base font-bold text-slate-950 sm:text-lg">
                          {q.rawQuestion}
                        </div>
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                          {q.clues.map((word, idx) => (
                            <div
                              key={`${q.id}-c-${idx}`}
                              className="rounded-xl border border-sky-200/80 bg-white/80 px-3.5 py-2.5"
                            >
                              <div className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
                                Word 0{idx + 1}
                              </div>
                              <div className="mt-1 font-display text-sm font-bold text-slate-950 sm:text-base">
                                {word}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {sheet.theme === 'emojis-to-words' && (
                      <div className="mt-4 space-y-3">
                        <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 px-4 py-3 text-xl font-bold text-slate-950 sm:text-2xl">
                          {q.rawQuestion}
                        </div>
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                          {q.clues.map((emoji, idx) => (
                            <div
                              key={`${q.id}-e-${idx}`}
                              className="flex flex-col items-center justify-center rounded-xl border border-indigo-200/80 bg-white/85 px-3 py-3 text-center"
                            >
                              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                                Emoji 0{idx + 1}
                              </span>
                              <span className="mt-1 text-3xl leading-none" role="img" aria-label={`Emoji clue ${idx + 1}`}>
                                {emoji}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {sheet.theme === 'riddles-four-clues' && (
                      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {q.clues.map((line, idx) => (
                          <div
                            key={`${q.id}-r-${idx}`}
                            className="rounded-xl border border-sky-200/80 bg-white/85 px-4 py-3"
                          >
                            <div className="flex items-center justify-between text-[11px] font-bold text-blue-700">
                              <span>Clue 0{idx + 1}</span>
                              <span className="font-mono text-slate-400">#{idx + 1}/4</span>
                            </div>
                            <p className="mt-1.5 text-sm font-semibold leading-relaxed text-slate-900">
                              {line}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Manual Editable Answer Field in Exact Requested Format */}
                    <div className="mt-5 flex flex-wrap items-baseline gap-3 border-t border-sky-100 pt-4">
                      <label
                        htmlFor={`answer-${q.id}`}
                        className="font-mono text-sm font-bold text-slate-900 shrink-0"
                      >
                        Answer:
                      </label>
                      <input
                        id={`answer-${q.id}`}
                        type="text"
                        disabled={isFinalized}
                        value={answers[q.id] ?? ''}
                        onChange={(e) => handleAnswerChange(q.id, e.target.value)}
                        onBlur={() => flushSave(false)}
                        placeholder="________________________________"
                        aria-label={`Answer for Question ${q.questionNumber}`}
                        className="min-w-[220px] flex-1 border-0 border-b-2 border-slate-500 bg-transparent px-1 py-1 font-mono text-base font-semibold text-slate-950 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none disabled:cursor-not-allowed disabled:opacity-75"
                      />
                    </div>
                  </motion.article>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      {/* Bottom Save & Submit Bar */}
      <section className="mt-8 glass-panel rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            {isFinalized ? (
              <>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>
                  This theme has been submitted. Your answers ({answeredCount}/{totalQuestions}) are
                  saved.
                </span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4 text-blue-700" />
                <span>
                  {answeredCount} of {totalQuestions} questions answered in {themeMeta.title}. Your
                  answers are preserved automatically when navigating between pages.
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleSaveAndBackToThemes}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:border-blue-500 hover:text-blue-700 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              <span>{isFinalized ? 'Return to Themes' : 'Save & Switch Theme'}</span>
            </button>

            {!isFinalized && (
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmitTheme}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 via-sky-600 to-indigo-700 px-6 py-3 text-sm font-bold text-white shadow-md hover:brightness-110 disabled:opacity-50 cursor-pointer"
              >
                <Send className="h-4 w-4" />
                <span>{submitting ? 'Submitting...' : 'Submit Theme Answers'}</span>
              </button>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
