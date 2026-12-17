import React from 'react';
import { Minus, Square, X } from 'lucide-react';

export const TitleBar: React.FC = () => {
  return (
    <header className="h-9 bg-[#111318] border-b border-[#1e232d] flex items-center justify-between px-3 select-none app-drag shrink-0">
      <div className="flex items-center gap-2">
        <div className="w-5 h-5 rounded-md bg-gradient-to-br from-sky-400 to-blue-600 flex items-center justify-center text-[11px] font-bold text-white shadow-sm">
          L
        </div>
        <span className="text-xs font-semibold tracking-wide text-[#cfd6e2]">LlamaDeck</span>
      </div>

      <div className="flex items-center app-no-drag -mr-3">
        <button
          onClick={() => window.api?.window.minimize()}
          className="w-11 h-9 flex items-center justify-center text-[#8b95a5] hover:bg-[#232834] hover:text-white transition-colors"
          aria-label="最小化"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => window.api?.window.maximize()}
          className="w-11 h-9 flex items-center justify-center text-[#8b95a5] hover:bg-[#232834] hover:text-white transition-colors"
          aria-label="最大化"
        >
          <Square className="w-3 h-3" />
        </button>
        <button
          onClick={() => window.api?.window.close()}
          className="w-11 h-9 flex items-center justify-center text-[#8b95a5] hover:bg-red-500/85 hover:text-white transition-colors"
          aria-label="關閉"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
};
