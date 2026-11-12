/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { TrendingUp, Euro, ArrowUpRight, ArrowDownRight, Calendar, Info } from 'lucide-react';

export interface TrendDataPoint {
  key: string;
  label: string; // es. "Gennaio 2024" o "2024"
  shortLabel: string; // es. "Gen" o "'24"
  entrate: number;
  uscite: number;
  bilancioNetto: number;
  canoniStandard?: number;
  ricaviSoggiorni?: number;
}

interface TrendLineChartProps {
  data: TrendDataPoint[];
  title?: string;
  subtitle?: string;
}

export const TrendLineChart: React.FC<TrendLineChartProps> = ({
  data,
  title = 'Andamento Pluriennale e Trend Finanziario',
  subtitle = 'Confronto dinamico: Entrate Totali, Uscite a Carico Proprietà e Bilancio Netto Operativo',
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (!data || data.length === 0) {
    return (
      <div className="p-8 text-center rounded-3xl bg-white dark:bg-[#0b1329] border-2 border-slate-300 dark:border-[#334155] text-slate-600 dark:text-slate-400 font-medium">
        Nessun dato storico disponibile per il periodo selezionato.
      </div>
    );
  }

  // Dimensioni SVG del grafico
  const svgWidth = Math.max(680, data.length * 62);
  const svgHeight = 280;
  const paddingLeft = 65;
  const paddingRight = 30;
  const paddingTop = 25;
  const paddingBottom = 45;

  const chartW = svgWidth - paddingLeft - paddingRight;
  const chartH = svgHeight - paddingTop - paddingBottom;

  // Calcolo Min e Max per la scala Y (considerando anche bilanci negativi)
  const allValues = data.flatMap(d => [d.entrate, d.uscite, d.bilancioNetto]);
  const rawMin = Math.min(0, ...allValues);
  const rawMax = Math.max(100, ...allValues);

  const marginFactor = 1.15;
  const minY = rawMin < 0 ? Math.floor(rawMin * marginFactor) : 0;
  const maxY = Math.ceil(rawMax * marginFactor);
  const yRange = (maxY - minY) || 1;

  // Funzione di conversione coordinate
  const getX = (index: number) => {
    if (data.length <= 1) return paddingLeft + chartW / 2;
    return paddingLeft + (index / (data.length - 1)) * chartW;
  };

  const getY = (val: number) => {
    return paddingTop + chartH - ((val - minY) / yRange) * chartH;
  };

  const zeroY = getY(0);

  // Costruzione percorsi polilinee SVG (SVG Paths)
  const createPath = (key: 'entrate' | 'uscite' | 'bilancioNetto') => {
    return data.map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(d[key]).toFixed(1)}`).join(' ');
  };

  const pathEntrate = createPath('entrate');
  const pathUscite = createPath('uscite');
  const pathBilancio = createPath('bilancioNetto');

  // Linee di griglia Y (4 livelli)
  const gridSteps = 4;
  const yGridLines = Array.from({ length: gridSteps + 1 }, (_, i) => {
    const val = minY + (i / gridSteps) * (maxY - minY);
    const yPos = getY(val);
    return { val, yPos };
  });

  // Punto attivo selezionato / hover (default: ultimo punto disponibile)
  const activePoint = hoveredIdx !== null ? data[hoveredIdx] : data[data.length - 1];

  // Totali e medie per le statistiche
  const totEntrate = data.reduce((sum, d) => sum + d.entrate, 0);
  const totUscite = data.reduce((sum, d) => sum + d.uscite, 0);
  const totNetto = data.reduce((sum, d) => sum + d.bilancioNetto, 0);
  const mediaEntrate = totEntrate / data.length;
  const mediaNetto = totNetto / data.length;

  return (
    <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0b1329] border-2 border-slate-300 dark:border-[#334155] shadow-2xl space-y-4">
      
      {/* Header del Grafico & Indicatori Legenda */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-300 dark:border-[#334155]/60 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-cyan-500/20 text-cyan-700 dark:text-[#06b6d4]">
              <TrendingUp className="w-5 h-5" />
            </div>
            <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">{title}</h3>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">{subtitle}</p>
        </div>

        {/* Legenda Cromatica con Marker */}
        <div className="flex items-center gap-3 flex-wrap text-xs font-mono font-bold">
          <div className="flex items-center gap-1.5 bg-white dark:bg-[#0f172a] px-2.5 py-1 rounded-xl border border-emerald-300 dark:border-emerald-800/60">
            <span className="w-3 h-3 rounded-full bg-emerald-400 border border-white" />
            <span className="text-emerald-700 dark:text-emerald-300">Entrate Totali</span>
          </div>
          <div className="flex items-center gap-1.5 bg-white dark:bg-[#0f172a] px-2.5 py-1 rounded-xl border border-rose-300 dark:border-rose-800/60">
            <span className="w-3 h-3 rounded-sm bg-rose-500 border border-white" />
            <span className="text-rose-700 dark:text-rose-300">Uscite Proprietà</span>
          </div>
          <div className="flex items-center gap-1.5 bg-white dark:bg-[#0f172a] px-2.5 py-1 rounded-xl border border-cyan-300 dark:border-cyan-800/60">
            <span className="w-3.5 h-3.5 rotate-45 bg-[#06b6d4] border border-white" />
            <span className="text-cyan-700 dark:text-cyan-300">Bilancio Netto</span>
          </div>
        </div>
      </div>

      {/* Scheda Dettaglio del Punto Attivo (Mobile-Friendly Card) */}
      {activePoint && (
        <div className="p-3 sm:p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border-2 border-slate-300 dark:border-[#334155] grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-center">
          <div>
            <span className="text-[10px] text-slate-600 dark:text-slate-400 uppercase font-black block">Periodo Rilevato</span>
            <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              <span>{activePoint.label}</span>
            </span>
          </div>

          <div>
            <span className="text-[10px] text-slate-600 dark:text-slate-400 uppercase font-black block">Entrate Totali</span>
            <span className="text-xs sm:text-sm font-black font-mono text-emerald-600 dark:text-emerald-400">
              € {activePoint.entrate.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>

          <div>
            <span className="text-[10px] text-slate-600 dark:text-slate-400 uppercase font-black block">Uscite Proprietà</span>
            <span className="text-xs sm:text-sm font-black font-mono text-rose-600 dark:text-rose-400">
              € {activePoint.uscite.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>

          <div>
            <span className="text-[10px] text-slate-600 dark:text-slate-400 uppercase font-black block">Bilancio Netto</span>
            <span className={`text-xs sm:text-sm font-black font-mono ${activePoint.bilancioNetto >= 0 ? 'text-cyan-700 dark:text-cyan-300' : 'text-rose-600 dark:text-rose-400'}`}>
              € {activePoint.bilancioNetto.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        </div>
      )}

      {/* Grafico SVG a Linee e Punti (Marker) con Scroll Orizzontale Ottimizzato su Mobile */}
      <div className="overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700">
        <div style={{ minWidth: `${svgWidth}px` }} className="relative select-none">
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="w-full h-auto overflow-visible"
          >
            <defs>
              {/* Gradienti di riempimento sottostante opzionali */}
              <linearGradient id="gradientEntrate" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" stopOpacity="0.25" />
                <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
              </linearGradient>
              <linearGradient id="gradientNetto" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.2" />
                <stop offset="100%" stopColor="#06b6d4" stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {/* Linee di griglia orizzontali e valori asse Y */}
            {yGridLines.map((line, idx) => (
              <g key={idx}>
                <line
                  x1={paddingLeft}
                  y1={line.yPos}
                  x2={svgWidth - paddingRight}
                  y2={line.yPos}
                  stroke="var(--chart-grid)"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                  opacity="0.7"
                />
                <text
                  x={paddingLeft - 8}
                  y={line.yPos + 4}
                  textAnchor="end"
                  className="fill-slate-600 dark:fill-slate-400 text-[10px] font-mono font-bold"
                >
                  €{line.val >= 1000 ? `${(line.val / 1000).toFixed(1)}k` : line.val.toFixed(0)}
                </text>
              </g>
            ))}

            {/* Linea Baseline Zero se minY < 0 */}
            {minY < 0 && (
              <line
                x1={paddingLeft}
                y1={zeroY}
                x2={svgWidth - paddingRight}
                y2={zeroY}
                stroke="#64748b"
                strokeWidth="1.5"
                opacity="0.8"
              />
            )}

            {/* LINEA 1: ENTRATE TOTALI (Emerald) */}
            <path
              d={pathEntrate}
              fill="none"
              stroke="#10b981"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="drop-shadow-md"
            />

            {/* LINEA 2: USCITE A CARICO PROPRIETA' (Rose) */}
            <path
              d={pathUscite}
              fill="none"
              stroke="#f43f5e"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="drop-shadow-md"
            />

            {/* LINEA 3: BILANCIO NETTO OPERATIVO (Cyan) */}
            <path
              d={pathBilancio}
              fill="none"
              stroke="#06b6d4"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="4 2"
              className="drop-shadow-md"
            />

            {/* PUNTI & MARKER CON HIT AREA COMODA PER IL TOUCH MOBILE */}
            {data.map((d, i) => {
              const cx = getX(i);
              const cyEntrate = getY(d.entrate);
              const cyUscite = getY(d.uscite);
              const cyNetto = getY(d.bilancioNetto);
              const isHovered = hoveredIdx === i;

              return (
                <g
                  key={d.key}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(i)}
                  onTouchStart={() => setHoveredIdx(i)}
                >
                  {/* Linea verticale guida attiva */}
                  {isHovered && (
                    <line
                      x1={cx}
                      y1={paddingTop}
                      x2={cx}
                      y2={paddingTop + chartH}
                      stroke="#06b6d4"
                      strokeWidth="1.5"
                      strokeDasharray="2 2"
                      opacity="0.75"
                    />
                  )}

                  {/* Marker Entrate: Cerchio */}
                  <circle
                    cx={cx}
                    cy={cyEntrate}
                    r={isHovered ? 6.5 : 4.5}
                    fill="#10b981"
                    stroke="var(--chart-marker-stroke)"
                    strokeWidth="2"
                    className="transition-all duration-150"
                  />

                  {/* Marker Uscite: Quadrato */}
                  <rect
                    x={cx - (isHovered ? 5.5 : 4)}
                    y={cyUscite - (isHovered ? 5.5 : 4)}
                    width={isHovered ? 11 : 8}
                    height={isHovered ? 11 : 8}
                    fill="#f43f5e"
                    stroke="var(--chart-marker-stroke)"
                    strokeWidth="2"
                    className="transition-all duration-150"
                  />

                  {/* Marker Bilancio Netto: Rombetto / Diamante */}
                  <polygon
                    points={`${cx},${cyNetto - (isHovered ? 7 : 5)} ${cx + (isHovered ? 7 : 5)},${cyNetto} ${cx},${cyNetto + (isHovered ? 7 : 5)} ${cx - (isHovered ? 7 : 5)},${cyNetto}`}
                    fill="#06b6d4"
                    stroke="var(--chart-marker-stroke)"
                    strokeWidth="2"
                    className="transition-all duration-150"
                  />

                  {/* Etichette asse X (Mese / Anno) ben leggibili */}
                  <text
                    x={cx}
                    y={paddingTop + chartH + 20}
                    textAnchor="middle"
                    className={`text-[10px] font-mono font-bold transition-colors ${
                      isHovered ? 'fill-cyan-700 dark:fill-cyan-300 font-black' : 'fill-slate-600 dark:fill-slate-400'
                    }`}
                  >
                    {d.shortLabel}
                  </text>
                  
                  {/* Anno di riferimento piccolo sotto la label */}
                  {d.label.includes(' ') && (
                    <text
                      x={cx}
                      y={paddingTop + chartH + 32}
                      textAnchor="middle"
                      className="fill-slate-500 text-[8px] font-mono"
                    >
                      {d.label.split(' ')[1]}
                    </text>
                  )}

                  {/* Hit area invisibile allargata per facilitare tocco da smartphone */}
                  <rect
                    x={cx - 20}
                    y={paddingTop}
                    width={40}
                    height={chartH + 30}
                    fill="transparent"
                  />
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Riepilogo Sintetico Medie Storiche */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-300 dark:border-[#334155]/60 text-xs">
        <div className="p-2.5 rounded-xl bg-white dark:bg-[#0f172a] border border-slate-300 dark:border-[#334155] flex items-center justify-between">
          <span className="text-slate-600 dark:text-slate-400">Media Entrate Periodo:</span>
          <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
            € {mediaEntrate.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        </div>

        <div className="p-2.5 rounded-xl bg-white dark:bg-[#0f172a] border border-slate-300 dark:border-[#334155] flex items-center justify-between">
          <span className="text-slate-600 dark:text-slate-400">Totale Uscite Proprietà:</span>
          <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
            € {totUscite.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        </div>

        <div className="p-2.5 rounded-xl bg-white dark:bg-[#0f172a] border border-slate-300 dark:border-[#334155] flex items-center justify-between">
          <span className="text-slate-600 dark:text-slate-400">Media Netto Operativo:</span>
          <span className={`font-mono font-bold ${mediaNetto >= 0 ? 'text-cyan-700 dark:text-cyan-300' : 'text-rose-600 dark:text-rose-400'}`}>
            € {mediaNetto.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        </div>
      </div>

    </div>
  );
};
