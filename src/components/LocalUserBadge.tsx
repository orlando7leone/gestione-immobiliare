/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { User, LogOut, ShieldCheck } from 'lucide-react';

interface LocalUserBadgeProps {
  username: string;
  onLogout: () => void;
  className?: string;
}

export const LocalUserBadge: React.FC<LocalUserBadgeProps> = ({
  username,
  onLogout,
  className = '',
}) => {
  return (
    <div className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-100/90 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-700/80 text-xs shadow-sm ${className}`}>
      <div className="flex items-center gap-1.5">
        <div className="w-5 h-5 rounded-lg bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
          <ShieldCheck className="w-3.5 h-3.5" />
        </div>
        <div className="flex items-center gap-1">
          <span className="font-semibold text-slate-800 dark:text-slate-200">{username}</span>
          <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-mono">
            Locale
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={onLogout}
        className="p-1 rounded-lg text-slate-600 dark:text-slate-400 hover:text-rose-400 hover:bg-slate-300/60 dark:hover:bg-slate-700/60 transition ml-1"
        title="Disconnetti sessione locale"
      >
        <LogOut className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
