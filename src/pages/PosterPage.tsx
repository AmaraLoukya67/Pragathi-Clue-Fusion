import { ArrowLeft, ArrowRight, Calendar, Clock, MapPin } from 'lucide-react';
import { motion } from 'motion/react';
import { soundFX } from '../utils/sound.ts';

interface PosterPageProps {
  onBack: () => void;
  onProceedToRegistration: () => void;
}

export function PosterPage({ onBack, onProceedToRegistration }: PosterPageProps) {
  return (
    <main className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="glass-panel rounded-3xl p-5 sm:p-8"
      >
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-sky-100 pb-5">
          <div>
            <p className="text-xs font-bold tracking-[0.16em] text-sky-700 uppercase">
              Department of CSE (Artificial Intelligence) · PATHUB – STRIDES 2K27
            </p>
            <h1 className="mt-1 font-display text-2xl font-extrabold text-slate-950 sm:text-3xl">
              CLUE FUSION — Official Event Poster
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-700">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-blue-700" />
              8th January 2027
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-sky-600" />
              Tech Block
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-amber-600" />
              10:00 AM
            </span>
          </div>
        </div>

        {/* Uploaded Clue Fusion Poster */}
        <div className="overflow-hidden rounded-2xl border border-sky-200 bg-white shadow-sm">
          <img
            src="/assets/aistudio/clue_fusion_final_poster_2__205a4779.jpeg"
            alt="Pragati University PATHUB STRIDES 2K27 CLUE FUSION Official Poster"
            referrerPolicy="no-referrer"
            className="mx-auto h-auto w-full object-contain"
          />
        </div>

        {/* Navigation Actions */}
        <div className="mt-7 flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              soundFX.click();
              onBack();
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3.5 text-sm font-semibold text-slate-700 hover:border-blue-500 hover:text-slate-950 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Pragati University</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundFX.click();
              onProceedToRegistration();
            }}
            className="group inline-flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-blue-700 via-sky-600 to-indigo-700 px-7 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-700/20 transition-all hover:brightness-110 cursor-pointer"
          >
            <span>Proceed to Student Registration</span>
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </button>
        </div>
      </motion.div>
    </main>
  );
}
