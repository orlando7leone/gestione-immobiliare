/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from './ThemeContext';

interface ThemeToggleProps {
  variant?: 'header' | 'menu';
  className?: string;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({
  variant = 'header',
  className = '',
}) => {
  const { isDark, toggleTheme } = useTheme();

  if (variant === 'menu') {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-pressed={isDark}
        aria-label={isDark ? 'Passa alla modalità Giorno (Tema Chiaro)' : 'Passa alla modalità Notte (Tema Scuro)'}
        className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold border transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
          isDark
            ? 'bg-slate-800 hover:bg-slate-750 text-slate-100 border-slate-700'
            : 'bg-slate-100 hover:bg-slate-200 text-slate-900 border-slate-300'
        } ${className}`}
      >
        <span className="flex items-center gap-2">
          {isDark ? (
            <Sun className="w-4 h-4 text-amber-400 shrink-0" />
          ) : (
            <Moon className="w-4 h-4 text-indigo-600 shrink-0" />
          )}
          <span>{isDark ? 'Modalità Giorno (Chiaro)' : 'Modalità Notte (Scuro)'}</span>
        </span>
        <span
          className={`inline-flex items-center w-9 h-5 rounded-full p-0.5 transition-colors ${
            isDark ? 'bg-indigo-600' : 'bg-amber-400'
          }`}
          aria-hidden="true"
        >
          <span
            className={`w-4 h-4 rounded-full bg-white shadow-sm transition-transform duration-200 ${
              isDark ? 'translate-x-4' : 'translate-x-0'
            }`}
          />
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-pressed={isDark}
      aria-label={isDark ? 'Attiva modalità Giorno (Tema Chiaro)' : 'Attiva modalità Notte (Tema Scuro)'}
      title={isDark ? 'Passa a Modalità Giorno (Tema Chiaro)' : 'Passa a Modalità Notte (Tema Scuro)'}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-xl text-xs font-bold border transition active:scale-95 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
        isDark
          ? 'bg-slate-800 hover:bg-slate-750 text-amber-300 border-slate-700 shadow-sm'
          : 'bg-white hover:bg-slate-100 text-slate-800 border-slate-300 shadow-sm'
      } ${className}`}
    >
      {isDark ? (
        <>
          <Sun className="w-4 h-4 text-amber-400 shrink-0 transition-transform duration-200" />
          <span className="hidden xl:inline text-slate-100">Giorno</span>
        </>
      ) : (
        <>
          <Moon className="w-4 h-4 text-indigo-600 shrink-0 transition-transform duration-200" />
          <span className="hidden xl:inline text-slate-800">Notte</span>
        </>
      )}
    </button>
  );
};
