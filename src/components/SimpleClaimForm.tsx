import React, { useState } from 'react';
import {
  Check,
  FileText,
  Film,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  ClaimInput,
  DocumentRole,
  EntryMode,
  ProxyStatus,
  PublicProgram,
  ScenarioMode,
  UploadedDoc,
} from '../../shared/types';
import { formatBytes, processUploadedFile } from '../utils/fileHelper';

interface SimpleClaimFormProps {
  entryMode: EntryMode;
  vaultSavedCount: number;
  vaultUpdatedAt: string | null;
  onClearVault: () => void;
  value: ClaimInput;
  onChange: (next: ClaimInput) => void;
  onSubmit: () => void;
  isLoading: boolean;
  errorMessage: string | null;
  proxyStatus: ProxyStatus | null;
}

const CTA_LABEL: Record<ScenarioMode, string> = {
  understand: '幫我整理保障重點',
  before_care: '查看保障權益與就醫前提醒',
  after_care: '試算參考區間與必備文件',
};

const PUBLIC_OPTIONS: Array<{ id: PublicProgram; label: string }> = [
  { id: 'group_insurance', label: '公司團保' },
  { id: 'labor_insurance', label: '勞保' },
  { id: 'national_pension', label: '國保' },
  { id: 'farmer_insurance', label: '農保／農職保' },
];

const FILE_ACCEPT =
  'application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif,video/mp4,video/quicktime,video/webm,.pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,.mp4,.mov,.webm,.m4v';

