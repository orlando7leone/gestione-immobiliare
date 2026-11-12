import React from 'react';
import { CheckCircle2, AlertTriangle, XCircle, X } from 'lucide-react';

export interface ToastProps {
  type: 'success' | 'warning' | 'error';
  title: string;
  message: string;
  onClose: () => void;
}

export const MultilineToast: React.FC<ToastProps> = ({ type, title, message, onClose }) => {
  const borderColors = {
    success: 'border-emerald-500/50 bg-emerald-50/90 dark:bg-emerald-950/90 text-emerald-800 dark:text-emerald-200',
    warning: 'border-amber-500/50 bg-amber-50/90 dark:bg-amber-950/90 text-amber-800 dark:text-amber-200',
    error: 'border-rose-500/50 bg-rose-50/90 dark:bg-rose-950/90 text-rose-800 dark:text-rose-200',
  };

  const icons = {
    success: <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />,
    warning: <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />,
    error: <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />,
  };

  return (
    <div className={`flex items-start gap-3 p-4 border rounded-xl shadow-2xl backdrop-blur-md max-w-md w-full ${borderColors[type]}`}>
      {icons[type]}
      <div className="flex-1 min-w-0">
        <h4 className="font-semibold text-sm mb-1">{title}</h4>
        {/* Supporto nativo al testo multilinea */}
        <p className="text-xs leading-relaxed whitespace-pre-line text-slate-700 dark:text-slate-300">
          {message}
        </p>
      </div>
      <button onClick={onClose} className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white p-1 cursor-pointer">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
