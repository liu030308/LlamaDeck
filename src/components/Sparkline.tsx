import React from 'react';

interface SparklineProps {
  data: number[];
  color: string;
  max?: number;
  height?: number;
}

export const Sparkline: React.FC<SparklineProps> = ({ data, color, max = 100, height = 34 }) => {
  const width = 220;
  const points = data.length > 1 ? data : [0, 0];
  const stepX = width / Math.max(1, points.length - 1);

  const coords = points.map((val, idx) => {
    const x = idx * stepX;
    const clamped = Math.max(0, Math.min(max, val));
    const y = height - 3 - (clamped / max) * (height - 6);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const polylinePoints = coords.join(' ');
  const areaPoints = `0,${height} ${polylinePoints} ${width},${height}`;
  const gradId = `grad-${color.replace(/[^a-zA-Z0-9]/g, '')}`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full overflow-visible"
      style={{ height }}
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.25" />
          <stop offset="100%" stopColor={color} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <polygon points={areaPoints} fill={`url(#${gradId})`} />
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={polylinePoints}
      />
    </svg>
  );
};

interface BarDatum {
  label: string;
  input: number;
  output: number;
  total: number;
}

interface TokenBarChartProps {
  data: BarDatum[];
}

export const TokenBarChart: React.FC<TokenBarChartProps> = ({ data }) => {
  const maxVal = Math.max(100, ...data.map((d) => d.total));
  const yTicks = [maxVal, Math.round(maxVal * 0.66), Math.round(maxVal * 0.33), 0];

  return (
    <div className="w-full h-44 flex gap-3 pt-2">
      {/* Y axis */}
      <div className="flex flex-col justify-between text-[11px] text-[#647082] font-mono pr-1 pb-5 select-none">
        {yTicks.map((t, i) => (
          <span key={i} className="text-right">
            {t >= 1000 ? `${(t / 1000).toFixed(1)}k` : t}
          </span>
        ))}
      </div>

      {/* Bars area */}
      <div className="flex-1 flex flex-col">
        <div className="relative flex-1 flex items-end justify-around gap-2 border-b border-[#262b36]">
          {/* Horizontal grid lines */}
          <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
            {[0, 1, 2].map((i) => (
              <div key={i} className="w-full border-t border-[#232833]/70" />
            ))}
          </div>

          {data.map((item) => {
            const totalPct = Math.max(item.total > 0 ? 4 : 0, (item.total / maxVal) * 100);
            const inputRatio = item.total > 0 ? (item.input / item.total) * 100 : 0;
            const outputRatio = item.total > 0 ? (item.output / item.total) * 100 : 0;

            return (
              <div
                key={item.label}
                className="group relative flex-1 max-w-[38px] h-full flex items-end justify-center z-10"
              >
                {/* Hover tooltip */}
                <div className="opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity absolute -top-12 left-1/2 -translate-x-1/2 whitespace-nowrap bg-[#0d1015] border border-[#2f3644] rounded-lg px-2.5 py-1.5 text-[11px] shadow-xl z-20">
                  <div className="text-[#9ca3af] font-medium">{item.label}</div>
                  <div className="text-emerald-400">輸入: {item.input.toLocaleString()}</div>
                  <div className="text-blue-400">輸出: {item.output.toLocaleString()}</div>
                </div>

                <div
                  className="w-4 rounded-t-md overflow-hidden flex flex-col justify-end transition-all duration-300 bg-[#232833]"
                  style={{ height: `${totalPct}%` }}
                >
                  {item.output > 0 && (
                    <div
                      className="w-full bg-blue-500/90"
                      style={{ height: `${outputRatio}%` }}
                    />
                  )}
                  {item.input > 0 && (
                    <div
                      className="w-full bg-emerald-500/90"
                      style={{ height: `${inputRatio}%` }}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* X axis labels */}
        <div className="flex justify-around gap-2 pt-1.5 text-[11px] text-[#647082] font-mono">
          {data.map((item) => (
            <span key={item.label} className="truncate text-center flex-1">
              {item.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};
