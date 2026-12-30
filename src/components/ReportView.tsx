import React, { useState } from 'react';
import {
  Check,
  ClipboardList,
  Copy,
  FileCheck2,
  Info,
  Landmark,
  Printer,
  Stethoscope,
} from 'lucide-react';
import type { ClaimReport, CoverageItem, PublicProgram } from '../../shared/types';
import { PUBLIC_PROGRAM_LABELS } from '../../shared/promptBuilder';

interface ReportViewProps {
  report: ClaimReport;
  checkedPublicPrograms?: PublicProgram[];
  demoLabel?: string | null;
}

const STATUS_STYLE: Record<CoverageItem['status'], { badge: string; label: string }> = {
  covered: { badge: 'bg-emerald-100 text-emerald-800', label: '通常屬保障範圍' },
  check: { badge: 'bg-amber-100 text-amber-800', label: '須視條款與實際認定' },
  unlikely: { badge: 'bg-slate-100 text-slate-600', label: '可能屬除外或不給付' },
};

function formatRange(low: number, high: number): string {
  if (low === high) return `NT$ ${low.toLocaleString('zh-TW')}`;
  return `NT$ ${low.toLocaleString('zh-TW')} ～ ${high.toLocaleString('zh-TW')}`;
}

export const ReportView: React.FC<ReportViewProps> = ({
  report,
  checkedPublicPrograms = [],
  demoLabel,
}) => {
  const [checkedAlign, setCheckedAlign] = useState<Record<number, boolean>>({});
  const [copied, setCopied] = useState(false);

  const selectedLabels = new Set(
    checkedPublicPrograms.map((p) => PUBLIC_PROGRAM_LABELS[p])
  );

  const toggleAlign = (idx: number) => {
    setCheckedAlign((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const copySummary = async () => {
    const lines = [
      `【保單理賠小幫手】${report.headline}`,
      ...(report.estimateRange
        ? [
            `試算參考區間（非保證給付）：${formatRange(
              report.estimateRange.low,
              report.estimateRange.high
            )}`,
          ]
        : []),
      '',
      '【保障與理賠項目】',
      ...report.coverageItems.map((c) => `- ${c.itemName}：${c.summary}`),
      ...(report.clinicAlignment.length > 0
        ? [
            '',
            report.scenario === 'before_care'
              ? '【就醫前與醫院／診所對齊的事】'
              : '【送件前核對診斷書與單據】',
            ...report.clinicAlignment.map((a) => `- [ ] ${a.topic}：${a.detail}`),
          ]
        : []),
      ...(report.requiredDocuments.length > 0
        ? ['', '【需要準備的資料】', ...report.requiredDocuments.map((d) => `- ${d}`)]
        : []),
      '',
      '【公私保障提醒】',
      ...report.publicBenefitReminders.map((p) => `- ${p.program}：${p.applicableHint}`),
      '',
      '※ 本工具僅供就醫與申請理賠前之參考整理，非保證給付。實際給付以保單條款原文、醫師客觀診斷及保險公司最終核定為準。',
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      // Ignore clipboard failures in restricted browsers
    }
  };

  return (
    <article id="claim-report" aria-label="整理結果" className="space-y-5">
      {/* Top Summary Card */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-7 space-y-4 print-break-avoid">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-5">
          <div className="space-y-2 flex-1">
            {demoLabel && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 text-xs font-bold">
                {demoLabel}
              </span>
            )}
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 leading-snug">
              {report.headline}
            </h2>
          </div>

          {report.estimateRange && (
            <div className="md:w-72 shrink-0 rounded-2xl bg-teal-50/80 border border-teal-200/80 p-4 space-y-1">
              <div className="text-xs font-bold text-teal-800">
                試算參考區間（依現有資料估算，非保證給付）
              </div>
              <div className="text-2xl font-black text-slate-900 tracking-tight">
                {formatRange(report.estimateRange.low, report.estimateRange.high)}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {report.estimateRange.note}
              </p>
            </div>
          )}
        </div>

        {/* Friendly missing-info tip */}
        {!report.hasFullPolicyDetails && report.missingInfoTip && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200/90 px-4 py-3 flex items-start gap-2.5 text-sm text-amber-950">
            <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed">{report.missingInfoTip}</p>
          </div>
        )}

        <div className="no-print flex flex-wrap gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            列印 / 存成 PDF
          </button>
          <button
            type="button"
            onClick={copySummary}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                已複製重點清單
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                複製重點清單
              </>
            )}
          </button>
        </div>
      </div>

      {/* Card 1: Coverage Items */}
      {report.coverageItems.length > 0 && (
        <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-7 space-y-4 print-break-avoid">
          <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-teal-700" aria-hidden="true" />
            {report.scenario === 'understand'
              ? '哪些醫療狀況在你的保障範圍'
              : '保障範圍與可申請項目'}
          </h3>

          <div className="divide-y divide-slate-100">
            {report.coverageItems.map((item, idx) => {
              const st = STATUS_STYLE[item.status] || STATUS_STYLE.check;
              const hasRange =
                item.estimatedLow !== undefined && item.estimatedHigh !== undefined;
              return (
                <div key={idx} className="py-3.5 first:pt-1 last:pb-1 space-y-1.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${st.badge}`}>
                        {st.label}
                      </span>
                      <h4 className="font-bold text-slate-900">{item.itemName}</h4>
                    </div>
                    {hasRange && (
                      <span className="text-sm font-black text-slate-900">
                        {formatRange(item.estimatedLow!, item.estimatedHigh!)}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-600 leading-relaxed">{item.summary}</p>
                  {item.clauseNote && (
                    <p className="text-xs text-slate-500">{item.clauseNote}</p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Card 2: Clinic Alignment (before_care / after_care) */}
      {report.clinicAlignment.length > 0 && (
        <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-7 space-y-3 print-break-avoid">
          <div>
            <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
              <Stethoscope className="w-5 h-5 text-teal-700" aria-hidden="true" />
              {report.scenario === 'before_care'
                ? '就醫前，建議和醫院／診所對齊的事'
                : '送件前，幫你核對診斷書與單據'}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              僅為確認實際醫療行為與文件記載一致，醫療方式完全尊重醫師專業判斷。
            </p>
          </div>

          <ul className="space-y-2.5">
            {report.clinicAlignment.map((item, idx) => {
              const checked = Boolean(checkedAlign[idx]);
              return (
                <li key={idx}>
                  <label className="flex items-start gap-3 cursor-pointer rounded-2xl p-3 bg-slate-50/80 hover:bg-teal-50/50 transition-colors">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleAlign(idx)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                    />
                    <span className={checked ? 'opacity-50 line-through' : ''}>
                      <span className="block text-sm font-bold text-slate-900">{item.topic}</span>
                      <span className="block text-xs sm:text-sm text-slate-600 mt-0.5 leading-relaxed">
                        {item.detail}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Card 3: Required Documents & Next Steps */}
      {(report.requiredDocuments.length > 0 || report.nextSteps.length > 0) && (
        <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-7 print-break-avoid">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {report.requiredDocuments.length > 0 && (
              <div className="space-y-2.5">
                <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <FileCheck2 className="w-5 h-5 text-teal-700" aria-hidden="true" />
                  需要準備的資料
                </h3>
                <ul className="space-y-2">
                  {report.requiredDocuments.map((doc, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-700">
                      <span className="w-1.5 h-1.5 rounded-full bg-teal-600 mt-2 shrink-0" />
                      <span>{doc}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {report.nextSteps.length > 0 && (
              <div className="space-y-2.5">
                <h3 className="text-base font-black text-slate-900">接下來可以這樣做</h3>
                <ol className="space-y-2">
                  {report.nextSteps.map((step, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-700">
                      <span className="w-5 h-5 rounded-full bg-teal-50 text-teal-800 text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Card 4: Public & Group Insurance Reminders */}
      {report.publicBenefitReminders.length > 0 && (
        <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-7 space-y-3 print-break-avoid">
          <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
            <Landmark className="w-5 h-5 text-teal-700" aria-hidden="true" />
            公私保障一併核對
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {report.publicBenefitReminders.map((item, idx) => {
              const highlighted = selectedLabels.has(item.program);
              return (
                <div
                  key={idx}
                  className={`rounded-2xl border p-3.5 space-y-1 ${
                    highlighted
                      ? 'bg-teal-50/60 border-teal-300/80'
                      : 'bg-slate-50 border-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-teal-800">{item.program}</span>
                    {highlighted && (
                      <span className="px-1.5 py-0.5 rounded bg-teal-700 text-white text-[10px] font-bold">
                        已勾選
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.applicableHint}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Expert-reviewed legal disclaimer */}
      <p className="text-center text-xs text-slate-500 leading-relaxed px-4 pt-1">
        本工具僅供就醫與申請理賠前之參考整理，非保險招攬、法律或醫療意見；分析檔案僅供即時判讀，伺服器不留存亦不作模型訓練。實際給付以保單條款原文、醫師客觀診斷及保險公司最終核定為準。本工具與壽險公會「保險存摺」及各保險公司均無合作或系統介接。
      </p>
    </article>
  );
};
