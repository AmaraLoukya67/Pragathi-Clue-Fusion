import { ArrowRight, Layers, ShieldCheck, Sparkles, Trophy } from 'lucide-react';
import { motion } from 'motion/react';
import type { AppMode, EventSettings } from '../types.ts';
import { soundFX } from '../utils/sound.ts';

interface WelcomePageProps {
  mode: AppMode;
  settings: EventSettings | null;
  onSelectMode: (mode: AppMode) => void;
  onContinue: () => void;
  onOpenAdmin: () => void;
}

export function WelcomePage({
  mode,
  settings,
  onSelectMode,
  onContinue,
  onOpenAdmin,
}: WelcomePageProps) {
  return (
    <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 lg:pt-10">
      {/* Page 1: Pragati University Showcase */}
      <section className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
        {/* Left: Pragati University Image Card (Primary Focal Visual on Page 1) */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-6"
        >
          <div className="glass-panel overflow-hidden rounded-3xl p-3">
            <div className="overflow-hidden rounded-2xl border border-sky-100 bg-white">
              <img
                src="/assets/aistudio/pragati_university_background_image__057d446a.jpeg"
                alt="Pragati University Campus and Official Emblem"
                referrerPolicy="no-referrer"
                className="h-auto w-full object-cover"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 pt-3 pb-1 text-xs text-slate-600">
              <span className="font-semibold text-blue-900">
                Pragati University · Surampalem, A.P.
              </span>
              <span>Academic Excellence · Innovation &amp; Research</span>
            </div>
          </div>
        </motion.div>

        {/* Right: Event Introduction & Continue CTA */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col justify-between lg:col-span-6"
        >
          <div>
            <p className="text-xs font-bold tracking-[0.18em] text-sky-700 uppercase">
              Pragati University · PATHUB – STRIDES 2K27
            </p>

            <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight text-slate-950 sm:text-5xl lg:text-6xl [text-wrap:balance]">
              <span className="bg-gradient-to-r from-blue-800 via-sky-600 to-indigo-700 bg-clip-text text-transparent">
                CLUE FUSION
              </span>
            </h1>

            <p className="mt-3 font-display text-xl font-bold text-slate-800 sm:text-2xl [text-wrap:balance]">
              Think Beyond. Connect the Clues. Conquer the Challenge.
            </p>

            <p className="mt-4 text-base leading-relaxed text-slate-600">
              Welcome university dignitaries, faculty coordinators, and student contenders to
              Pragati University’s flagship technical deduction arena presented by PATHUB under
              STRIDES 2K27. Connect four precision clues per challenge across C, Java, Python,
              Data Structures, Algorithms, DBMS, and Artificial Intelligence.
            </p>

            {/* Environment Mode Switcher */}
            <div className="mt-7 glass-panel rounded-2xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-sm font-bold text-slate-900">
                    Competition Environment
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {mode === 'live'
                      ? 'Official Live Competition database for STRIDES 2K27'
                      : 'Isolated Demonstration Mode with sample questions & demo scores'}
                  </p>
                </div>

                <div className="flex items-center gap-1 rounded-xl border border-sky-200 bg-sky-50/80 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      soundFX.click();
                      onSelectMode('live');
                    }}
                    className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                      mode === 'live'
                        ? 'bg-blue-700 text-white shadow-sm'
                        : 'text-slate-700 hover:text-slate-950'
                    }`}
                  >
                    Live Event
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundFX.click();
                      onSelectMode('demo');
                    }}
                    className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                      mode === 'demo'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-700 hover:text-slate-950'
                    }`}
                  >
                    Demonstration Mode
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Primary Action Row */}
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => {
                soundFX.click();
                onContinue();
              }}
              className="group inline-flex items-center gap-3 rounded-xl bg-gradient-to-r from-blue-700 via-sky-600 to-indigo-700 px-7 py-4 text-base font-bold text-white shadow-lg shadow-blue-700/20 transition-all hover:brightness-110 active:scale-[0.99] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Continue to Clue Fusion Poster</span>
              <ArrowRight className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1" />
            </button>

            <button
              type="button"
              onClick={() => {
                soundFX.click();
                onOpenAdmin();
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-4 text-sm font-semibold text-slate-800 transition-colors hover:border-blue-500 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4 text-blue-700" />
              <span>Faculty &amp; Admin Portal</span>
            </button>

            {settings && (
              <span className="text-xs font-medium text-slate-600">
                Arena Status:{' '}
                <strong className="text-blue-700 uppercase">
                  {settings.competitionStatus.replace('_', ' ')}
                </strong>
              </span>
            )}
          </div>
        </motion.div>
      </section>

      {/* Feature Highlights Strip */}
      <section className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-3">
        <div className="glass-panel glass-panel-hover rounded-2xl p-6">
          <Layers className="h-6 w-6 text-blue-700" />
          <h3 className="mt-4 font-display text-lg font-bold text-slate-900">
            Three Competitive Themes
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Progress through Words to Words, Emojis to Words, and Riddles with Four Clues across
            Easy, Moderate, and Hard difficulty tiers.
          </p>
        </div>

        <div className="glass-panel glass-panel-hover rounded-2xl p-6">
          <Sparkles className="h-6 w-6 text-sky-600" />
          <h3 className="mt-4 font-display text-lg font-bold text-slate-900">
            Tab-Lock Anti-Cheat Protection
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Strict exam focus mode monitors tab switching and window exits during the challenge—if a
            participant leaves to search answers, the test locks immediately.
          </p>
        </div>

        <div className="glass-panel glass-panel-hover rounded-2xl p-6">
          <Trophy className="h-6 w-6 text-amber-600" />
          <h3 className="mt-4 font-display text-lg font-bold text-slate-900">
            Server Evaluation &amp; Rankings
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Automatic scoring (10 / 20 / 30 pts) with completion-time tie-breakers, branch-wise
            insights, manual review overrides, and instant CSV exports.
          </p>
        </div>
      </section>
    </main>
  );
}
