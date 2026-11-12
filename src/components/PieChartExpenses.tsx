/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Euro, PieChart as PieChartIcon } from 'lucide-react';

export interface ExpenseSlice {
  key: string;
  label: string;
  value: number;
  color: string;
  count: number;
  quotaInquilini: number;
  quotaProprietario: number;
  icon?: string;
}

interface PieChartExpensesProps {
  slices: ExpenseSlice[];
  totalValue: number;
  title?: string;
  subtitle?: string;
}

export const PieChartExpenses: React.FC<PieChartExpensesProps> = ({
  slices,
  totalValue,
  title = 'Ripartizione Spese per Categoria',
  subtitle = 'Incidenza percentuale su totale costi rilevati',
}) => {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  // Filtra solo fette con valore > 0 per il rendering grafico
  const activeSlices = slices.filter(s => s.value > 0);

  // Coordinate centro e raggi SVG
  const size = 260;
  const center = size / 2;
  const radius = 100;
  const innerRadius = 60; // Donut hole

  // Calcolo archi SVG
  let cumulativeAngle = 0;
  const paths = activeSlices.map(slice => {
    const sliceAngle = totalValue > 0 ? (slice.value / totalValue) * 360 : 0;
    const startAngle = cumulativeAngle;
    const endAngle = cumulativeAngle + sliceAngle;
    cumulativeAngle += sliceAngle;

    // Converti angoli in coordinate cartesiane (partendo dall'alto a 0°, senso orario)
    const startRad = ((startAngle - 90) * Math.PI) / 180;
    const endRad = ((endAngle - 90) * Math.PI) / 180;

    const x1 = center + radius * Math.cos(startRad);
    const y1 = center + radius * Math.sin(startRad);
    const x2 = center + radius * Math.cos(endRad);
    const y2 = center + radius * Math.sin(endRad);

    const x3 = center + innerRadius * Math.cos(endRad);
    const y3 = center + innerRadius * Math.sin(endRad);
    const x4 = center + innerRadius * Math.cos(startRad);
    const y4 = center + innerRadius * Math.sin(startRad);

    const largeArcFlag = sliceAngle > 180 ? 1 : 0;

    // Se la fetta copre quasi o l'intero cerchio (360°), usiamo due semi-archi per evitare bug SVG
    let d = '';
    if (sliceAngle >= 359.9) {
      d = `
        M ${center} ${center - radius}
        A ${radius} ${radius} 0 1 0 ${center} ${center + radius}
        A ${radius} ${radius} 0 1 0 ${center} ${center - radius}
        M ${center} ${center - innerRadius}
        A ${innerRadius} ${innerRadius} 0 1 1 ${center} ${center + innerRadius}
        A ${innerRadius} ${innerRadius} 0 1 1 ${center} ${center - innerRadius}
        Z
      `;
    } else {
      d = `
        M ${x1} ${y1}
        A ${radius} ${radius} 0 ${largeArcFlag} 1 ${x2} ${y2}
        L ${x3} ${y3}
        A ${innerRadius} ${innerRadius} 0 ${largeArcFlag} 0 ${x4} ${y4}
        Z
      `;
    }

    const percentage = totalValue > 0 ? ((slice.value / totalValue) * 100).toFixed(1) : '0';

    return {
      slice,
      d,
      percentage,
      startAngle,
      endAngle,
    };
  });

  const activeHoveredSlice = hoveredKey ? slices.find(s => s.key === hoveredKey) : null;
  const hoveredPercentage = (activeHoveredSlice && totalValue > 0)
    ? ((activeHoveredSlice.value / totalValue) * 100).toFixed(1)
    : null;

  return (
    <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0b1329] border-2 border-slate-300 dark:border-[#334155] shadow-2xl space-y-4">
      {/* Intestazione */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-300 dark:border-[#334155]/70 pb-3">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-cyan-500/20 text-cyan-700 dark:text-[#06b6d4]">
            <PieChartIcon className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white">{title}</h3>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 font-medium">{subtitle}</p>
          </div>
        </div>
        <div className="text-right">
          <span className="text-[10px] uppercase font-bold text-slate-600 dark:text-slate-400 block">Totale Spese Rilevate</span>
          <span className="text-base font-black font-mono text-emerald-600 dark:text-emerald-400">
            € {totalValue.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Grafico Donut SVG Interattivo */}
        <div className="lg:col-span-5 flex flex-col items-center justify-center relative">
          <svg
            viewBox={`0 0 ${size} ${size}`}
            className="w-56 h-56 sm:w-64 sm:h-64 drop-shadow-lg select-none"
          >
            {/* Cerchio di sfondo se vuoto */}
            {activeSlices.length === 0 ? (
              <circle
                cx={center}
                cy={center}
                r={radius}
                fill="none"
                stroke="var(--border-strong)"
                strokeWidth={radius - innerRadius}
              />
            ) : (
              paths.map(({ slice, d }) => {
                const isHovered = hoveredKey === slice.key;
                return (
                  <path
                    key={slice.key}
                    d={d}
                    fill={slice.color}
                    className="transition-all duration-200 cursor-pointer"
                    style={{
                      opacity: hoveredKey ? (isHovered ? 1 : 0.45) : 0.9,
                      transform: isHovered ? 'scale(1.03)' : 'scale(1)',
                      transformOrigin: `${center}px ${center}px`,
                      filter: isHovered ? 'drop-shadow(0 0 8px rgba(255,255,255,0.3))' : 'none',
                    }}
                    onMouseEnter={() => setHoveredKey(slice.key)}
                    onMouseLeave={() => setHoveredKey(null)}
                  />
                );
              })
            )}

            {/* Testo centrale Donut */}
            <g className="pointer-events-none">
              <text
                x={center}
                y={center - 8}
                textAnchor="middle"
                className="fill-slate-600 dark:fill-slate-400 text-[10px] font-bold uppercase tracking-wider"
              >
                {activeHoveredSlice ? activeHoveredSlice.label : 'Totale'}
              </text>
              <text
                x={center}
                y={center + 14}
                textAnchor="middle"
                className="fill-slate-900 dark:fill-white font-mono font-black text-sm"
              >
                {activeHoveredSlice
                  ? `€ ${activeHoveredSlice.value.toFixed(2)}`
                  : `€ ${totalValue.toFixed(0)}`}
              </text>
              {hoveredPercentage && (
                <text
                  x={center}
                  y={center + 28}
                  textAnchor="middle"
                  className="fill-cyan-600 dark:fill-cyan-400 font-mono font-bold text-[11px]"
                >
                  {hoveredPercentage}%
                </text>
              )}
            </g>
          </svg>

          <span className="text-[10px] text-slate-600 dark:text-slate-400 mt-2 font-medium">
            Passa il mouse o tocca gli spicchi per evidenziare la categoria
          </span>
        </div>

        {/* Tabella Dettagliata Percentuali e Ripartizione */}
        <div className="lg:col-span-7 space-y-2">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-300 dark:border-[#334155] text-slate-600 dark:text-slate-400 text-[10px] font-black uppercase tracking-wider">
                  <th className="py-2 px-2.5">Categoria</th>
                  <th className="py-2 px-2 text-right">Importo</th>
                  <th className="py-2 px-2 text-center">Incidenza</th>
                  <th className="py-2 px-2 text-center">Atti/Fatture</th>
                  <th className="py-2 px-2 text-right">A Carico Inquilini</th>
                  <th className="py-2 px-2.5 text-right">A Carico Proprietà</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#334155]/40 font-mono">
                {slices.map((slice) => {
                  const pct = totalValue > 0 ? (slice.value / totalValue) * 100 : 0;
                  const isHovered = hoveredKey === slice.key;

                  return (
                    <tr
                      key={slice.key}
                      onMouseEnter={() => setHoveredKey(slice.key)}
                      onMouseLeave={() => setHoveredKey(null)}
                      className={`transition cursor-pointer ${
                        isHovered ? 'bg-slate-100 dark:bg-[#1e293b] font-bold text-slate-900 dark:text-white' : 'hover:bg-slate-100/70 dark:hover:bg-[#0f172a]/70 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <td className="py-2 px-2.5 font-sans font-black flex items-center gap-2">
                        <span
                          className="w-3 h-3 rounded-md flex-shrink-0 border border-white/20"
                          style={{ backgroundColor: slice.color }}
                        />
                        <span className="text-slate-900 dark:text-white text-xs">{slice.label}</span>
                      </td>
                      <td className="py-2 px-2 text-right font-black text-slate-900 dark:text-white">
                        € {slice.value.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-2 px-2 text-center font-bold">
                        <span
                          className="px-2 py-0.5 rounded-lg text-[11px] border"
                          style={{
                            color: slice.color,
                            backgroundColor: `${slice.color}15`,
                            borderColor: `${slice.color}40`,
                          }}
                        >
                          {pct.toFixed(1)}%
                        </span>
                      </td>
                      <td className="py-2 px-2 text-center text-slate-600 dark:text-slate-400 font-bold">
                        {slice.count}
                      </td>
                      <td className="py-2 px-2 text-right text-cyan-700 dark:text-cyan-300">
                        € {slice.quotaInquilini.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-2 px-2.5 text-right text-amber-700 dark:text-amber-300">
                        € {slice.quotaProprietario.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
