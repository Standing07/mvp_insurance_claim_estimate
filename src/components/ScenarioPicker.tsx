import React from 'react';
import { ArrowRight, BookOpen, FileCheck2, Stethoscope } from 'lucide-react';
import type { ScenarioMode } from '../../shared/types';

interface ScenarioPickerProps {
  onSelect: (scenario: ScenarioMode) => void;
}

export const SCENARIO_META: Record<
  ScenarioMode,
  { title: string; subtitle: string; icon: React.ReactNode }
> = {
  understand: {
    title: '我想更了解我的保險保障',
    subtitle: '盤點手上的保單，看懂哪些狀況通常有賠',
    icon: <BookOpen className="w-5 h-5" aria-hidden="true" />,
  },
  before_care: {
    title: '我即將從事醫療行為',
    subtitle: '先評估可能權益，整理就醫前要確認的事項',
    icon: <Stethoscope className="w-5 h-5" aria-hidden="true" />,
  },
  after_care: {
    title: '我準備申請理賠',
    subtitle: '依單據試算可能理賠項目與金額，核對必備申請文件',
    icon: <FileCheck2 className="w-5 h-5" aria-hidden="true" />,
  },
};

const ORDER: ScenarioMode[] = ['understand', 'before_care', 'after_care'];

export const ScenarioPicker: React.FC<ScenarioPickerProps> = ({ onSelect }) => {
  return (
    <section aria-labelledby="scenario-heading" className="no-print space-y-3">
      <h2 id="scenario-heading" className="text-sm font-bold text-slate-600 text-center">
        請選擇你現在的情境，進入下一步
      </h2>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        {ORDER.map((mode) => {
          const item = SCENARIO_META[mode];
          return (
            <button
              key={mode}
              type="button"
              onClick={() => onSelect(mode)}
              className="group flex flex-col justify-between text-left rounded-2xl p-5 border border-slate-200 bg-white text-slate-800 hover:border-teal-600 hover:shadow-md hover:shadow-teal-700/10 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
            >
              <div>
                <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 group-hover:bg-teal-700 group-hover:text-white flex items-center justify-center mb-3.5 transition-colors">
                  {item.icon}
                </div>
                <div className="font-bold text-base leading-snug text-slate-900">
                  {item.title}
                </div>
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                  {item.subtitle}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-teal-700">
                <span>開始</span>
                <ArrowRight
                  className="w-4 h-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