export const SimpleClaimForm: React.FC<SimpleClaimFormProps> = ({
  entryMode,
  vaultSavedCount,
  vaultUpdatedAt,
  onClearVault,
  value,
  onChange,
  onSubmit,
  isLoading,
  errorMessage,
  proxyStatus,
}) => {
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [processingRole, setProcessingRole] = useState<DocumentRole | null>(null);
  const [processingHint, setProcessingHint] = useState<string | null>(null);
  const [agreedToPrivacy, setAgreedToPrivacy] = useState(false);

  const policyFiles = value.files.filter((f) => f.role === 'policy');
  const medicalFiles = value.files.filter((f) => f.role === 'medical');
  const maxPolicyFiles = 15;
  const maxTotalFiles = 15;

  const handleFilePick = async (
    e: React.ChangeEvent<HTMLInputElement>,
    role: DocumentRole
  ) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    if (picked.length === 0) return;

    setUploadError(null);
    let remainingTotal = maxTotalFiles - value.files.length;
    let remainingRole =
      role === 'policy' ? maxPolicyFiles - policyFiles.length : remainingTotal;

    if (Math.min(remainingTotal, remainingRole) <= 0) {
      setUploadError(
        `目前已達單次檔案數量上限（${maxTotalFiles} 份，總容量上限 16 MB），請先移除不需要的畫面再上傳。`
      );
      return;
    }

    setProcessingRole(role);
    const added: UploadedDoc[] = [];

    try {
      for (const file of picked) {
        const allowCount = Math.min(remainingTotal, remainingRole);
        if (allowCount <= 0) break;

        const isVideo =
          file.type.startsWith('video/') ||
          /\.(mp4|mov|webm|m4v)$/i.test(file.name);
        setProcessingHint(
          isVideo
            ? '正在本機自動擷取錄影畫面（影片不會上傳）...'
            : '正在讀取並壓縮圖片...'
        );

        const docs = await processUploadedFile(file, role, allowCount);
        added.push(...docs);
        remainingTotal -= docs.length;
        remainingRole -= docs.length;
      }

      if (added.length > 0) {
        onChange({
          ...value,
          files: [...value.files, ...added],
        });
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : '檔案讀取失敗，請再試一次。');
    } finally {
      setProcessingRole(null);
      setProcessingHint(null);
    }
  };

  const removeFile = (id: string) => {
    onChange({
      ...value,
      files: value.files.filter((f) => f.id !== id),
    });
  };

  const togglePublicProgram = (program: PublicProgram) => {
    const exists = value.publicPrograms.includes(program);
    const next = exists
      ? value.publicPrograms.filter((p) => p !== program)
      : [...value.publicPrograms, program];
    onChange({ ...value, publicPrograms: next });
  };

  const hasPolicy = value.policyText.trim().length > 0 || policyFiles.length > 0;
  const hasTreatment = value.treatmentText.trim().length > 0;
  const hasMedical = medicalFiles.length > 0;

  const canSubmit =
    agreedToPrivacy &&
    (value.scenario === 'understand'
      ? hasPolicy
      : value.scenario === 'before_care'
      ? hasPolicy && hasTreatment
      : hasPolicy && (hasTreatment || hasMedical));

  const quotaExhausted =
    proxyStatus !== null &&
    proxyStatus.ready &&
    (proxyStatus.remainingGlobal <= 0 || proxyStatus.remainingIp <= 0);

  const renderFileList = (items: UploadedDoc[]) => {
    const hasVideoFrames = items.some((f) => /_\d{2}m\d{2}s\.jpg$/i.test(f.name));
    return (
      <div className="space-y-2">
        {hasVideoFrames && (
          <p className="text-[11px] text-teal-800 bg-teal-50/70 border border-teal-200/60 rounded-lg px-3 py-1.5 leading-relaxed">
            影片已在本機自動擷取關鍵畫面為 JPG（省流量、免傳整支影片，點右側垃圾桶可刪掉不需要的頁）
          </p>
        )}
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {items.map((file) => {
            const isImage = file.mimeType.startsWith('image/');
            return (
              <li
                key={file.id}
                className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200/80 text-xs"
              >
                {isImage ? (
                  <img
                    src={`data:${file.mimeType};base64,${file.base64}`}
                    alt={file.name}
                    className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0 bg-white"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-lg bg-rose-50 border border-rose-100 flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4 text-rose-600" aria-hidden="true" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-slate-800 truncate">{file.name}</div>
                  <div className="text-[11px] text-slate-400">{formatBytes(file.sizeBytes)}</div>
                </div>
                <button
                  type="button"
                  onClick={() => removeFile(file.id)}
                  aria-label={`移除 ${file.name}`}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    );
  };

  return (
    <section
      aria-label="填寫必要資訊"
      className="no-print bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden"
    >
      {/* Subtle vault status bar */}
      {entryMode === 'vault' && vaultSavedCount > 0 && (
        <div className="bg-teal-50/70 border-b border-teal-100 px-5 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-teal-900">
          <span>
            已從「我的保單夾」帶入 <strong>{vaultSavedCount}</strong> 份本機存檔
            {vaultUpdatedAt ? `（更新於 ${vaultUpdatedAt.slice(0, 10)}）` : ''}
          </span>
          <button
            type="button"
            onClick={onClearVault}
            className="text-slate-500 hover:text-rose-600 underline underline-offset-2"
          >
            清除本機存檔
          </button>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (canSubmit && !isLoading) onSubmit();
        }}
        className="p-5 sm:p-8 space-y-6"
      >
        {/* Step 1: Policy */}
        <div className="space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="policyText"
              className="flex items-center gap-2 text-base font-bold text-slate-900"
            >
              <span className="w-6 h-6 rounded-full bg-teal-700 text-white text-xs font-black flex items-center justify-center shrink-0">
                1
              </span>
              上傳我的保單資訊
            </label>
            {(value.policyText ||
              value.treatmentText ||
              value.files.length > 0 ||
              value.estimatedOrActualExpense > 0) && (
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...value,
                    policyText: '',
                    publicPrograms: [],
                    treatmentText: '',
                    estimatedOrActualExpense: 0,
                    hospitalizationDays: 0,
                    files: [],
                  })
                }
                className="text-xs text-slate-400 hover:text-rose-600 transition-colors"
              >
                清空目前畫面
              </button>
            )}
          </div>

          <div className="rounded-2xl bg-teal-50/50 border border-teal-200/60 px-4 py-3 text-xs text-slate-700 space-y-1.5 leading-relaxed">
            <p>
              <strong className="text-teal-900">建議：</strong>
              請至少上傳「保險公司 App 您的保單與保障明細頁」（看得到保障與保額的評估較為精準）。盡可能涵蓋您所有的保險，如「保險存摺」網站裡的保單明細截圖、紙本條款 PDF、團保簡表都可先上傳存進保單夾，日後查詢即免重新上傳。
            </p>
            <p className="text-slate-600 flex items-start gap-1.5">
              <Film className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                <strong>省力小提醒：</strong>
                保單資產／繳費紀錄頁與總覽顯示 $0 的細項可省略；支援 PDF、JPG、PNG、WEBP 與一般手機截圖與螢幕錄影檔。
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="cursor-pointer inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl border border-dashed border-teal-500 bg-white text-teal-800 hover:bg-teal-50 text-sm font-bold transition-colors">
              {processingRole === 'policy' ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="w-4 h-4" aria-hidden="true" />
              )}
              <span>上傳保單截圖／PDF／螢幕錄影</span>
              <input
                type="file"
                multiple
                accept={FILE_ACCEPT}
                onChange={(e) => handleFilePick(e, 'policy')}
                className="sr-only"
              />
            </label>
            {processingRole === 'policy' && processingHint && (
              <span className="text-xs text-teal-700 font-medium">{processingHint}</span>
            )}
          </div>

          <p className="text-xs text-slate-600 flex items-start gap-1.5 leading-relaxed">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              保單夾僅存於此裝置瀏覽器；分析時檔案僅供即時判讀，伺服器不留存。
              <strong className="text-slate-800">
                請遮蔽個人可辨識資料，如姓名、身分證字號等資料。
              </strong>
            </span>
          </p>

          {policyFiles.length > 0 && renderFileList(policyFiles)}

          <div className="space-y-1.5">
            <label htmlFor="policyText" className="block text-xs font-bold text-slate-700">
              其他保單補充說明
            </label>
            <textarea
              id="policyText"
              rows={2}
              value={value.policyText}
              onChange={(e) => onChange({ ...value, policyText: e.target.value })}
              placeholder="其他說明（例如：XX 人壽 XX 險種 計畫 XXX）"
              className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none transition-all"
            />
          </div>

          {/* Public & Group Insurance Checkboxes */}
          <div className="pt-1 space-y-2.5">
            <span className="block text-xs font-bold text-slate-700">
              其他保障（選填）
            </span>
            <div className="flex flex-wrap gap-2">
              {PUBLIC_OPTIONS.map((opt) => {
                const checked = value.publicPrograms.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    onClick={() => togglePublicProgram(opt.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold transition-all ${
                      checked
                        ? 'bg-teal-700 border-teal-700 text-white shadow-sm'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-teal-400'
                    }`}
                  >
                    {checked && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {value.publicPrograms.includes('group_insurance') && (
              <div className="rounded-2xl border border-teal-200 bg-teal-50/60 px-4 py-3 space-y-2.5">
                <p className="text-xs text-teal-950 leading-relaxed">
                  <strong>已勾選公司團保</strong> — 歡迎把公司提供的團保簡報 PDF、保障簡表或截圖一併上傳（可向人資或福委會取得，請自行確認此為目前有效團保），整理時會將團保權益一起納入。
                </p>
                <label className="cursor-pointer inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-teal-500 bg-white text-teal-800 hover:bg-teal-50 text-xs font-bold transition-colors">
                  {processingRole === 'policy' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>上傳公司團保簡報 / PDF / 截圖</span>
                  <input
                    type="file"
                    multiple
                    accept={FILE_ACCEPT}
                    onChange={(e) => handleFilePick(e, 'policy')}
                    className="sr-only"
                  />
                </label>
              </div>
            )}
          </div>
        </div>

        {/* Step 2: before_care */}
        {value.scenario === 'before_care' && (
          <div className="space-y-3 pt-5 border-t border-slate-100">
            <label
              htmlFor="treatmentTextBefore"
              className="flex items-center gap-2 text-base font-bold text-slate-900"
            >
              <span className="w-6 h-6 rounded-full bg-teal-700 text-white text-xs font-black flex items-center justify-center shrink-0">
                2
              </span>
              請問即將進行什麼檢查、治療或手術？
            </label>

            <textarea
              id="treatmentTextBefore"
              rows={2}
              value={value.treatmentText}
              onChange={(e) => onChange({ ...value, treatmentText: e.target.value })}
              placeholder="例如：門診大腸鏡切息肉、白內障手術、住院微創膽囊切除"
              className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none transition-all"
            />

            <div className="max-w-xs">
              <label
                htmlFor="estimatedExpense"
                className="block text-xs font-bold text-slate-600 mb-1"
              >
                預估自費金額（不知道可留空）
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                  NT$
                </span>
                <input
                  id="estimatedExpense"
                  type="number"
                  min={0}
                  step={100}
                  value={value.estimatedOrActualExpense || ''}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      estimatedOrActualExpense: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  placeholder="選填"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-12 pr-3.5 py-2.5 text-sm font-medium text-slate-900 focus:bg-white focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {/* Step 2: after_care — clearly split into 建議 vs 簡述 */}
        {value.scenario === 'after_care' && (
          <div className="space-y-4 pt-5 border-t border-slate-100">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <span className="w-6 h-6 rounded-full bg-teal-700 text-white text-xs font-black flex items-center justify-center shrink-0">
                2
              </span>
              本次醫療行為單據與證明
            </h3>

            {/* Block A: 建議（最準確） */}
            <div className="rounded-2xl border border-teal-200 bg-teal-50/40 p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-teal-700 text-white text-[11px] font-bold">
                  建議（最準確）
                </span>
                <span className="text-sm font-bold text-slate-900">
                  上傳診斷證明書與醫療收據
                </span>
              </div>
              <p className="text-xs text-slate-600">
                支援 PDF、照片或螢幕錄影自動抽幀；實際核賠以保險公司認定之正式單據為準。
              </p>

              <p className="text-xs text-amber-900 bg-amber-50/80 border border-amber-200/70 rounded-xl px-3 py-2 flex items-start gap-1.5 leading-relaxed">
                <ShieldCheck className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>請遮蔽個人可辨識資料，如姓名、身分證字號等資料。</span>
              </p>

              <div className="flex flex-wrap items-center gap-2.5">
                <label className="cursor-pointer inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-teal-500 bg-white text-teal-800 hover:bg-teal-50 text-sm font-bold transition-colors">
                  {processingRole === 'medical' ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Upload className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>上傳診斷書／收據／錄影</span>
                  <input
                    type="file"
                    multiple
                    accept={FILE_ACCEPT}
                    onChange={(e) => handleFilePick(e, 'medical')}
                    className="sr-only"
                  />
                </label>
                {processingRole === 'medical' && processingHint && (
                  <span className="text-xs text-teal-700 font-medium">{processingHint}</span>
                )}
              </div>

              {medicalFiles.length > 0 && renderFileList(medicalFiles)}
            </div>

            {/* Block B: 簡述（次佳解） */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-slate-600 text-white text-[11px] font-bold">
                  簡述（次佳解）
                </span>
                <span className="text-sm font-bold text-slate-800">
                  手邊暫無單據時先簡述
                </span>
              </div>
              <p className="text-xs text-slate-500">
                僅供初步概估；若能分開寫出「病房費／手術費／自費醫材」會更貼近實務核算。
              </p>

              <label htmlFor="treatmentTextAfter" className="sr-only">
                簡述本次治療內容
              </label>
              <textarea
                id="treatmentTextAfter"
                rows={2}
                value={value.treatmentText}
                onChange={(e) => onChange({ ...value, treatmentText: e.target.value })}
                placeholder="例如：急性膽囊炎住院 4 天做微創手術；單人房差額 12,000、手術 16,000、自費醫材 58,000"
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none transition-all"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg">
                <div>
                  <label
                    htmlFor="actualExpense"
                    className="block text-xs font-bold text-slate-600 mb-1"
                  >
                    收據自費總額（NT$）
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                      NT$
                    </span>
                    <input
                      id="actualExpense"
                      type="number"
                      min={0}
                      step={100}
                      value={value.estimatedOrActualExpense || ''}
                      onChange={(e) =>
                        onChange({
                          ...value,
                          estimatedOrActualExpense: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      placeholder="選填"
                      className="w-full rounded-xl border border-slate-200 bg-white pl-12 pr-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="hospitalizationDays"
                    className="block text-xs font-bold text-slate-600 mb-1"
                  >
                    住院天數（未住院填 0）
                  </label>
                  <div className="relative">
                    <input
                      id="hospitalizationDays"
                      type="number"
                      min={0}
                      value={value.hospitalizationDays}
                      onChange={(e) =>
                        onChange({
                          ...value,
                          hospitalizationDays: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
                    />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                      天
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Errors */}
        {(uploadError || errorMessage) && (
          <div
            role="alert"
            className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-800 font-medium"
          >
            {uploadError || errorMessage}
          </div>
        )}

        {/* Required Compliance Consent Checkbox */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
          <label className="flex items-start gap-2.5 cursor-pointer text-xs text-slate-700 leading-relaxed">
            <input
              type="checkbox"
              checked={agreedToPrivacy}
              onChange={(e) => setAgreedToPrivacy(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 shrink-0"
            />
            <span>
              我已了解並同意：按下分析後，本次檔案與文字將傳送至第三方 AI 模型（Anthropic / Google）進行即時判讀，本站伺服器不留存資料
            </span>
          </label>

          <details className="pl-6 text-[11px] text-slate-500">
            <summary className="cursor-pointer font-bold text-slate-600 hover:text-teal-800 select-none">
              查看隱私流向與非官方合作聲明
            </summary>
            <ul className="mt-2 space-y-1.5 list-disc pl-4 leading-relaxed">
              <li>
                <strong className="text-slate-700">資料流向：</strong>
                您的保單夾僅存於本裝置瀏覽器；點擊分析時，經由 Cloudflare 代理傳送至 Anthropic 或 Google API 即時判讀，本站伺服器不儲存檔案，API 請求依供應商規範不作為模型訓練。
              </li>
              <li>
                <strong className="text-slate-700">非官方合作聲明：</strong>
                本工具與中華民國人壽保險商業同業公會「保險存摺」及任何保險公司均無合作或系統介接，所有保單畫面均由使用者自行截圖或下載匯入。
              </li>
              <li>
                <strong className="text-slate-700">非招攬與非保證：</strong>
                本工具僅供就醫與理賠前自我準備參考，不構成保險招攬、法律或醫療意見。
              </li>
            </ul>
          </details>
        </div>

        {/* Primary Submit Action */}
        <button
          type="submit"
          disabled={!canSubmit || isLoading || quotaExhausted}
          className={`w-full inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3.5 text-base font-bold transition-all ${
            !canSubmit || isLoading || quotaExhausted
              ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
              : 'bg-teal-700 hover:bg-teal-800 text-white shadow-md shadow-teal-700/15 active:scale-[0.99]'
          }`}
        >
          {isLoading ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
              <span>正在幫你整理重點...</span>
            </>
          ) : quotaExhausted ? (
            <span>今日免費額度已用完，明天重置</span>
          ) : (
            <>
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>{CTA_LABEL[value.scenario]}</span>
            </>
          )}
        </button>
      </form>
    </section>
  );
};
