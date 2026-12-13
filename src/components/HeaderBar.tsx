import { Volume2, VolumeX } from 'lucide-react';
import type { AdminPublic, AppMode, StudentPublic } from '../types.ts';
import { soundFX } from '../utils/sound.ts';

export type AppView =
  | 'welcome'
  | 'poster'
  | 'auth'
  | 'instructions'
  | 'themes'
  | 'quiz'
  | 'results'
  | 'admin';

interface HeaderBarProps {
  view: AppView;
  mode: AppMode;
  student: StudentPublic | null;
  admin: AdminPublic | null;
  muted: boolean;
  onToggleMute: () => void;
  onNavigate: (view: AppView) => void;
  onLogout: () => void;
}

export function HeaderBar({
  view,
  mode,
  student,
  admin,
  muted,
  onToggleMute,
  onNavigate,
  onLogout,
}: HeaderBarProps) {
  const navBtn = (target: AppView, label: string) => {
    const active = view === target;
    return (
      <button
        type="button"
        onClick={() => {
          soundFX.click();
          onNavigate(target);
        }}
        className={`relative py-1 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          active ? 'text-blue-700' : 'text-slate-600 hover:text-slate-950'
        }`}
      >
        {label}
        {active && (
          <span className="absolute inset-x-0 -bottom-0.5 h-0.5 bg-gradient-to-r from-sky-500 to-blue-700 rounded-full" />
        )}
      </button>
    );
  };

  return (
    <header className="sticky top-0 z-40 border-b border-sky-200/80 bg-white/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:gap-8">
        {/* Zone 1: Single-line Brand Title */}
        <button
          type="button"
          onClick={() => {
            soundFX.click();
            onNavigate('welcome');
          }}
          className="font-display text-lg font-extrabold tracking-tight text-blue-900 whitespace-nowrap shrink-0 cursor-pointer hover:text-blue-700 transition-colors"
        >
          CLUE FUSION
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-6">
          {navBtn('welcome', 'Pragati University')}
          {navBtn('poster', 'Event Poster')}
          {student ? (
            <>
              {navBtn('instructions', 'Rules')}
              {navBtn('themes', 'Themes')}
              {navBtn('results', 'Results')}
            </>
          ) : (
            navBtn('auth', 'Registration')
          )}
          {navBtn('admin', 'Admin Portal')}
        </nav>

        {/* Zone 3: Sound Mute Toggle + Primary Session Action */}
        <div className="flex items-center gap-3 shrink-0">
          {mode === 'demo' && (
            <span className="hidden sm:inline text-xs font-semibold text-indigo-700 whitespace-nowrap shrink-0">
              Demo Mode
            </span>
          )}
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
            title={muted ? 'Unmute sound effects' : 'Mute sound effects'}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-400 hover:text-blue-700 transition-colors cursor-pointer shrink-0"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          {student || admin ? (
            <button
              type="button"
              onClick={() => {
                soundFX.click();
                onLogout();
              }}
              className="px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 border border-slate-300 rounded-lg hover:border-blue-500 hover:text-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                soundFX.click();
                onNavigate('auth');
              }}
              className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-blue-700 to-sky-600 rounded-lg hover:brightness-110 transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              Register Now
            </button>
          )}
        </div>
      </div>

      {/* Compact mobile nav bar */}
      <div className="flex md:hidden items-center justify-center gap-5 border-t border-sky-100 px-4 py-2 overflow-x-auto">
        {navBtn('welcome', 'University')}
        {navBtn('poster', 'Poster')}
        {student ? (
          <>
            {navBtn('instructions', 'Rules')}
            {navBtn('themes', 'Themes')}
            {navBtn('results', 'Results')}
          </>
        ) : (
          navBtn('auth', 'Register')
        )}
        {navBtn('admin', 'Admin')}
      </div>
    </header>
  );
}
