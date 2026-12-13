import {
  ArrowRight,
  CheckSquare,
  Clock,
  HelpCircle,
  ShieldAlert,
  Square,
  Target,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { THEME_META, type EventSettings, type StudentPublic } from '../types.ts';
import { apiRequest } from '../utils/api.ts';
import { soundFX } from '../utils/sound.ts';

interface InstructionsPageProps {
  student: StudentPublic;
  settings: EventSettings | null;
  onAccepted: (updated: StudentPublic) => void;
}

export function InstructionsPage({ student, settings, onAccepted }: InstructionsPageProps) {
  const [agreed, setAgreed] = useState(student.instructionsAccepted);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleStart = async () => {
    if (!agreed) {
      soundFX.error();
      setError('Please acknowledge the competition rules before starting.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ student: StudentPublic }>('/api/quiz/accept-instructions', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      soundFX.submit();
      onAccepted(res.student);
    } catch (err) {
      soundFX.error();
      setError(err instanceof Error ? err.message : 'Unable to save confirmation.');
    } finally {
      setLoading(false);
    }
  };

  const displayBranch =
    student.branch === 'Other' && student.customBranch ? student.customBranch : student.branch;

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-panel rounded-2xl p-6 sm:p-10"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-sky-100 pb-6">
          <div>
            <p className="text-xs font-bold tracking-[0.16em] text-sky-700 uppercase">
              Briefing · {student.fullName} · {student.rollNumber}
            </p>
            <h1 className="mt-2 font-display text-3xl font-extrabold text-slate-950 sm:text-4xl">
              Competition Rules &amp; Scoring Guide
            </h1>
          </div>
          <div className="text-right text-xs font-medium text-slate-600">
            <div>
              {displayBranch} · Section {student.section}
            </div>
            <div className="font-mono">{student.contactNumber}</div>
          </div>
        </div>

        {/* Anti-Cheat Tab-Switch Notice */}
        <div className="mt-6 rounded-xl border border-rose-300 bg-rose-50 px-5 py-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 text-rose-600 shrink-0" />
            <div className="text-sm text-rose-900">
              <strong>Strict Anti-Cheat Tab Lock:</strong> Do NOT switch browser tabs, open a new
              tab to search for answers, or minimize the test window during an active round. Any
              tab switch or focus loss immediately closes and locks your competition session on the
              server.
            </div>
          </div>
        </div>

        {/* Scoring & Timing Grid */}
        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
          <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-5">
            <Target className="h-5 w-5 text-blue-700" />
            <h2 className="mt-3 font-display text-base font-bold text-slate-900">Scoring Tiers</h2>
            <ul className="mt-2 space-y-1.5 text-sm text-slate-700">
              <li className="flex justify-between">
                <span>Easy Tier</span>
                <span className="font-mono font-bold text-blue-700">+10 pts</span>
              </li>
              <li className="flex justify-between">
                <span>Moderate Tier</span>
                <span className="font-mono font-bold text-indigo-700">+20 pts</span>
              </li>
              <li className="flex justify-between">
                <span>Hard Tier</span>
                <span className="font-mono font-bold text-amber-700">+30 pts</span>
              </li>
              <li className="flex justify-between text-slate-500">
                <span>Incorrect / Skipped</span>
                <span className="font-mono">0 pts</span>
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-5">
            <Clock className="h-5 w-5 text-sky-600" />
            <h2 className="mt-3 font-display text-base font-bold text-slate-900">
              Server-Controlled Timers
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Each challenge carries its own countdown (45s–80s depending on difficulty). Answers
              auto-save and auto-submit when time expires. Accidental refreshes on the same tab
              preserve your exact progress.
            </p>
          </div>

          <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-5">
            <HelpCircle className="h-5 w-5 text-amber-600" />
            <h2 className="mt-3 font-display text-base font-bold text-slate-900">
              Automatic Evaluation
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Capitalization and extra whitespace are ignored automatically. Correct answers remain
              hidden until organizers publish official results. Ties are broken by completion time.
            </p>
          </div>
        </div>

        {/* Three Themes Breakdown */}
        <div className="mt-8">
          <h2 className="font-display text-lg font-bold text-slate-900">
            The Three Clue Fusion Themes{' '}
            <span className="ml-2 text-xs font-medium text-blue-700">
              ({settings?.themeOrderMode === 'fixed' ? 'Sequential Fixed Order' : 'Free Theme Selection'})
            </span>
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            {Object.values(THEME_META).map((theme) => (
              <div
                key={theme.id}
                className="rounded-xl border border-sky-200 bg-white p-5 shadow-xs"
              >
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Theme 0{theme.orderIndex}</span>
                  <span>Easy · Mod · Hard</span>
                </div>
                <h3 className="mt-2 font-display text-base font-bold text-slate-950">
                  {theme.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{theme.description}</p>
              </div>
            ))}
          </div>
        </div>

        {error && (
          <p role="alert" className="mt-5 text-sm font-semibold text-rose-600">
            {error}
          </p>
        )}

        {/* Agreement & Start CTA */}
        <div className="mt-8 flex flex-col items-start justify-between gap-5 border-t border-sky-100 pt-6 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={() => {
              soundFX.click();
              setAgreed((prev) => !prev);
            }}
            className="flex items-center gap-3 text-left text-sm text-slate-800 cursor-pointer"
          >
            {agreed ? (
              <CheckSquare className="h-5 w-5 text-blue-700 shrink-0" />
            ) : (
              <Square className="h-5 w-5 text-slate-400 shrink-0" />
            )}
            <span>
              I accept the Clue Fusion rules, scoring tiers, and strict tab-lock anti-cheat policy.
            </span>
          </button>

          <button
            type="button"
            disabled={loading || !agreed}
            onClick={handleStart}
            className="inline-flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-blue-700 via-sky-600 to-indigo-700 px-7 py-3.5 text-sm font-bold text-white shadow-md transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{loading ? 'Preparing Arena...' : 'Start Challenge'}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </motion.div>
    </main>
  );
}
