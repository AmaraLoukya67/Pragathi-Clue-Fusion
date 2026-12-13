import { Award, CheckCircle2, Clock, RefreshCw, Sparkles, Trophy, XCircle } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import type { StudentResultSummary } from '../types.ts';
import { apiRequest } from '../utils/api.ts';
import { soundFX } from '../utils/sound.ts';

interface ResultsPageProps {
  onBackToThemes: () => void;
}

export function ResultsPage({ onBackToThemes }: ResultsPageProps) {
  const [result, setResult] = useState<StudentResultSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [trophyFailed, setTrophyFailed] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const fetchResults = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ result: StudentResultSummary }>('/api/results/me');
      setResult(res.result);
      if (res.result.published) {
        soundFX.victory();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load results.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchResults();
  }, []);

  useEffect(() => {
    if (!result?.published) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;

    const colors = ['#0284c7', '#1d4ed8', '#f59e0b', '#4f46e5', '#0ea5e9'];
    const particles = Array.from({ length: 55 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * -canvas.height,
      w: 5 + Math.random() * 5,
      h: 7 + Math.random() * 7,
      vy: 1.5 + Math.random() * 2.5,
      vx: (Math.random() - 0.5) * 1.4,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.12,
      color: colors[Math.floor(Math.random() * colors.length)],
    }));

    let rafId = 0;
    let frames = 0;
    const draw = () => {
      frames += 1;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vRot;
        if (p.y > canvas.height + 20 && frames < 240) {
          p.y = -15;
          p.x = Math.random() * canvas.width;
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (frames < 360) {
        rafId = window.requestAnimationFrame(draw);
      }
    };
    draw();
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [result?.published]);

  if (loading) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <div className="glass-panel h-80 animate-pulse rounded-2xl p-8" />
      </main>
    );
  }

  if (error || !result) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 text-center">
        <div className="glass-panel rounded-2xl p-8">
          <p className="text-rose-700">{error || 'Results unavailable.'}</p>
          <button
            type="button"
            onClick={fetchResults}
            className="mt-4 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
          >
            Retry
          </button>
        </div>
      </main>
    );
  }

  const displayBranch =
    result.student.branch === 'Other' && result.student.customBranch
      ? result.student.customBranch
      : result.student.branch;

  if (!result.published) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-panel rounded-2xl p-8 text-center sm:p-10"
        >
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-sky-200 bg-sky-50 text-blue-700">
            <Clock className="h-8 w-8" />
          </div>
          <h1 className="mt-5 font-display text-3xl font-extrabold text-slate-950">
            Submissions Recorded Successfully
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            Thank you for competing in CLUE FUSION · STRIDES 2K27,{' '}
            <strong className="text-slate-950">{result.student.fullName}</strong>. Your answers are
            automatically evaluated and saved on the server. Final scores and official ranks will
            appear here once PATHUB organizers publish the results.
          </p>

          <div className="mt-7 grid grid-cols-1 gap-4 text-left sm:grid-cols-3">
            <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-4">
              <div className="text-xs text-slate-500">Themes Completed</div>
              <div className="mt-1 font-mono text-2xl font-bold text-blue-700">
                {result.completedThemesCount} / {result.totalThemesCount}
              </div>
            </div>
            <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-4">
              <div className="text-xs text-slate-500">Questions Answered</div>
              <div className="mt-1 font-mono text-2xl font-bold text-slate-900">
                {result.totalAnswered} / {result.totalQuestions}
              </div>
            </div>
            <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-4">
              <div className="text-xs text-slate-500">Recorded Time</div>
              <div className="mt-1 font-mono text-2xl font-bold text-indigo-700">
                {(result.completionTimeMs / 1000).toFixed(1)}s
              </div>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <button
              type="button"
              onClick={fetchResults}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-sky-600 px-6 py-3 text-sm font-bold text-white shadow-md hover:brightness-110 cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Check Publication Status</span>
            </button>
            <button
              type="button"
              onClick={onBackToThemes}
              className="rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-700 hover:border-blue-500 cursor-pointer"
            >
              Back to Themes
            </button>
          </div>
        </motion.div>
      </main>
    );
  }

  return (
    <main className="relative mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      />

      <motion.section
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="glass-panel relative overflow-hidden rounded-2xl p-6 sm:p-10"
      >
        <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-12">
          <div className="flex justify-center md:col-span-4">
            <div className="animate-float-slow relative h-52 w-52 overflow-hidden rounded-2xl border border-sky-200 bg-[#050C1C] shadow-xl">
              {!trophyFailed ? (
                <img
                  src="/src/assets/images/clue_fusion_trophy_1796919933701.jpg"
                  alt="Clue Fusion Championship Trophy"
                  referrerPolicy="no-referrer"
                  onError={() => setTrophyFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-amber-400">
                  <Trophy className="h-20 w-20" />
                </div>
              )}
            </div>
          </div>

          <div className="md:col-span-8">
            <div className="flex items-center gap-2 text-xs font-bold tracking-[0.16em] text-amber-700 uppercase">
              <Sparkles className="h-4 w-4" />
              <span>Official Results Published · PATHUB STRIDES 2K27</span>
            </div>
            <h1 className="mt-2 font-display text-3xl font-extrabold text-slate-950 sm:text-4xl [text-wrap:balance]">
              Congratulations, {result.student.fullName}!
            </h1>
            <p className="mt-2 text-sm font-medium text-slate-600">
              {result.student.rollNumber} · {displayBranch} · Section {result.student.section}
            </p>

            <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4">
                <div className="text-xs text-slate-500">Total Score</div>
                <div className="mt-1 font-mono text-2xl font-bold text-blue-700">
                  {result.totalScore}
                  <span className="text-xs font-normal text-slate-500">
                    /{result.maxPossibleScore}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4">
                <div className="text-xs text-slate-500">Official Rank</div>
                <div className="mt-1 font-mono text-2xl font-bold text-indigo-700">
                  #{result.rank ?? '-'}
                  <span className="text-xs font-normal text-slate-500">
                    /{result.totalParticipantsRanked}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="text-xs text-slate-500">Correct / Wrong</div>
                <div className="mt-1 flex items-center gap-2 font-mono text-xl font-bold">
                  <span className="flex items-center gap-1 text-emerald-600">
                    <CheckCircle2 className="h-4 w-4" />
                    {result.correctCount}
                  </span>
                  <span className="text-slate-400">/</span>
                  <span className="flex items-center gap-1 text-rose-600">
                    <XCircle className="h-4 w-4" />
                    {result.incorrectCount + result.skippedCount}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
                <div className="text-xs text-slate-500">Total Time</div>
                <div className="mt-1 font-mono text-2xl font-bold text-amber-700">
                  {(result.completionTimeMs / 1000).toFixed(1)}s
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-10 border-t border-sky-100 pt-8">
          <div className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Award className="h-5 w-5 text-blue-700" />
            <h2 className="font-display">Theme-Wise Performance Breakdown</h2>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            {result.themeBreakdown.map((item) => {
              const pct = item.maxScore > 0 ? Math.round((item.score / item.maxScore) * 100) : 0;
              return (
                <div
                  key={item.theme}
                  className="rounded-xl border border-sky-200 bg-sky-50/40 p-5"
                >
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span className="font-semibold">{item.title}</span>
                    <span className="font-mono font-bold text-blue-700">{pct}%</span>
                  </div>
                  <div className="mt-2 font-mono text-2xl font-bold text-slate-950">
                    {item.score}{' '}
                    <span className="text-xs font-normal text-slate-500">/ {item.maxScore} pts</span>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-blue-700 to-sky-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
                    <span>Correct: {item.correctCount}</span>
                    <span>Incorrect: {item.incorrectCount}</span>
                    <span>Skipped: {item.skippedCount}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-8 flex justify-end">
          <button
            type="button"
            onClick={() => {
              soundFX.click();
              onBackToThemes();
            }}
            className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:border-blue-500 cursor-pointer"
          >
            Back to Themes
          </button>
        </div>
      </motion.section>
    </main>
  );
}
