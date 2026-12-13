import {
  AlertCircle,
  ArrowRight,
  Phone,
  Sparkles,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useState, type FormEvent } from 'react';
import {
  BRANCH_OPTIONS,
  type ActiveQuizState,
  type AppMode,
  type BranchOption,
  type EventSettings,
  type StudentPublic,
} from '../types.ts';
import { apiRequest } from '../utils/api.ts';
import { soundFX } from '../utils/sound.ts';

interface AuthPageProps {
  mode: AppMode;
  settings: EventSettings | null;
  onSelectMode: (mode: AppMode) => void;
  onAuthenticated: (payload: {
    student: StudentPublic;
    mode: AppMode;
    activeQuiz?: ActiveQuizState | null;
  }) => void;
}

export function AuthPage({ mode, onSelectMode, onAuthenticated }: AuthPageProps) {
  const [tab, setTab] = useState<'register' | 'login'>('register');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Student credentials state (no password or secret code required)
  const [fullName, setFullName] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [branch, setBranch] = useState<BranchOption>('CSE');
  const [customBranch, setCustomBranch] = useState('');
  const [section, setSection] = useState('');
  const [contactNumber, setContactNumber] = useState('');

  // Login state
  const [loginRoll, setLoginRoll] = useState('');
  const [loginContact, setLoginContact] = useState('');

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = fullName.trim();
    const cleanedRoll = rollNumber.trim().toUpperCase();
    const cleanedSection = section.trim().toUpperCase();
    const cleanedPhone = contactNumber.trim();

    if (trimmedName.length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      soundFX.error();
      return;
    }
    if (!/^[A-Z0-9]{5,20}$/.test(cleanedRoll)) {
      setError('Roll No must be 5–20 alphanumeric characters (no spaces).');
      soundFX.error();
      return;
    }
    if (branch === 'Other' && customBranch.trim().length < 2) {
      setError('Please specify your branch name.');
      soundFX.error();
      return;
    }
    if (!cleanedSection || cleanedSection.length > 10) {
      setError('Please enter your Section (e.g., A, B, C).');
      soundFX.error();
      return;
    }
    if (!/^[0-9]{10}$/.test(cleanedPhone)) {
      setError('Please enter a valid 10-digit Contact No.');
      soundFX.error();
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{ student: StudentPublic; mode: AppMode }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          mode,
          fullName: trimmedName,
          rollNumber: cleanedRoll,
          branch,
          customBranch: branch === 'Other' ? customBranch.trim() : undefined,
          section: cleanedSection,
          contactNumber: cleanedPhone,
        }),
      });
      soundFX.submit();
      onAuthenticated({ student: res.student, mode: res.mode, activeQuiz: null });
    } catch (err) {
      soundFX.error();
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanedRoll = loginRoll.trim().toUpperCase();
    const cleanedPhone = loginContact.trim();
    if (!cleanedRoll || !/^[0-9]{10}$/.test(cleanedPhone)) {
      setError('Enter both your Roll No and registered 10-digit Contact No.');
      soundFX.error();
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{
        student: StudentPublic;
        mode: AppMode;
        activeQuiz: ActiveQuizState | null;
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          mode,
          rollNumber: cleanedRoll,
          contactNumber: cleanedPhone,
        }),
      });
      soundFX.submit();
      onAuthenticated({
        student: res.student,
        mode: res.mode,
        activeQuiz: res.activeQuiz,
      });
    } catch (err) {
      soundFX.error();
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoQuickAccess = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{
        student: StudentPublic;
        mode: AppMode;
        activeQuiz: ActiveQuizState | null;
      }>('/api/auth/demo-quick-login', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      soundFX.submit();
      onAuthenticated({
        student: res.student,
        mode: 'demo',
        activeQuiz: res.activeQuiz,
      });
    } catch (err) {
      soundFX.error();
      setError(err instanceof Error ? err.message : 'Unable to start demo session.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left Context Panel */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col justify-between lg:col-span-5"
        >
          <div>
            <p className="text-xs font-bold tracking-[0.16em] text-sky-700 uppercase">
              Student Credentials
            </p>
            <h1 className="mt-2 font-display text-3xl font-extrabold text-slate-950 sm:text-4xl [text-wrap:balance]">
              Student Registration &amp; Login
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              Enter your Name, Roll No, Branch, Section, and Contact No to register for Clue Fusion
              · STRIDES 2K27, or sign in with your Roll No and Contact No to continue.
            </p>

            {/* Environment toggle */}
            <div className="mt-6 glass-panel rounded-2xl p-5">
              <p className="text-xs font-bold text-slate-700">Active Environment</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundFX.click();
                    setError(null);
                    onSelectMode('live');
                  }}
                  className={`rounded-xl px-3 py-2.5 text-xs font-semibold transition-all cursor-pointer ${
                    mode === 'live'
                      ? 'bg-blue-700 text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:text-slate-950'
                  }`}
                >
                  Live Event
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundFX.click();
                    setError(null);
                    onSelectMode('demo');
                  }}
                  className={`rounded-xl px-3 py-2.5 text-xs font-semibold transition-all cursor-pointer ${
                    mode === 'demo'
                      ? 'bg-indigo-600 text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:text-slate-950'
                  }`}
                >
                  Demo Mode
                </button>
              </div>
              <p className="mt-3 text-xs text-slate-600">
                {mode === 'demo'
                  ? 'Demonstration records are strictly isolated from the live competition.'
                  : 'Live Event records count toward the official PATHUB – STRIDES 2K27 leaderboard.'}
              </p>
            </div>

            {mode === 'demo' && (
              <div className="mt-4 glass-panel rounded-2xl border-indigo-200 p-5">
                <div className="flex items-start gap-3">
                  <Sparkles className="mt-0.5 h-5 w-5 text-indigo-600 shrink-0" />
                  <div>
                    <h2 className="font-display text-sm font-bold text-slate-900">
                      Instant Demo Walkthrough
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Faculty and dignitaries can launch a pre-configured demo student session with
                      one click.
                    </p>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={handleDemoQuickAccess}
                      className="mt-3 inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-sky-600 px-4 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60 cursor-pointer"
                    >
                      <span>Launch Demo Student</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="mt-6 text-xs text-slate-500">
            Security Notice: Duplicate roll numbers are blocked automatically, and switching tabs
            during the quiz immediately terminates the attempt.
          </div>
        </motion.div>

        {/* Right Form Card */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.06 }}
          className="glass-panel rounded-2xl p-6 sm:p-8 lg:col-span-7"
        >
          {/* Mode Tabs */}
          <div className="mb-6 grid grid-cols-2 gap-2 rounded-xl border border-sky-200 bg-sky-50/80 p-1">
            <button
              type="button"
              onClick={() => {
                soundFX.click();
                setError(null);
                setTab('register');
              }}
              className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition-all cursor-pointer ${
                tab === 'register'
                  ? 'bg-blue-700 text-white shadow-sm'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              <UserPlus className="h-4 w-4" />
              <span>Student Registration</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundFX.click();
                setError(null);
                setTab('login');
              }}
              className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition-all cursor-pointer ${
                tab === 'login'
                  ? 'bg-blue-700 text-white shadow-sm'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              <UserCheck className="h-4 w-4" />
              <span>Student Login</span>
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {tab === 'register' ? (
            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <label htmlFor="fullName" className="mb-1.5 block text-xs font-bold text-slate-700">
                  NAME
                </label>
                <input
                  id="fullName"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="rollNumber"
                    className="mb-1.5 block text-xs font-bold text-slate-700"
                  >
                    ROLL NO
                  </label>
                  <input
                    id="rollNumber"
                    type="text"
                    required
                    value={rollNumber}
                    onChange={(e) => setRollNumber(e.target.value.toUpperCase())}
                    placeholder="e.g., 24A31A0501"
                    className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 font-mono text-sm text-slate-900 placeholder-slate-400 uppercase focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="branch" className="mb-1.5 block text-xs font-bold text-slate-700">
                    BRANCH
                  </label>
                  <select
                    id="branch"
                    value={branch}
                    onChange={(e) => setBranch(e.target.value as BranchOption)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    {BRANCH_OPTIONS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {branch === 'Other' && (
                <div>
                  <label
                    htmlFor="customBranch"
                    className="mb-1.5 block text-xs font-bold text-slate-700"
                  >
                    SPECIFY BRANCH
                  </label>
                  <input
                    id="customBranch"
                    type="text"
                    required
                    value={customBranch}
                    onChange={(e) => setCustomBranch(e.target.value)}
                    placeholder="Enter your branch name"
                    className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="section" className="mb-1.5 block text-xs font-bold text-slate-700">
                    SECTION
                  </label>
                  <input
                    id="section"
                    type="text"
                    required
                    maxLength={10}
                    value={section}
                    onChange={(e) => setSection(e.target.value.toUpperCase())}
                    placeholder="e.g., A, B, C"
                    className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 font-mono text-sm text-slate-900 placeholder-slate-400 uppercase focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="contactNumber"
                    className="mb-1.5 block text-xs font-bold text-slate-700"
                  >
                    CONTACT NO
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                    <input
                      id="contactNumber"
                      type="tel"
                      required
                      maxLength={10}
                      value={contactNumber}
                      onChange={(e) =>
                        setContactNumber(e.target.value.replace(/[^0-9]/g, '').slice(0, 10))
                      }
                      placeholder="10-digit mobile number"
                      className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-4 font-mono text-sm text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 via-sky-600 to-indigo-700 py-3.5 text-sm font-bold text-white shadow-md transition-all hover:brightness-110 disabled:opacity-60 cursor-pointer"
              >
                <span>{loading ? 'Registering Student...' : 'Register & Proceed to Rules'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label htmlFor="loginRoll" className="mb-1.5 block text-xs font-bold text-slate-700">
                  ROLL NO
                </label>
                <input
                  id="loginRoll"
                  type="text"
                  required
                  value={loginRoll}
                  onChange={(e) => setLoginRoll(e.target.value.toUpperCase())}
                  placeholder="e.g., 24A31A0501"
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 font-mono text-sm text-slate-900 placeholder-slate-400 uppercase focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="loginContact"
                  className="mb-1.5 block text-xs font-bold text-slate-700"
                >
                  REGISTERED CONTACT NO
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                  <input
                    id="loginContact"
                    type="tel"
                    required
                    maxLength={10}
                    value={loginContact}
                    onChange={(e) =>
                      setLoginContact(e.target.value.replace(/[^0-9]/g, '').slice(0, 10))
                    }
                    placeholder={mode === 'demo' ? 'e.g., 9876543210' : '10-digit mobile number'}
                    className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-4 font-mono text-sm text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 via-sky-600 to-indigo-700 py-3.5 text-sm font-bold text-white shadow-md transition-all hover:brightness-110 disabled:opacity-60 cursor-pointer"
              >
                <span>{loading ? 'Verifying Credentials...' : 'Sign In & Continue'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}
        </motion.div>
      </div>
    </main>
  );
}
