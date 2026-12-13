import { useState } from 'react';
import { formatMonthMalay } from '../types/discipline';

export interface MonthlyDatum {
  month: string;
  count: number;
  ringan: number;
  sederhana: number;
  berat: number;
}

export interface CategoryDatum {
  category: string;
  count: number;
}

export function MonthlyCasesChart({ data }: { data: MonthlyDatum[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center border border-dashed border-slate-200 rounded-lg bg-slate-50/50 text-sm text-slate-500">
        Tiada data bulanan untuk dipaparkan.
      </div>
    );
  }

  const maxCount = Math.max(...data.map((d) => d.count), 4);
  const yTicks = [0, Math.ceil(maxCount / 2), maxCount];

  return (
    <div className="relative overflow-x-auto">
      <div className="min-w-[300px]">
        <div className="h-64 flex items-end gap-2 sm:gap-4 pt-10 pb-2 px-2">
          {/* Y-axis scale */}
          <div className="h-full flex flex-col justify-between text-[11px] font-mono tabular-nums text-slate-400 pr-2 border-r border-slate-200 select-none">
            {[...yTicks].reverse().map((tick, i) => (
              <span key={i}>{tick}</span>
            ))}
          </div>

          {/* Bars */}
          <div className="flex-1 h-full flex items-end justify-around gap-2 sm:gap-3 relative">
            {/* Subtle gridlines */}
            <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
              <div className="border-t border-slate-100 w-full" />
              <div className="border-t border-slate-100 w-full" />
              <div className="border-t border-slate-200 w-full" />
            </div>

            {data.map((item, idx) => {
              const heightPct = maxCount > 0 ? Math.max((item.count / maxCount) * 100, item.count > 0 ? 8 : 0) : 0;
              const isHovered = hoveredIdx === idx;
              const tooltipAlign =
                idx === 0
                  ? 'left-0'
                  : idx === data.length - 1
                  ? 'right-0'
                  : 'left-1/2 -translate-x-1/2';
              return (
                <div
                  key={item.month}
                  className="relative flex-1 max-w-[64px] h-full flex flex-col justify-end items-center group z-10"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => setHoveredIdx(isHovered ? null : idx)}
                >
                  {isHovered && (
                    <div
                      className={`absolute -top-11 ${tooltipAlign} bg-[#0F2544] text-white text-xs rounded-md px-2.5 py-1.5 whitespace-nowrap shadow-sm z-20 pointer-events-none`}
                    >
                      <div className="font-semibold tabular-nums">{item.count} kes</div>
                      <div className="text-[10px] text-slate-300 tabular-nums">
                        Berat: {item.berat} · Sederhana: {item.sederhana}
                      </div>
                    </div>
                  )}

                  <span className="text-[11px] font-mono tabular-nums font-medium text-slate-600 mb-1">
                    {item.count}
                  </span>
                  <div className="w-full max-w-[36px] h-[calc(100%-20px)] flex items-end">
                    <div
                      className={`w-full rounded-t-md transition-colors duration-150 cursor-pointer ${
                        isHovered ? 'bg-[#1E3A8A]' : 'bg-[#0F2544]'
                      }`}
                      style={{ height: `${heightPct}%` }}
                      role="img"
                      aria-label={`${formatMonthMalay(item.month)}: ${item.count} kes`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* X-axis month labels */}
        <div className="flex items-center gap-2 sm:gap-4 px-2 pt-2 border-t border-slate-200">
          <div className="w-7 shrink-0" />
          <div className="flex-1 flex justify-around gap-2 sm:gap-3">
            {data.map((item) => (
              <div
                key={item.month}
                className="flex-1 max-w-[64px] text-center text-[11px] font-medium text-slate-600 truncate"
              >
                {formatMonthMalay(item.month)}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function CategoryBreakdownChart({
  data,
  total,
}: {
  data: CategoryDatum[];
  total: number;
}) {
  if (data.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center border border-dashed border-slate-200 rounded-lg bg-slate-50/50 text-sm text-slate-500">
        Tiada rekod kategori kes lagi.
      </div>
    );
  }

  const maxCount = Math.max(...data.map((d) => d.count), 1);

  return (
    <div className="space-y-3.5">
      {data.map((item, idx) => {
        const widthPct = Math.round((item.count / maxCount) * 100);
        const sharePct = total > 0 ? Math.round((item.count / total) * 100) : 0;
        const barColor =
          idx === 0
            ? 'bg-[#0F2544]'
            : idx === 1
            ? 'bg-[#1E3A8A]'
            : idx === 2
            ? 'bg-[#334155]'
            : 'bg-slate-500';

        return (
          <div key={item.category} className="space-y-1.5">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="font-medium text-slate-800 truncate">
                {item.category}
              </span>
              <span className="font-mono tabular-nums text-slate-600 shrink-0">
                {item.count} kes ({sharePct}%)
              </span>
            </div>
            <div className="h-2.5 w-full bg-slate-100 rounded-sm overflow-hidden">
              <div
                className={`h-full ${barColor} rounded-sm transition-all duration-300`}
                style={{ width: `${Math.max(widthPct, item.count > 0 ? 4 : 0)}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function SeverityDistributionChart({
  ringan,
  sederhana,
  berat,
}: {
  ringan: number;
  sederhana: number;
  berat: number;
}) {
  const total = ringan + sederhana + berat;
  const segments = [
    { label: 'Ringan', count: ringan, color: '#334155', textClass: 'text-slate-700' },
    { label: 'Sederhana', count: sederhana, color: '#D97706', textClass: 'text-amber-700' },
    { label: 'Berat', count: berat, color: '#DC2626', textClass: 'text-red-700' },
  ];

  // SVG Donut math
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let offsetAccumulator = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke="#E2E8F0"
            strokeWidth="16"
          />
          {total > 0 &&
            segments.map((seg) => {
              const fraction = seg.count / total;
              const dashLength = fraction * circumference;
              const dashOffset = -offsetAccumulator;
              offsetAccumulator += dashLength;
              if (seg.count === 0) return null;
              return (
                <circle
                  key={seg.label}
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="16"
                  strokeDasharray={`${dashLength} ${circumference}`}
                  strokeDashoffset={dashOffset}
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-2xl font-bold text-slate-900 tabular-nums">
            {total}
          </span>
          <span className="text-[11px] text-slate-500">Jumlah Kes</span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-3">
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round((seg.count / total) * 100) : 0;
          return (
            <div
              key={seg.label}
              className="flex items-center justify-between py-2 border-b border-slate-100 last:border-b-0 text-sm"
            >
              <div className="flex items-center gap-2.5">
                <span
                  className="w-3 h-3 rounded-sm shrink-0"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="font-medium text-slate-800">{seg.label}</span>
              </div>
              <div className="font-mono tabular-nums text-xs text-slate-600">
                <span className={`font-semibold ${seg.textClass}`}>{seg.count}</span>{' '}
                ({pct}%)
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
