import React from 'react';
import { ArrowRight, PlayCircle } from 'lucide-react';
import type { DemoScenario, ScenarioMode } from '../../shared/types';
import { DEMO_SCENARIOS } from '../data/demoScenarios';

interface LandingDemoProps {
  onSelectDemo: (demo: DemoScenario) => void;
}

const DEMO_META: Record<ScenarioMode, { title: string; hint: string }> = {
  understand: { title: '了解保障', hint: '只上傳保險存摺清單' },
  before_care: { title: '就醫前確認', hint: '門診切大腸息肉' },
  after_care: { title: '準備申請理賠', hint: '住院微創手術收據' },
};

export const LandingDemo: React.FC<LandingDemoProps> = ({ onSelectDemo }) => {
  return (
    <section
      className="no-print rounded-2xl border border-teal-200/80 bg-teal-50/50 p-4 sm:p-5 space-y-3"
      aria-label="免上傳先看範例結果"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-teal-900">
          <PlayCircle className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
          免上傳・先看範例結果
        </span>
        <span className="text-[11px] text-slate-500">
          定稿後將補上影片操作引導
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {DEMO_SCENARIOS.map((demo) => {
          const meta = DEMO_META[demo.scenario];
          return (
            <button
              key={demo.id}
              type="button"
              onClick={() => onSelectDemo(demo)}
              className="group flex items-center justify-between gap-2 text-left px-3.5 py-2.5 rounded-xl border border-teal-200/70 bg-white hover:border-teal-600 hover:shadow-sm transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900">{meta.title}</div>
                <div className="text-[11px] text-slate-500 truncate mt-0.5">{meta.hint}</div>
              </div>
              <ArrowRight
                className="w-3.5 h-3.5 text-teal-700 shrink-0 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </button>
          );
        })}
      </div>
    </section>
  );
};
