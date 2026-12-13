import {
  AlertCircle,
  CheckCircle2,
  Database,
  Download,
  Edit3,
  FileUp,
  Lock,
  Pause,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Square,
  Trash2,
  Unlock,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  BRANCH_OPTIONS,
  THEME_META,
  type AdminOverviewPayload,
  type AdminPublic,
  type AppMode,
  type CompetitionStatus,
  type Difficulty,
  type QuestionAdmin,
  type SubmissionReviewItem,
  type ThemeId,
} from '../types.ts';
import { apiRequest } from '../utils/api.ts';
import { soundFX } from '../utils/sound.ts';

interface AdminPortalPageProps {
  initialAdmin: AdminPublic | null;
  onAdminAuthenticated: (admin: AdminPublic) => void;
}

type AdminTab = 'overview' | 'leaderboard' | 'questions' | 'review' | 'setup';

export function AdminPortalPage({
  initialAdmin,
  onAdminAuthenticated,
}: AdminPortalPageProps) {
  const [admin, setAdmin] = useState<AdminPublic | null>(initialAdmin);
  const [authStatus, setAuthStatus] = useState<{
    configuredByEnv: boolean;
    hasClaimedAdmin: boolean;
  } | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [adminMode, setAdminMode] = useState<AppMode>('live');
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<AdminOverviewPayload | null>(null);
  const [questions, setQuestions] = useState<QuestionAdmin[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionReviewItem[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [themeFilter, setThemeFilter] = useState<string>('ALL');
  const [diffFilter, setDiffFilter] = useState<string>('ALL');

  const [editingQuestion, setEditingQuestion] = useState<QuestionAdmin | null>(null);
  const [showQModal, setShowQModal] = useState(false);
  const [qTheme, setQTheme] = useState<ThemeId>('words-to-words');
  const [qDiff, setQDiff] = useState<Difficulty>('Easy');
  const [qTopic, setQTopic] = useState('');
  const [qClues, setQClues] = useState<[string, string, string, string]>(['', '', '', '']);
  const [qAnswer, setQAnswer] = useState('');
  const [qAccepted, setQAccepted] = useState('');
  const [qMarks, setQMarks] = useState<number>(10);
  const [qTime, setQTime] = useState<number>(45);

  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkJson, setBulkJson] = useState('');

  const [overrideTarget, setOverrideTarget] = useState<SubmissionReviewItem | null>(null);
  const [overrideMarks, setOverrideMarks] = useState<number>(0);
  const [overrideCorrect, setOverrideCorrect] = useState<boolean>(true);
  const [overrideNote, setOverrideNote] = useState('');

  useEffect(() => {
    (async () => {
      setAuthLoading(true);
      try {
        const res = await apiRequest<{
          configuredByEnv: boolean;
          hasClaimedAdmin: boolean;
          authenticated: boolean;
          admin: AdminPublic | null;
        }>('/api/admin/auth-status');
        setAuthStatus({
          configuredByEnv: res.configuredByEnv,
          hasClaimedAdmin: res.hasClaimedAdmin,
        });
        if (res.authenticated && res.admin) {
          setAdmin(res.admin);
          onAdminAuthenticated(res.admin);
        }
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Unable to check admin status.');
      } finally {
        setAuthLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadDashboardData = async (modeToLoad: AppMode) => {
    setLoadingData(true);
    setActionErr(null);
    try {
      const [ov, qs, subs] = await Promise.all([
        apiRequest<AdminOverviewPayload>(`/api/admin/overview?mode=${modeToLoad}`),
        apiRequest<{ questions: QuestionAdmin[] }>(`/api/admin/questions?mode=${modeToLoad}`),
        apiRequest<{ submissions: SubmissionReviewItem[] }>(
          `/api/admin/submissions?mode=${modeToLoad}`
        ),
      ]);
      setOverview(ov);
      setQuestions(qs.questions);
      setSubmissions(subs.submissions);
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Failed to load admin data.');
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    if (admin) {
      loadDashboardData(adminMode);
    }
  }, [admin, adminMode]);

  const handleAdminLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      const res = await apiRequest<{ admin: AdminPublic }>('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({
          email: loginEmail,
          password: loginPassword,
        }),
      });
      soundFX.submit();
      setAdmin(res.admin);
      onAdminAuthenticated(res.admin);
    } catch (err) {
      soundFX.error();
      setAuthError(err instanceof Error ? err.message : 'Invalid credentials.');
    }
  };

  const updateSetting = async (patch: Record<string, unknown>, message: string) => {
    setActionErr(null);
    setActionMsg(null);
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({ mode: adminMode, ...patch }),
      });
      soundFX.submit();
      setActionMsg(message);
      await loadDashboardData(adminMode);
    } catch (err) {
      soundFX.error();
      setActionErr(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleUnlockStudent = async (studentId: string) => {
    setActionErr(null);
    setActionMsg(null);
    try {
      await apiRequest(`/api/admin/students/${studentId}/reset-violation`, {
        method: 'POST',
        body: JSON.stringify({ mode: adminMode }),
      });
      soundFX.submit();
      setActionMsg('Student violation lock cleared.');
      await loadDashboardData(adminMode);
    } catch (err) {
      soundFX.error();
      setActionErr(err instanceof Error ? err.message : 'Unable to clear lock.');
    }
  };

  const openCreateQuestion = () => {
    setEditingQuestion(null);
    setQTheme('words-to-words');
    setQDiff('Easy');
    setQTopic('');
    setQClues(['', '', '', '']);
    setQAnswer('');
    setQAccepted('');
    setQMarks(10);
    setQTime(45);
    setShowQModal(true);
  };

  const openEditQuestion = (q: QuestionAdmin) => {
    setEditingQuestion(q);
    setQTheme(q.theme);
    setQDiff(q.difficulty);
    setQTopic(q.topic);
    setQClues([...q.clues] as [string, string, string, string]);
    setQAnswer(q.correctAnswer);
    setQAccepted(q.acceptedAnswers.join(', '));
    setQMarks(q.marks);
    setQTime(q.timeLimitSeconds);
    setShowQModal(true);
  };

  const saveQuestion = async (e: FormEvent) => {
    e.preventDefault();
    setActionErr(null);
    const payload = {
      mode: adminMode,
      theme: qTheme,
      difficulty: qDiff,
      topic: qTopic || 'Technical',
      clues: qClues,
      correctAnswer: qAnswer,
      acceptedAnswers: qAccepted
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      marks: Number(qMarks),
      timeLimitSeconds: Number(qTime),
    };
    try {
      if (editingQuestion) {
        await apiRequest(`/api/admin/questions/${editingQuestion.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setActionMsg('Question updated.');
      } else {
        await apiRequest('/api/admin/questions', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setActionMsg('New question added to bank.');
      }
      soundFX.submit();
      setShowQModal(false);
      await loadDashboardData(adminMode);
    } catch (err) {
      soundFX.error();
      setActionErr(err instanceof Error ? err.message : 'Failed to save question.');
    }
  };

  const deleteQuestion = async (id: string) => {
    try {
      await apiRequest(`/api/admin/questions/${id}?mode=${adminMode}`, {
        method: 'DELETE',
      });
      soundFX.click();
      setActionMsg('Question removed.');
      await loadDashboardData(adminMode);
    } catch (err) {
      soundFX.error();
      setActionErr(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleBulkImport = async (e: FormEvent) => {
    e.preventDefault();
    setActionErr(null);
    try {
      const parsed = JSON.parse(bulkJson);
      if (!Array.isArray(parsed)) {
        throw new Error('JSON must be an array of question objects.');
      }
      const res = await apiRequest<{ importedCount: number }>('/api/admin/questions/bulk', {
        method: 'POST',
        body: JSON.stringify({ mode: adminMode, questions: parsed }),
      });
      soundFX.submit();
      setShowBulkModal(false);
      setBulkJson('');
      setActionMsg(`Imported ${res.importedCount} questions successfully.`);
      await loadDashboardData(adminMode);
    } catch (err) {
      soundFX.error();
      setActionErr(err instanceof Error ? err.message : 'Bulk import failed.');
    }
  };

  const handleOverrideSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!overrideTarget) return;
    try {
      await apiRequest(`/api/admin/submissions/${overrideTarget.id}/override`, {
        method: 'PATCH',
        body: JSON.stringify({
          mode: adminMode,
          marksAwarded: Number(overrideMarks),
          isCorrect: overrideCorrect,
          overrideNote,
        }),
      });
      soundFX.submit();
      setOverrideTarget(null);
      setActionMsg('Marks updated and rankings recalculated.');
      await loadDashboardData(adminMode);
    } catch (err) {
      soundFX.error();
      setActionErr(err instanceof Error ? err.message : 'Override failed.');
    }
  };

  const handleExportCsv = async () => {
    try {
      const csv = await apiRequest<string>(`/api/admin/export-csv?mode=${adminMode}`);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `clue-fusion-strides-2k27-${adminMode}-results.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      soundFX.submit();
    } catch (err) {
      soundFX.error();
      setActionErr(err instanceof Error ? err.message : 'CSV export failed.');
    }
  };

  const handleResetDemo = async () => {
    try {
      await apiRequest('/api/admin/demo/reset', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      soundFX.submit();
      setActionMsg('Demonstration Mode data reset to sample records.');
      await loadDashboardData('demo');
    } catch (err) {
      soundFX.error();
      setActionErr(err instanceof Error ? err.message : 'Reset failed.');
    }
  };

  if (authLoading) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-12">
        <div className="glass-panel h-64 animate-pulse rounded-2xl p-8" />
      </main>
    );
  }

  if (!admin) {
    const showClaimedEmail = Boolean(
      authStatus && !authStatus.configuredByEnv && authStatus.hasClaimedAdmin
    );

    return (
      <main className="mx-auto max-w-lg px-4 py-12 sm:px-6">
        <div className="glass-panel rounded-2xl p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold tracking-wider text-indigo-700 uppercase">
                Role-Based Organizer Portal
              </p>
              <h1 className="font-display text-2xl font-extrabold text-slate-950">
                Admin Portal Sign In
              </h1>
            </div>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-slate-600">
            Sign in to access competition controls, question banks, answer review, and verified
            results.
          </p>

          {authError && (
            <div
              role="alert"
              className="mt-4 flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={handleAdminLogin} className="mt-6 space-y-4">
            {showClaimedEmail && (
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  Organizer Email
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="coordinator@pragati.edu"
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-950 focus:border-blue-600 focus:outline-none"
                />
              </div>
            )}
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                Admin Passcode
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter admin passcode"
                  className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-4 text-sm text-slate-950 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-gradient-to-r from-blue-700 to-indigo-700 py-3.5 text-sm font-bold text-white shadow-md hover:brightness-110 cursor-pointer"
            >
              Unlock Admin Portal
            </button>
          </form>
        </div>
      </main>
    );
  }

  const filteredLeaderboard = (overview?.leaderboard || []).filter((row) => {
    const matchesBranch = branchFilter === 'ALL' || row.branch === branchFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q || row.fullName.toLowerCase().includes(q) || row.rollNumber.toLowerCase().includes(q);
    return matchesBranch && matchesQuery;
  });

  const filteredQuestions = questions.filter((q) => {
    const matchesTheme = themeFilter === 'ALL' || q.theme === themeFilter;
    const matchesDiff = diffFilter === 'ALL' || q.difficulty === diffFilter;
    return matchesTheme && matchesDiff;
  });

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-sky-200 pb-6">
        <div>
          <p className="text-xs font-bold tracking-[0.16em] text-indigo-700 uppercase">
            Organizer Command Center · {admin.name}
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold text-slate-950">
            CLUE FUSION Admin Dashboard
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-xl border border-sky-200 bg-sky-50 p-1">
            <button
              type="button"
              onClick={() => setAdminMode('live')}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                adminMode === 'live'
                  ? 'bg-blue-700 text-white'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              Live Competition DB
            </button>
            <button
              type="button"
              onClick={() => setAdminMode('demo')}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                adminMode === 'demo'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              Demo Sandbox DB
            </button>
          </div>

          {adminMode === 'demo' && (
            <button
              type="button"
              onClick={handleResetDemo}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Reset Demo Data</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => loadDashboardData(adminMode)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-blue-500 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        {(
          [
            ['overview', 'Overview & Controls'],
            ['leaderboard', 'Leaderboard & CSV Export'],
            ['questions', 'Question Bank'],
            ['review', 'Answer Review & Overrides'],
            ['setup', 'Evaluation & Setup Guide'],
          ] as [AdminTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              soundFX.click();
              setActiveTab(id);
            }}
            className={`rounded-xl px-4 py-2.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === id
                ? 'bg-gradient-to-r from-blue-700 to-sky-600 text-white font-bold shadow-sm'
                : 'border border-slate-200 bg-white text-slate-700 hover:text-slate-950'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {actionMsg && (
        <div className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{actionMsg}</span>
        </div>
      )}

      {actionErr && (
        <div className="mb-5 flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
          <span>{actionErr}</span>
        </div>
      )}

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && overview && (
        <div className="space-y-6">
          {!overview.csvImportStatus.ok ? (
            <div className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 text-rose-600 shrink-0" />
              <span>
                <strong>CSV Question Sheet Error:</strong> {overview.csvImportStatus.error}
              </span>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                CSV Question Bank Verified: {overview.csvImportStatus.totalQuestions}/45 Questions
                Imported (15 Words to Words · 15 Emojis to Words · 15 Riddles with Four Clues)
              </span>
            </div>
          )}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
            <div className="glass-panel rounded-2xl p-5">
              <div className="text-xs text-slate-500">Registered Students</div>
              <div className="mt-1 font-mono text-3xl font-bold text-slate-950">
                {overview.kpis.totalRegistered}
              </div>
            </div>
            <div className="glass-panel rounded-2xl p-5">
              <div className="text-xs text-slate-500">Active Now</div>
              <div className="mt-1 font-mono text-3xl font-bold text-blue-700">
                {overview.kpis.activeParticipants}
              </div>
            </div>
            <div className="glass-panel rounded-2xl p-5">
              <div className="text-xs text-slate-500">Completed Quizzes</div>
              <div className="mt-1 font-mono text-3xl font-bold text-emerald-700">
                {overview.kpis.completedQuizzes}
              </div>
            </div>
            <div className="glass-panel rounded-2xl p-5">
              <div className="text-xs text-slate-500">Tab-Lock Violations</div>
              <div className="mt-1 font-mono text-3xl font-bold text-rose-600">
                {overview.kpis.terminatedCount}
              </div>
            </div>
            <div className="glass-panel rounded-2xl p-5">
              <div className="text-xs text-slate-500">Question Bank</div>
              <div className="mt-1 font-mono text-3xl font-bold text-indigo-700">
                {overview.kpis.totalQuestions}
              </div>
            </div>
            <div className="glass-panel rounded-2xl p-5">
              <div className="text-xs text-slate-500">Average Score</div>
              <div className="mt-1 font-mono text-3xl font-bold text-amber-600">
                {overview.kpis.averageScore}
              </div>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-6">
            <h2 className="font-display text-lg font-bold text-slate-950">
              Competition Controls ({adminMode === 'demo' ? 'Demo Sandbox' : 'Live Event'})
            </h2>
            <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div>
                <p className="text-xs font-semibold text-slate-500">Arena Execution State</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(
                    [
                      ['not_started', 'Standby', Square],
                      ['active', 'Start / Active', Play],
                      ['paused', 'Pause Arena', Pause],
                      ['ended', 'End Competition', Square],
                    ] as [CompetitionStatus, string, typeof Play][]
                  ).map(([status, label, Icon]) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() =>
                        updateSetting({ competitionStatus: status }, `Arena status set to ${label}.`)
                      }
                      className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer ${
                        overview.settings.competitionStatus === status
                          ? 'bg-blue-700 text-white font-bold shadow-sm'
                          : 'border border-slate-300 bg-white text-slate-700 hover:text-slate-950'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold text-slate-500">Theme Selection Order</p>
                  <button
                    type="button"
                    onClick={() =>
                      updateSetting(
                        {
                          themeOrderMode:
                            overview.settings.themeOrderMode === 'free' ? 'fixed' : 'free',
                        },
                        'Theme order policy updated.'
                      )
                    }
                    className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-blue-700 hover:border-blue-500 cursor-pointer"
                  >
                    {overview.settings.themeOrderMode === 'free' ? 'Free Selection' : 'Fixed Order'}
                  </button>
                </div>

                <div>
                  <p className="text-xs font-semibold text-slate-500">Result Visibility</p>
                  <button
                    type="button"
                    onClick={() =>
                      updateSetting(
                        { resultsPublished: !overview.settings.resultsPublished },
                        overview.settings.resultsPublished
                          ? 'Results hidden from students.'
                          : 'Official results published to students!'
                      )
                    }
                    className={`mt-2 w-full rounded-xl px-3 py-2.5 text-xs font-bold cursor-pointer ${
                      overview.settings.resultsPublished
                        ? 'bg-emerald-50 border border-emerald-400 text-emerald-800'
                        : 'bg-amber-50 border border-amber-400 text-amber-800'
                    }`}
                  >
                    {overview.settings.resultsPublished ? 'Results Published' : 'Publish Results'}
                  </button>
                </div>

                <div>
                  <p className="text-xs font-semibold text-slate-500">Time Tie-Breaker</p>
                  <button
                    type="button"
                    onClick={() =>
                      updateSetting(
                        { tieBreakerByTime: !overview.settings.tieBreakerByTime },
                        'Tie-breaker rule updated.'
                      )
                    }
                    className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-indigo-700 hover:border-indigo-500 cursor-pointer"
                  >
                    {overview.settings.tieBreakerByTime ? 'Enabled (Fastest Wins)' : 'Disabled'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="glass-panel rounded-2xl p-6 lg:col-span-7">
              <h2 className="font-display text-lg font-bold text-slate-950">
                Branch-Wise Performance
              </h2>
              <div className="mt-4 space-y-3">
                {overview.branchPerformance.map((b) => (
                  <div key={b.branch} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800">{b.branch}</span>
                      <span className="font-mono text-slate-600">
                        {b.registeredCount} reg · {b.completedCount} done · Avg{' '}
                        <strong className="text-blue-700">{b.averageScore}</strong> · Top{' '}
                        {b.highestScore}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-blue-700 to-sky-500"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round(
                              (b.averageScore / Math.max(1, overview.kpis.maxPossibleScore || 900)) *
                                100
                            )
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-6 lg:col-span-5">
              <h2 className="font-display text-lg font-bold text-slate-950">
                Theme-Wise Performance
              </h2>
              <div className="mt-4 space-y-4">
                {overview.themePerformance.map((t) => (
                  <div
                    key={t.theme}
                    className="rounded-xl border border-sky-200 bg-sky-50/50 p-4"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-sm font-bold text-slate-950">
                        {t.title}
                      </span>
                      <span className="font-mono text-xs font-bold text-blue-700">
                        {t.accuracyPercent}% accuracy
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs text-slate-600">
                      <span>Attempts: {t.attemptsCount}</span>
                      <span className="font-mono">Avg Score: {t.averageScore} pts</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: LEADERBOARD & CSV EXPORT */}
      {activeTab === 'leaderboard' && overview && (
        <div className="glass-panel rounded-2xl p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search student or roll number..."
                className="w-64 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none"
              />
              <select
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="ALL">All Branches</option>
                {BRANCH_OPTIONS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-sky-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:brightness-110 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>Download CSV Results (Google Sheets Ready)</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-sky-200 text-xs text-slate-500">
                  <th className="py-3 pr-4">Rank</th>
                  <th className="py-3 pr-4">Roll No</th>
                  <th className="py-3 pr-4">Name</th>
                  <th className="py-3 pr-4">Branch · Sec</th>
                  <th className="py-3 pr-4">Contact</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 pr-4 text-right">Score</th>
                  <th className="py-3 pr-4 text-right">Correct</th>
                  <th className="py-3 text-right">Time / Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredLeaderboard.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-slate-500">
                      No participants match the selected filter yet.
                    </td>
                  </tr>
                ) : (
                  filteredLeaderboard.map((row) => (
                    <tr key={row.studentId} className="hover:bg-sky-50/50">
                      <td className="py-3 pr-4 font-mono font-bold text-blue-700">#{row.rank}</td>
                      <td className="py-3 pr-4 font-mono text-xs text-slate-700">
                        {row.rollNumber}
                      </td>
                      <td className="py-3 pr-4 font-semibold text-slate-900">{row.fullName}</td>
                      <td className="py-3 pr-4 text-xs text-slate-700">
                        {row.customBranch ? `${row.branch} (${row.customBranch})` : row.branch} ·{' '}
                        {row.section}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-slate-600">
                        {row.contactNumber}
                      </td>
                      <td className="py-3 pr-4 text-xs capitalize">
                        {row.disqualified ? (
                          <span className="font-semibold text-rose-600">Terminated (Tab Lock)</span>
                        ) : (
                          <span className="text-slate-700">{row.status.replace('_', ' ')}</span>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono font-bold text-slate-950">
                        {row.totalScore}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono text-emerald-700">
                        {row.correctCount}/{row.totalAnswered}
                      </td>
                      <td className="py-3 text-right font-mono text-slate-600">
                        {row.disqualified ? (
                          <button
                            type="button"
                            onClick={() => handleUnlockStudent(row.studentId)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1 text-xs font-sans font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                          >
                            <Unlock className="h-3 w-3" />
                            Unlock
                          </button>
                        ) : (
                          `${(row.completionTimeMs / 1000).toFixed(1)}s`
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: QUESTION BANK */}
      {activeTab === 'questions' && (
        <div className="space-y-4">
          <div className="glass-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={themeFilter}
                onChange={(e) => setThemeFilter(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900"
              >
                <option value="ALL">All Themes</option>
                {Object.values(THEME_META).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
              <select
                value={diffFilter}
                onChange={(e) => setDiffFilter(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900"
              >
                <option value="ALL">All Difficulties</option>
                <option value="Easy">Easy (10 pts)</option>
                <option value="Moderate">Moderate (20 pts)</option>
                <option value="Hard">Hard (30 pts)</option>
              </select>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowBulkModal(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:border-blue-500 cursor-pointer"
              >
                <FileUp className="h-4 w-4" />
                <span>Bulk Import JSON</span>
              </button>
              <button
                type="button"
                onClick={openCreateQuestion}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-sky-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:brightness-110 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Add Question</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredQuestions.map((q) => (
              <div key={q.id} className="glass-panel rounded-2xl p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="text-xs text-slate-500">
                    <span className="font-mono font-bold text-slate-900">
                      Q#{q.questionNumber}
                    </span>{' '}
                    · <span className="font-bold text-blue-700">{THEME_META[q.theme].title}</span> ·{' '}
                    {q.difficulty}
                    {q.topic ? ` · ${q.topic}` : ''} ·{' '}
                    <span className="font-mono font-semibold text-indigo-700">{q.marks} pts</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditQuestion(q)}
                      aria-label="Edit question"
                      className="rounded-lg border border-slate-300 p-1.5 text-slate-600 hover:border-blue-500 hover:text-blue-700 cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteQuestion(q.id)}
                      aria-label="Delete question"
                      className="rounded-lg border border-slate-300 p-1.5 text-slate-600 hover:border-rose-500 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-800">
                  {q.clues.map((c, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-sky-200 bg-sky-50/50 px-3 py-2"
                    >
                      <span className="text-slate-400">#{idx + 1} </span>
                      {c}
                    </div>
                  ))}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-sky-100 pt-3 text-xs">
                  <span className={q.correctAnswer ? 'text-emerald-700' : 'text-amber-700'}>
                    Answer:{' '}
                    <strong>{q.correctAnswer || 'Pending Key (Manual Review)'}</strong>
                  </span>
                  {q.acceptedAnswers.length > 0 && (
                    <span className="text-slate-500">
                      Accepted: {q.acceptedAnswers.join(', ')}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: MANUAL ANSWER REVIEW */}
      {activeTab === 'review' && (
        <div className="glass-panel rounded-2xl p-6">
          <h2 className="font-display text-lg font-bold text-slate-950">
            Manual Submission Review &amp; Marks Override
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            All student answers are evaluated automatically by the server upon submission. Review
            any answer below and adjust marks if warranted.
          </p>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-sky-200 text-xs text-slate-500">
                  <th className="py-3 pr-4">Student</th>
                  <th className="py-3 pr-4">Question / Topic</th>
                  <th className="py-3 pr-4">Submitted</th>
                  <th className="py-3 pr-4">Expected</th>
                  <th className="py-3 pr-4 text-right">Marks</th>
                  <th className="py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {submissions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      No submissions recorded yet.
                    </td>
                  </tr>
                ) : (
                  submissions.slice(0, 80).map((sub) => (
                    <tr key={sub.id} className="hover:bg-sky-50/50">
                      <td className="py-3 pr-4">
                        <div className="font-semibold text-slate-900">{sub.studentName}</div>
                        <div className="font-mono text-xs text-slate-500">
                          {sub.rollNumber} · {sub.branch} ({sub.section})
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-700">
                        <div>{THEME_META[sub.theme].title}</div>
                        <div className="text-slate-500">
                          Q#{sub.questionNumber} · {sub.difficulty}
                          {sub.topic ? ` · ${sub.topic}` : ''}
                        </div>
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs">
                        {sub.skipped ? (
                          <span className="text-slate-400">[Skipped]</span>
                        ) : sub.timedOut && !sub.submittedAnswer ? (
                          <span className="text-amber-700">[Timed Out]</span>
                        ) : (
                          <span
                            className={
                              sub.isCorrect ? 'font-semibold text-emerald-700' : 'text-rose-700'
                            }
                          >
                            {sub.submittedAnswer}
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs font-semibold text-blue-700">
                        {sub.correctAnswer}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono font-bold text-slate-950">
                        {sub.marksAwarded}/{sub.maxMarks}
                        {sub.overriddenByAdmin && (
                          <div className="text-[10px] font-normal text-indigo-600">Overridden</div>
                        )}
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setOverrideTarget(sub);
                            setOverrideMarks(sub.marksAwarded);
                            setOverrideCorrect(sub.isCorrect);
                            setOverrideNote(sub.overrideNote || '');
                          }}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-500 cursor-pointer"
                        >
                          Adjust
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: EVALUATION & SETUP GUIDE */}
      {activeTab === 'setup' && (
        <div className="glass-panel rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-3 rounded-xl border border-sky-300 bg-sky-50 p-4">
            <Database className="mt-0.5 h-5 w-5 text-blue-700 shrink-0" />
            <div className="text-sm text-slate-800">
              <strong>How Answers Are Evaluated (No Google Drive Required):</strong> Every submitted
              answer is automatically normalized and evaluated on the server against your Question
              Bank in real time. You can inspect all results in the{' '}
              <strong>Leaderboard &amp; CSV Export</strong> tab, adjust marks in{' '}
              <strong>Answer Review</strong>, and download a CSV file to open directly in Google
              Sheets or upload to Google Drive.
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="font-display text-base font-bold text-slate-950">
                1. Optional Google Drive / Sheets Workflow
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                You do <strong>not</strong> need to link Google Drive to grade answers. However, if
                you want a backup in Google Drive:
              </p>
              <ul className="mt-3 space-y-1.5 text-xs text-slate-600">
                <li>1. Click <strong>Download CSV Results</strong> in the Leaderboard tab.</li>
                <li>2. Open Google Drive → New → File Upload (or open directly in Google Sheets).</li>
                <li>
                  3. If you want automatic one-click Google Drive / Sheets sync inside this Admin
                  Portal, ask to enable Google Workspace OAuth (you will just click “Allow” in the
                  Google sign-in popup).
                </li>
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="font-display text-base font-bold text-slate-950">
                2. Environment &amp; Production Deployment
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                Set these environment variables before hosting live (see{' '}
                <code>docs/FIREBASE_SETUP.md</code> and <code>firestore.rules.template</code> for
                optional Firebase integration):
              </p>
              <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-xs text-sky-300">
{`ADMIN_PASSCODE=<strong-organizer-secret>
NODE_ENV=production
npm run build && npm start`}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* Add/Edit Question Modal */}
      {showQModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="glass-panel max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6">
            <h2 className="font-display text-xl font-bold text-slate-950">
              {editingQuestion ? 'Edit Question' : 'Add New Question'}
            </h2>
            <form onSubmit={saveQuestion} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Theme</label>
                  <select
                    value={qTheme}
                    onChange={(e) => setQTheme(e.target.value as ThemeId)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
                  >
                    {Object.values(THEME_META).map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Difficulty</label>
                  <select
                    value={qDiff}
                    onChange={(e) => {
                      const d = e.target.value as Difficulty;
                      setQDiff(d);
                      setQMarks(d === 'Easy' ? 10 : d === 'Moderate' ? 20 : 30);
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
                  >
                    <option value="Easy">Easy</option>
                    <option value="Moderate">Moderate</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Topic</label>
                  <input
                    type="text"
                    value={qTopic}
                    onChange={(e) => setQTopic(e.target.value)}
                    placeholder="e.g., DSA / Python"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {qClues.map((clueVal, idx) => (
                  <div key={idx}>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Clue {idx + 1}
                    </label>
                    <input
                      type="text"
                      required
                      value={clueVal}
                      onChange={(e) => {
                        const next = [...qClues] as [string, string, string, string];
                        next[idx] = e.target.value;
                        setQClues(next);
                      }}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
                    />
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Correct Answer
                  </label>
                  <input
                    type="text"
                    required={!editingQuestion}
                    value={qAnswer}
                    onChange={(e) => setQAnswer(e.target.value)}
                    placeholder="Enter official answer key"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Accepted Alternatives (comma separated)
                  </label>
                  <input
                    type="text"
                    value={qAccepted}
                    onChange={(e) => setQAccepted(e.target.value)}
                    placeholder="e.g., hash map, hashmap"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Marks</label>
                  <input
                    type="number"
                    min={0}
                    value={qMarks}
                    onChange={(e) => setQMarks(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-mono text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Time Limit (seconds)
                  </label>
                  <input
                    type="number"
                    min={15}
                    value={qTime}
                    onChange={(e) => setQTime(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-mono text-sm text-slate-900"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowQModal(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-gradient-to-r from-blue-700 to-sky-600 px-5 py-2.5 text-xs font-bold text-white cursor-pointer"
                >
                  Save Question
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Import Modal */}
      {showBulkModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="glass-panel w-full max-w-2xl rounded-2xl bg-white p-6">
            <h2 className="font-display text-xl font-bold text-slate-950">
              Bulk Import Questions (JSON)
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Provide a JSON array where each item has <code>theme</code>, <code>difficulty</code>,{' '}
              <code>clues</code> (4 strings), and <code>correctAnswer</code>.
            </p>
            <form onSubmit={handleBulkImport} className="mt-4 space-y-4">
              <textarea
                rows={8}
                required
                value={bulkJson}
                onChange={(e) => setBulkJson(e.target.value)}
                placeholder={`[\n  {\n    "theme": "words-to-words",\n    "difficulty": "Easy",\n    "topic": "Python",\n    "clues": ["Tuple", "Immutable", "Parentheses", "Fixed"],\n    "correctAnswer": "Tuple"\n  }\n]`}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowBulkModal(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-gradient-to-r from-blue-700 to-sky-600 px-5 py-2.5 text-xs font-bold text-white cursor-pointer"
                >
                  Import Array
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Override Marks Modal */}
      {overrideTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="glass-panel w-full max-w-md rounded-2xl bg-white p-6">
            <h2 className="font-display text-lg font-bold text-slate-950">
              Override Submission Marks
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              {overrideTarget.studentName} ({overrideTarget.rollNumber}) · Expected:{' '}
              <strong className="text-blue-700">{overrideTarget.correctAnswer}</strong>
            </p>
            <form onSubmit={handleOverrideSubmit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Awarded Marks (Default max: {overrideTarget.maxMarks})
                </label>
                <input
                  type="number"
                  min={0}
                  max={overrideTarget.maxMarks * 2}
                  value={overrideMarks}
                  onChange={(e) => setOverrideMarks(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-mono text-sm text-slate-900"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-800">
                <input
                  type="checkbox"
                  checked={overrideCorrect}
                  onChange={(e) => setOverrideCorrect(e.target.checked)}
                />
                <span>Count as Correct Answer</span>
              </label>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Organizer Note</label>
                <input
                  type="text"
                  value={overrideNote}
                  onChange={(e) => setOverrideNote(e.target.value)}
                  placeholder="e.g., Accepted valid synonym"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
                />
              </div>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setOverrideTarget(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-blue-700 px-5 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  Save Override
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
