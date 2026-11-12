/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { 
  BarChart3, 
  UserCheck, 
  Home, 
  Users, 
  Receipt, 
  Wrench, 
  FileText, 
  FolderDown, 
  Building2,
  ChevronRight,
  Menu,
  X,
  CalendarDays
} from 'lucide-react';
import { SezioneMenu } from '../types';
import { APP_VERSION } from '../constants/version';

interface SidebarNavigationProps {
  activeSection: SezioneMenu;
  onSelectSection: (section: SezioneMenu) => void;
  isOpenMobile: boolean;
  onToggleMobile: () => void;
}

export const SidebarNavigation: React.FC<SidebarNavigationProps> = ({
  activeSection,
  onSelectSection,
  isOpenMobile,
  onToggleMobile,
}) => {
  const menuItems: { id: SezioneMenu; label: string; icon: React.ReactNode; badge?: string }[] = [
    {
      id: 'proprietari',
      label: 'Proprietari',
      icon: <UserCheck className="w-5 h-5 text-sky-600 dark:text-sky-400" />,
    },
    {
      id: 'immobili',
      label: 'Proprietà / Immobili',
      icon: <Home className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />,
    },
    {
      id: 'inquilini',
      label: 'Inquilini',
      icon: <Users className="w-5 h-5 text-teal-600 dark:text-teal-400" />,
    },
    {
      id: 'fitto_ripartizioni',
      label: 'Fitto & Ripartizioni',
      icon: <Receipt className="w-5 h-5 text-amber-600 dark:text-amber-400" />,
      badge: 'Core',
    },
    {
      id: 'ricevute',
      label: 'Archivio Ricevute',
      icon: <FileText className="w-5 h-5 text-violet-600 dark:text-violet-400" />,
      badge: 'Archivio / Stampa',
    },
    {
      id: 'panoramica',
      label: 'Cruscotto Immobiliare',
      icon: <BarChart3 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />,
      badge: '5 Sezioni',
    },
    {
      id: 'backup_export',
      label: 'Importa / Esporta',
      icon: <FolderDown className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />,
    },
    {
      id: 'soggiorni_brevi',
      label: 'Soggiorni & Affitti Brevi',
      icon: <CalendarDays className="w-5 h-5 text-fuchsia-600 dark:text-fuchsia-400" />,
      badge: 'Turistico',
    },
  ];

  return (
    <>
      {/* Mobile Drawer Backdrop */}
      {isOpenMobile && (
        <div
          onClick={onToggleMobile}
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`sidebar no-print fixed lg:sticky top-0 left-0 z-50 h-screen w-full sm:w-80 lg:w-72 bg-white dark:bg-slate-900 border-r-2 border-slate-300 dark:border-[#334155] flex flex-col transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          isOpenMobile ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="p-4 sm:p-5 border-b-2 border-slate-300 dark:border-[#334155] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-indigo-600 to-sky-500 p-0.5 shadow-lg shadow-indigo-600/30 flex items-center justify-center flex-shrink-0">
              <div className="w-full h-full bg-white dark:bg-slate-900 rounded-[14px] flex items-center justify-center">
                <Building2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              </div>
            </div>
            <div>
              <h2 className="font-extrabold text-sm text-slate-900 dark:text-white tracking-tight leading-snug">
                Gestione Immobili
              </h2>
              <span className="text-[11px] text-slate-700 dark:text-slate-300 block">
                & Ripartizione Bollette
              </span>
            </div>
          </div>

          <button
            onClick={onToggleMobile}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-[#334155] lg:hidden cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Items: Mobile Grid Cards a 2 Colonne / Desktop Verticale */}
        <nav className="flex-1 overflow-y-auto p-3.5 scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-800">
          <div className="px-1 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
            Menu Gestionale
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-1 gap-2.5">
            {menuItems.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    onSelectSection(item.id);
                    if (isOpenMobile) onToggleMobile();
                  }}
                  className={`w-full flex flex-col lg:flex-row items-center lg:items-center justify-between p-3.5 lg:px-3.5 lg:py-3 rounded-2xl text-xs transition-all cursor-pointer text-center lg:text-left ${
                    isActive
                      ? 'border-2 border-[#06b6d4] bg-[#06b6d4]/20 text-slate-900 dark:text-white shadow-lg shadow-[#06b6d4]/25 ring-1 ring-[#06b6d4] font-black'
                      : 'border-2 border-slate-300 dark:border-[#334155] bg-slate-100/70 dark:bg-[#1e293b]/70 text-slate-900 dark:text-white hover:border-[#06b6d4] hover:bg-slate-200 dark:hover:bg-[#1e293b] font-bold'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row items-center gap-2 lg:gap-3">
                    <div className={`p-2 rounded-xl transition-all ${
                      isActive ? 'bg-cyan-500/15 dark:bg-white/10 text-cyan-700 dark:text-white' : 'bg-slate-100 dark:bg-slate-800 group-hover:scale-105'
                    }`}>
                      {item.icon}
                    </div>
                    <span className="text-slate-900 dark:text-white font-bold leading-tight mt-1 lg:mt-0">{item.label}</span>
                  </div>

                  <div className="flex items-center gap-1.5 mt-2 lg:mt-0">
                    {item.badge && (
                      <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                        isActive ? 'bg-cyan-600 text-white dark:bg-white/20 dark:text-white' : 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                      }`}>
                        {item.badge}
                      </span>
                    )}
                    {isActive && <ChevronRight className="w-4 h-4 text-cyan-700 dark:text-white/80 hidden lg:block" />}
                  </div>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Footer info & System Status Box - Posizionamento Esclusivo della Versione */}
        <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-950/80 space-y-2">
          <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shadow-sm">
            <div className="text-[11px] min-w-0">
              <span className="text-slate-600 dark:text-slate-400 block font-medium truncate">Archivio Locale</span>
              <strong className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1 mt-0.5 text-xs truncate">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse flex-shrink-0" />
                PWA Attiva & Locale
              </strong>
            </div>
            <div className="flex-shrink-0 text-right">
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700/80 tracking-wide">
                {APP_VERSION}
              </span>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};
