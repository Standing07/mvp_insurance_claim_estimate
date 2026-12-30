import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, FolderLock, Shield, Zap } from 'lucide-react';
import type {
  ClaimInput,
  ClaimReport,
  DemoScenario,
  EntryMode,
  ProxyStatus,
  ScenarioMode,
} from '../shared/types';
import { LandingDemo } from './components/LandingDemo';
import { ScenarioPicker, SCENARIO_META } from './components/ScenarioPicker';
import { SimpleClaimForm } from './components/SimpleClaimForm';
import { ReportView } from './components/ReportView';
import { fetchProxyStatus, requestClaimEstimate } from './services/apiClient';
import {
  clearPolicyVault,
  loadPolicyVault,
  savePolicyVault,
} from './utils/policyVault';

type AppStep = 'home' | 'form' | 'result';

const INITIAL_INPUT: ClaimInput = {
  scenario: 'understand',
  policyText: '',
  publicPrograms: [],
  treatmentText: '',
  estimatedOrActualExpense: 0,
  hospitalizationDays: 0,
  files: [],
};

export const App: React.FC = () => {
  const [step, setStep] = useState<AppStep>('home');
  const [entryMode, setEntryMode] = useState<EntryMode>('vault');
  const [vaultReady, setVaultReady] = useState(false);
  const [vaultSavedCount, setVaultSavedCount] = useState(0);
  const [vaultUpdatedAt, setVaultUpdatedAt] = useState<string | null>(null);
  const [input, setInput] = useState<ClaimInput>(INITIAL_INPUT);
  const [report, setReport] = useState<ClaimReport | null>(null);
  const [demoLabel, setDemoLabel] = useState<string | null>(null);
  const [activeDemoScenario, setActiveDemoScenario] = useState<ScenarioMode | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [proxyStatus, setProxyStatus] = useState<ProxyStatus | null>(null);
  const skipNextSaveRef = useRef(false);

  useEffect(() => {
    fetchProxyStatus().then((st) => {
      if (st) setProxyStatus(st);
    });

    loadPolicyVault().then((saved) => {
      if (
        saved &&
        (saved.policyText.trim().length > 0 ||
          saved.policyFiles.length > 0 ||
          saved.publicPrograms.length > 0)
      ) {
        skipNextSaveRef.current = true;
        setInput((prev) => ({
          ...prev,
          policyText: saved.policyText,
          publicPrograms: saved.publicPrograms,
          files: saved.policyFiles,
        }));
        setVaultSavedCount(saved.policyFiles.length);
        setVaultUpdatedAt(saved.updatedAt);
      }
      setVaultReady(true);
    });
  }, []);

  // Persist policy fields locally in IndexedDB only in `vault` mode (and never for demo data)
  useEffect(() => {
    if (!vaultReady || entryMode !== 'vault' || activeDemoScenario !== null) return;
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }

    const policyFiles = input.files.filter((f) => f.role === 'policy');
    const hasSomething =
      input.policyText.trim().length > 0 ||
      policyFiles.length > 0 ||
      input.publicPrograms.length > 0;

    if (!hasSomething) return;

    const timer = window.setTimeout(() => {
      savePolicyVault({
        policyText: input.policyText,
        policyFiles,
        publicPrograms: input.publicPrograms,
      }).then((ok) => {
        if (ok) {
          setVaultSavedCount(policyFiles.length);
          setVaultUpdatedAt(new Date().toISOString());
        }
      });
    }, 350);

    return () => window.clearTimeout(timer);
  }, [
    vaultReady,
    entryMode,
    activeDemoScenario,
    input.policyText,
    input.publicPrograms,
    input.files,
  ]);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEntryModeChange = async (nextMode: EntryMode) => {
    if (nextMode === entryMode) return;
    setErrorMessage(null);
    setDemoLabel(null);
    setActiveDemoScenario(null);
    setEntryMode(nextMode);

    if (nextMode === 'guest') {
      setInput((prev) => ({
        ...INITIAL_INPUT,
        scenario: prev.scenario,
      }));
      setReport(null);
    } else {
      const saved = await loadPolicyVault();
      if (saved) {
        skipNextSaveRef.current = true;
        setInput((prev) => ({
          ...prev,
          policyText: saved.policyText,
          publicPrograms: saved.publicPrograms,
          files: saved.policyFiles,
        }));
        setVaultSavedCount(saved.policyFiles.length);
        setVaultUpdatedAt(saved.updatedAt);
      }
    }
  };

  const handleClearVault = async () => {
    await clearPolicyVault();
    skipNextSaveRef.current = true;
    setVaultSavedCount(0);
    setVaultUpdatedAt(null);
    setInput((prev) => ({
      ...prev,
      policyText: '',
      publicPrograms: [],
      files: prev.files.filter((f) => f.role !== 'policy'),
    }));
  };

  const handleGoHome = () => {
    setErrorMessage(null);
    setStep('home');
    scrollToTop();
  };

  const handleSelectScenario = (scenario: ScenarioMode) => {
    setErrorMessage(null);
    setDemoLabel(null);
    setActiveDemoScenario(null);
    setInput((prev) => ({
      ...prev,
      scenario,
    }));
    setStep('form');
    scrollToTop();
  };

  const handleInputChange = (next: ClaimInput) => {
    setInput(next);
    if (demoLabel) setDemoLabel(null);
    if (activeDemoScenario) setActiveDemoScenario(null);
  };

  const handleSelectDemo = (demo: DemoScenario) => {
    setErrorMessage(null);
    setDemoLabel(demo.chipLabel);
    setActiveDemoScenario(demo.scenario);
    setInput((prev) => ({
      ...prev,
      scenario: demo.scenario,
    }));
    setReport(demo.report);
    setStep('result');
    scrollToTop();
  };

  const handleSubmit = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    setDemoLabel(null);
    setActiveDemoScenario(null);

    try {
      const res = await requestClaimEstimate(input);
      setReport(res.report);
      if (res.quota && proxyStatus) {
        setProxyStatus({
          ...proxyStatus,
          remainingGlobal: res.quota.remainingGlobal,
          remainingIp: res.quota.remainingIp,
        });
      }
      setStep('result');
      scrollToTop();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : '整理失敗，請稍後再試或回首頁先看操作範例。'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const currentMeta = SCENARIO_META[input.scenario];
  const stepIndex = step === 'home' ? 1 : step === 'form' ? 2 : 3;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Warm Minimal Header */}
      <header className="no-print sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-slate-200/80">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleGoHome}
            className="flex items-center gap-2.5 text-left hover:opacity-85 transition-opacity"
          >
            <div className="w-8 h-8 rounded-xl bg-teal-700 text-white flex items-center justify-center shadow-sm">
              <Shield className="w-4 h-4" aria-hidden="true" />
            </div>
            <span className="font-black text-slate-900 tracking-tight">保單理賠小幫手</span>
          </button>

          <div className="flex items-center gap-2 text-xs">
            {proxyStatus && proxyStatus.ready && (
              <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 font-medium">
                今日剩餘 {proxyStatus.remainingIp}/{proxyStatus.dailyIpLimit} 次
              </span>
            )}
            <span className="px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 font-bold">
              {entryMode === 'vault' ? '我的保單夾' : '免登入試用'}
            </span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-7">
        {/* Step Progress Bar (shown on step 2 & 3) */}
        {step !== 'home' && (
          <nav
            aria-label="操作步驟"
            className="no-print flex items-center justify-center gap-2 sm:gap-3 text-xs font-bold"
          >
            <button
              type="button"
              onClick={handleGoHome}
              className="px-3 py-1 rounded-full bg-teal-50 text-teal-800 hover:bg-teal-100 transition-colors"
            >
              1. 選擇情境
            </button>
            <span className="text-slate-300">→</span>
            <button
              type="button"
              onClick={() => {
                if (step === 'result' && !activeDemoScenario) {
                  setStep('form');
                  scrollToTop();
                } else if (step === 'result') {
                  handleSelectScenario(input.scenario);
                }
              }}
              className={`px-3 py-1 rounded-full transition-colors ${
                stepIndex === 2
                  ? 'bg-teal-700 text-white'
                  : 'bg-teal-50 text-teal-800 hover:bg-teal-100'
              }`}
            >
              2. 填寫資訊
            </button>
            <span className="text-slate-300">→</span>
            <span
              className={`px-3 py-1 rounded-full ${
                stepIndex === 3
                  ? 'bg-teal-700 text-white'
                  : 'bg-slate-100 text-slate-400'
              }`}
            >
              3. 整理結果
            </span>
          </nav>
        )}

        {/* VIEW 1: Landing Page */}
        {step === 'home' && (
          <div className="space-y-8">
            <section className="no-print text-center space-y-2.5 pt-2">
              <h1 className="text-2xl sm:text-4xl font-black text-slate-900 tracking-tight leading-tight">
                看懂你的保險保障，就醫理賠更安心
              </h1>
              <p className="text-slate-600 text-sm sm:text-base">
                給我部分的保險資訊，幫你了解你的權益
              </p>
            </section>

            {/* Always-visible compact demo results strip */}
            <LandingDemo onSelectDemo={handleSelectDemo} />

            {/* Clean Entry Mode Selector */}
            <section
              aria-label="選擇使用方式"
              className="no-print bg-white rounded-2xl border border-slate-200/90 p-2 shadow-sm"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleEntryModeChange('vault')}
                  className={`flex items-start gap-2.5 text-left rounded-xl px-4 py-3 border transition-all ${
                    entryMode === 'vault'
                      ? 'bg-teal-50/80 border-teal-600 shadow-sm'
                      : 'bg-transparent border-transparent hover:bg-slate-50 text-slate-600'
                  }`}
                >
                  <FolderLock
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      entryMode === 'vault' ? 'text-teal-700' : 'text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div
                      className={`text-sm font-bold ${
                        entryMode === 'vault' ? 'text-slate-900' : 'text-slate-700'
                      }`}
                    >
                      我的保單夾
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      僅存本機・保留上傳檔案，未來免重複上傳（伺服器不留存）
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleEntryModeChange('guest')}
                  className={`flex items-start gap-2.5 text-left rounded-xl px-4 py-3 border transition-all ${
                    entryMode === 'guest'
                      ? 'bg-teal-50/80 border-teal-600 shadow-sm'
                      : 'bg-transparent border-transparent hover:bg-slate-50 text-slate-600'
                  }`}
                >
                  <Zap
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      entryMode === 'guest' ? 'text-teal-700' : 'text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div
                      className={`text-sm font-bold ${
                        entryMode === 'guest' ? 'text-slate-900' : 'text-slate-700'
                      }`}
                    >
                      免登入試用
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      單次查詢，關掉分頁就自動清空
                    </p>
                  </div>
                </button>
              </div>

              {entryMode === 'vault' && vaultSavedCount > 0 && (
                <div className="mt-2 px-3 pb-1 flex flex-wrap items-center justify-between gap-2 text-xs text-teal-800">
                  <span>
                    已在本機保存 <strong>{vaultSavedCount}</strong> 份保單畫面／文件
                    {vaultUpdatedAt ? `（更新於 ${vaultUpdatedAt.slice(0, 10)}）` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={handleClearVault}
                    className="text-slate-500 hover:text-rose-600 underline underline-offset-2"
                  >
                    清除本機存檔
                  </button>
                </div>
              )}
            </section>

            {/* 3 Scenario Entry Cards */}
            <ScenarioPicker onSelect={handleSelectScenario} />
          </div>
        )}

        {/* VIEW 2: Scenario-Specific Form */}
        {step === 'form' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
                  {currentMeta.icon}
                </div>
                <div>
                  <h1 className="text-xl sm:text-2xl font-black text-slate-900">
                    {currentMeta.title}
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-500">{currentMeta.subtitle}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleGoHome}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                重新選擇情境
              </button>
            </div>

            <SimpleClaimForm
              entryMode={entryMode}
              vaultSavedCount={vaultSavedCount}
              vaultUpdatedAt={vaultUpdatedAt}
              onClearVault={handleClearVault}
              value={input}
              onChange={handleInputChange}
              onSubmit={handleSubmit}
              isLoading={isLoading}
              errorMessage={errorMessage}
              proxyStatus={proxyStatus}
            />
          </div>
        )}

        {/* VIEW 3: Result Report */}
        {step === 'result' && report && (
          <div className="space-y-5">
            <div className="no-print flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  if (activeDemoScenario) {
                    handleGoHome();
                  } else {
                    setStep('form');
                    scrollToTop();
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                {activeDemoScenario ? '回到首頁' : '修改資料'}
              </button>

              <div className="flex flex-wrap items-center gap-2">
                {(['understand', 'before_care', 'after_care'] as ScenarioMode[])
                  .filter((m) => m !== report.scenario)
                  .map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handleSelectScenario(m)}
                      className="px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-bold transition-colors"
                    >
                      改查「{SCENARIO_META[m].title.replace('我', '')}」
                    </button>
                  ))}
              </div>
            </div>

            <ReportView
              report={report}
              checkedPublicPrograms={
                activeDemoScenario ? ['group_insurance', 'labor_insurance'] : input.publicPrograms
              }
              demoLabel={demoLabel}
            />
          </div>
        )}
      </main>

      {/* Minimal Footer */}
      <footer className="no-print border-t border-slate-200/80 bg-white mt-12">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-5 text-center text-xs text-slate-400">
          © 2026 保單理賠小幫手・僅供就醫與申請理賠前參考，分析檔案伺服器不留存。
        </div>
      </footer>
    </div>
  );
};

export default App;
