import type { ClaimInput, ClaimReport, ProxyStatus } from '../../shared/types';

export async function fetchProxyStatus(): Promise<ProxyStatus | null> {
  try {
    const resp = await fetch('/api/status', { cache: 'no-store' });
    if (!resp.ok) return null;
    return (await resp.json()) as ProxyStatus;
  } catch {
    return null;
  }
}

export interface EstimateResponse {
  report: ClaimReport;
  quota?: {
    remainingGlobal: number;
    remainingIp: number;
  };
}

export async function requestClaimEstimate(input: ClaimInput): Promise<EstimateResponse> {
  const resp = await fetch('/api/estimate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

  const data = (await resp.json().catch(() => ({}))) as {
    report?: ClaimReport;
    quota?: { remainingGlobal: number; remainingIp: number };
    error?: string;
    code?: string;
  };

  if (!resp.ok || !data.report) {
    const err = new Error(
      data.error || `目前分析服務暫時無法回應（HTTP ${resp.status}），你可以稍後再試，或回首頁先看「操作範例」。`
    ) as Error & { code?: string };
    err.code = data.code;
    throw err;
  }

  return {
    report: data.report,
    quota: data.quota,
  };
}
