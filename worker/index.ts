import { SYSTEM_PROMPT, buildUserPrompt } from '../shared/promptBuilder';
import type {
  ClaimInput,
  ClaimReport,
  ProxyStatus,
  PublicProgram,
  ScenarioMode,
  UploadedDoc,
} from '../shared/types';

export interface Env {
  ASSETS: Fetcher;
  ANTHROPIC_API_KEY?: string;
  GEMINI_API_KEY?: string;
  CLAUDE_MODEL?: string;
  CLAUDE_FAST_MODEL?: string;
  GEMINI_MODEL?: string;
  GEMINI_FAST_MODEL?: string;
  DAILY_GLOBAL_LIMIT?: string;
  DAILY_IP_LIMIT?: string;
  QUOTA_KV?: KVNamespace;
}

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const VALID_SCENARIOS = new Set<ScenarioMode>([
  'understand',
  'before_care',
  'after_care',
]);

const VALID_PUBLIC_PROGRAMS = new Set<PublicProgram>([
  'group_insurance',
  'labor_insurance',
  'national_pension',
  'farmer_insurance',
]);

const MAX_FILES = 15;
const MAX_SINGLE_FILE_BYTES = 6 * 1024 * 1024; // 6 MB decoded
const MAX_TOTAL_BYTES = 16 * 1024 * 1024; // 16 MB total decoded

const CLAIM_REPORT_JSON_SCHEMA = {
  type: 'object',
  properties: {
    scenario: {
      type: 'string',
      enum: ['understand', 'before_care', 'after_care'],
    },
    hasFullPolicyDetails: { type: 'boolean' },
    missingInfoTip: {
      anyOf: [{ type: 'string' }, { type: 'null' }],
    },
    headline: { type: 'string' },
    estimateRange: {
      anyOf: [
        {
          type: 'object',
          properties: {
            low: { type: 'number' },
            high: { type: 'number' },
            note: { type: 'string' },
          },
          required: ['low', 'high', 'note'],
          additionalProperties: false,
        },
        { type: 'null' },
      ],
    },
    coverageItems: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          itemName: { type: 'string' },
          status: {
            type: 'string',
            enum: ['covered', 'check', 'unlikely'],
          },
          estimatedLow: {
            anyOf: [{ type: 'number' }, { type: 'null' }],
          },
          estimatedHigh: {
            anyOf: [{ type: 'number' }, { type: 'null' }],
          },
          summary: { type: 'string' },
          clauseNote: {
            anyOf: [{ type: 'string' }, { type: 'null' }],
          },
        },
        required: [
          'itemName',
          'status',
          'estimatedLow',
          'estimatedHigh',
          'summary',
          'clauseNote',
        ],
        additionalProperties: false,
      },
    },
    clinicAlignment: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          topic: { type: 'string' },
          detail: { type: 'string' },
        },
        required: ['topic', 'detail'],
        additionalProperties: false,
      },
    },
    requiredDocuments: {
      type: 'array',
      items: { type: 'string' },
    },
    publicBenefitReminders: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          program: { type: 'string' },
          applicableHint: { type: 'string' },
        },
        required: ['program', 'applicableHint'],
        additionalProperties: false,
      },
    },
    nextSteps: {
      type: 'array',
      items: { type: 'string' },
    },
  },
  required: [
    'scenario',
    'hasFullPolicyDetails',
    'missingInfoTip',
    'headline',
    'estimateRange',
    'coverageItems',
    'clinicAlignment',
    'requiredDocuments',
    'publicBenefitReminders',
    'nextSteps',
  ],
  additionalProperties: false,
} as const;

// In-memory fallback for local `wrangler dev` or deployments before KV is bound.
const memoryQuota = new Map<string, number>();

function getTaiwanDateKey(): string {
  const now = new Date(Date.now() + 8 * 60 * 60 * 1000);
  return now.toISOString().slice(0, 10);
}

function getPositiveInt(value: string | undefined, fallback: number): number {
  const n = Number.parseInt(value ?? '', 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function resolveProvider(env: Env): {
  provider: 'claude' | 'gemini' | 'none';
  model: string | null;
} {
  if (env.ANTHROPIC_API_KEY) {
    return {
      provider: 'claude',
      model: env.CLAUDE_MODEL || 'claude-sonnet-5-6',
    };
  }
  if (env.GEMINI_API_KEY) {
    return {
      provider: 'gemini',
      model: env.GEMINI_MODEL || 'gemini-3.8-flash',
    };
  }
  return { provider: 'none', model: null };
}

function resolveModelForScenario(env: Env, scenario: ScenarioMode): string {
  const isSimpleOverview = scenario === 'understand';
  if (env.ANTHROPIC_API_KEY) {
    return isSimpleOverview
      ? env.CLAUDE_FAST_MODEL || 'claude-haiku-5-5'
      : env.CLAUDE_MODEL || 'claude-sonnet-5-6';
  }
  return isSimpleOverview
    ? env.GEMINI_FAST_MODEL || 'gemini-3.5-flash-lite'
    : env.GEMINI_MODEL || 'gemini-3.8-flash';
}

async function getCounter(env: Env, key: string): Promise<number> {
  if (env.QUOTA_KV) {
    const val = await env.QUOTA_KV.get(key);
    return val ? Number.parseInt(val, 10) || 0 : 0;
  }
  return memoryQuota.get(key) ?? 0;
}

async function incrementCounter(env: Env, key: string): Promise<number> {
  const next = (await getCounter(env, key)) + 1;
  if (env.QUOTA_KV) {
    await env.QUOTA_KV.put(key, String(next), { expirationTtl: 36 * 60 * 60 });
  } else {
    memoryQuota.set(key, next);
  }
  return next;
}

function getClientIp(request: Request): string {
  return (
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'local'
  );
}

async function hashIp(ip: string): Promise<string> {
  const data = new TextEncoder().encode(`claim-tw:${ip}`);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  const fenced = trimmed
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  const first = fenced.indexOf('{');
  const last = fenced.lastIndexOf('}');
  const candidate =
    first !== -1 && last !== -1 && last > first
      ? fenced.slice(first, last + 1)
      : fenced;

  try {
    return JSON.parse(candidate) as Record<string, unknown>;
  } catch {
    const cleaned = candidate.replace(/,\s*([}\]])/g, '$1');
    try {
      return JSON.parse(cleaned) as Record<string, unknown>;
    } catch {
      throw new Error(
        'AI 回傳的整理格式暫時異常（本次未扣除試用次數），請再按一次重試；若持續發生，建議減少單次檔案頁數後再試。'
      );
    }
  }
}

function toNumber(v: unknown, fallback = 0): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : fallback;
}

function toOptionalNumber(v: unknown): number | undefined {
  if (v === null || v === undefined || v === '') return undefined;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : undefined;
}

const DEFAULT_PUBLIC_REMINDERS: ClaimReport['publicBenefitReminders'] = [
  {
    program: '公司團保',
    applicableHint: '上班族最容易忘記！可順便問人資公司是否有投保團體醫療或癌症險。',
  },
  {
    program: '勞保／職災',
    applicableHint:
      '普通傷病須住院診療、不能工作且未領原有薪資，自不能工作之第 4 日起給付平均月投保薪資 50%；職災（含上下班通勤）門診或住院皆可，前 2 個月 100%、第 3 個月起 70%。',
  },
  {
    program: '國保',
    applicableHint: '沒有短期傷病給付，僅治療終止後達重度以上身心障礙且無工作能力時可申請年金。',
  },
  {
    program: '農保／農職保',
    applicableHint:
      '若為農作職災，門診或住院皆可自第 4 日起給付前 2 個月 100%、第 3 個月起 70%（並有就醫津貼）。',
  },
];

function normalizeReport(
  raw: Record<string, unknown>,
  provider: 'claude' | 'gemini',
  scenario: ScenarioMode
): ClaimReport {
  const hasFullPolicyDetails = Boolean(raw.hasFullPolicyDetails);
  const missingInfoTip =
    typeof raw.missingInfoTip === 'string' && raw.missingInfoTip.trim()
      ? raw.missingInfoTip.trim()
      : !hasFullPolicyDetails
      ? '目前未提供完整保單額度，想算得更準可打開保險公司 App 拍一張「保障明細頁」補進來。'
      : undefined;

  let estimateRange: ClaimReport['estimateRange'] | undefined;
  if (
    scenario !== 'understand' &&
    raw.estimateRange &&
    typeof raw.estimateRange === 'object'
  ) {
    const r = raw.estimateRange as Record<string, unknown>;
    const low = toOptionalNumber(r.low);
    const high = toOptionalNumber(r.high);
    if (low !== undefined && high !== undefined) {
      estimateRange = {
        low,
        high: Math.max(low, high),
        note: String(r.note || '實際給付金額仍以保單條款與保險公司核定為準。'),
      };
    }
  }

  const coverageItems: ClaimReport['coverageItems'] = Array.isArray(raw.coverageItems)
    ? raw.coverageItems
        .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
        .map((item) => {
          const rawStatus = String(item.status || 'check');
          const status: 'covered' | 'check' | 'unlikely' =
            rawStatus === 'covered' || rawStatus === 'unlikely' ? rawStatus : 'check';
          const estLow = toOptionalNumber(item.estimatedLow);
          const estHigh = toOptionalNumber(item.estimatedHigh);
          return {
            itemName: String(item.itemName || '保障項目'),
            status,
            ...(estLow !== undefined ? { estimatedLow: estLow } : {}),
            ...(estHigh !== undefined
              ? { estimatedHigh: Math.max(estLow ?? 0, estHigh) }
              : {}),
            summary: String(item.summary || ''),
            ...(typeof item.clauseNote === 'string' && item.clauseNote.trim()
              ? { clauseNote: item.clauseNote.trim() }
              : {}),
          };
        })
    : [];

  const clinicAlignment: ClaimReport['clinicAlignment'] = Array.isArray(raw.clinicAlignment)
    ? raw.clinicAlignment
        .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
        .map((item) => ({
          topic: String(item.topic || '待確認項目'),
          detail: String(item.detail || ''),
        }))
        .filter((item) => item.detail)
    : [];

  const requiredDocuments = Array.isArray(raw.requiredDocuments)
    ? raw.requiredDocuments.map((x) => String(x)).filter(Boolean)
    : [];

  const rawReminders = Array.isArray(raw.publicBenefitReminders)
    ? raw.publicBenefitReminders
        .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
        .map((item) => ({
          program: String(item.program || '').trim(),
          applicableHint: String(item.applicableHint || '').trim(),
        }))
        .filter((item) => item.program && item.applicableHint)
    : [];

  const publicBenefitReminders =
    rawReminders.length > 0 ? rawReminders : DEFAULT_PUBLIC_REMINDERS;

  const nextSteps = Array.isArray(raw.nextSteps)
    ? raw.nextSteps.map((x) => String(x)).filter(Boolean)
    : [];

  return {
    scenario,
    hasFullPolicyDetails,
    ...(missingInfoTip ? { missingInfoTip } : {}),
    headline: String(raw.headline || '已完成整理，請看下方重點'),
    ...(estimateRange ? { estimateRange } : {}),
    coverageItems,
    clinicAlignment,
    requiredDocuments,
    publicBenefitReminders,
    nextSteps,
    providerUsed: provider,
  };
}

function validateInput(
  body: unknown
): { ok: true; data: ClaimInput } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: '請求格式不正確。' };
  }
  const obj = body as Record<string, unknown>;
  const rawScenario = String(obj.scenario || 'understand') as ScenarioMode;
  const scenario: ScenarioMode = VALID_SCENARIOS.has(rawScenario)
    ? rawScenario
    : 'understand';

  const policyText =
    typeof obj.policyText === 'string' ? obj.policyText.slice(0, 15000) : '';
  const treatmentText =
    typeof obj.treatmentText === 'string' ? obj.treatmentText.slice(0, 5000) : '';

  const publicPrograms: PublicProgram[] = Array.isArray(obj.publicPrograms)
    ? Array.from(
        new Set(
          obj.publicPrograms
            .map((p) => String(p) as PublicProgram)
            .filter((p) => VALID_PUBLIC_PROGRAMS.has(p))
        )
      )
    : [];

  const rawFiles = Array.isArray(obj.files) ? obj.files : [];
  if (rawFiles.length > MAX_FILES) {
    return { ok: false, error: `單次最多上傳 ${MAX_FILES} 個檔案。` };
  }

  let totalBytes = 0;
  const files: UploadedDoc[] = [];

  for (const item of rawFiles) {
    if (!item || typeof item !== 'object') continue;
    const f = item as Record<string, unknown>;
    const mimeType = String(f.mimeType || '');
    const base64 = String(f.base64 || '').replace(/^data:[^;]+;base64,/, '');
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      return {
        ok: false,
        error: `不支援的檔案格式：${mimeType}（僅支援 PDF、JPG、PNG、WEBP）`,
      };
    }
    const approxBytes = Math.floor((base64.length * 3) / 4);
    if (approxBytes > MAX_SINGLE_FILE_BYTES) {
      return {
        ok: false,
        error: `檔案「${String(f.name || '')}」超過 6 MB 上限，請壓縮或擷取重點頁後再上傳。`,
      };
    }
    totalBytes += approxBytes;
    if (totalBytes > MAX_TOTAL_BYTES) {
      return { ok: false, error: '全部檔案加總超過 16 MB 上限，請精簡檔案後再試。' };
    }
    files.push({
      id: String(f.id || crypto.randomUUID()),
      name: String(f.name || 'document').slice(0, 120),
      role: f.role === 'policy' ? 'policy' : 'medical',
      mimeType,
      sizeBytes: approxBytes,
      base64,
    });
  }

  const hasPolicy =
    policyText.trim().length > 0 || files.some((f) => f.role === 'policy');
  const hasMedicalFile = files.some((f) => f.role === 'medical');
  const hasTreatment = treatmentText.trim().length > 0;

  if (!hasPolicy) {
    return {
      ok: false,
      error: '請至少上傳「保障明細頁／保單首頁」截圖或 PDF，或簡單寫下你的保單內容。',
    };
  }

  if (scenario === 'before_care' && !hasTreatment) {
    return { ok: false, error: '請寫出即將進行的檢查、治療或手術名稱。' };
  }

  if (scenario === 'after_care' && !hasTreatment && !hasMedicalFile) {
    return { ok: false, error: '請上傳診斷書／收據，或暫時簡單寫一下這次做了什麼治療。' };
  }

  return {
    ok: true,
    data: {
      scenario,
      policyText,
      publicPrograms,
      treatmentText,
      estimatedOrActualExpense: toNumber(obj.estimatedOrActualExpense, 0),
      hospitalizationDays: toNumber(obj.hospitalizationDays, 0),
      files,
    },
  };
}

async function callClaude(
  apiKey: string,
  model: string,
  input: ClaimInput
): Promise<Record<string, unknown>> {
  const contentBlocks: Array<Record<string, unknown>> = [];

  for (const file of input.files) {
    if (file.mimeType === 'application/pdf') {
      contentBlocks.push({
        type: 'document',
        source: {
          type: 'base64',
          media_type: 'application/pdf',
          data: file.base64,
        },
      });
    } else {
      contentBlocks.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: file.mimeType,
          data: file.base64,
        },
      });
    }
  }

  contentBlocks.push({
    type: 'text',
    text: buildUserPrompt(input),
  });

  const resp = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model,
      max_tokens: 12000,
      output_config: {
        format: {
          type: 'json_schema',
          schema: CLAIM_REPORT_JSON_SCHEMA,
        },
      },
      system: [
        {
          type: 'text',
          text: SYSTEM_PROMPT,
          cache_control: { type: 'ephemeral' },
        },
      ],
      messages: [{ role: 'user', content: contentBlocks }],
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    console.error('Anthropic API failed with status:', resp.status);
    throw new Error(`分析服務暫時無法回應（HTTP ${resp.status}）：${errText.slice(0, 160)}`);
  }

  const data = (await resp.json()) as {
    stop_reason?: string;
    content?: Array<{ type: string; text?: string }>;
  };

  if (data.stop_reason === 'refusal') {
    throw new Error(
      'AI 安全機制婉拒判讀這份文件（本次未扣除試用次數），請確認已遮蔽姓名、身分證等個人可辨識資料，或僅擷取保障／收據明細頁後再試。'
    );
  }
  if (data.stop_reason === 'max_tokens') {
    throw new Error(
      '整理報告內容過長被截斷（本次未扣除試用次數），建議減少單次檔案頁數後再試一次。'
    );
  }

  const text = (data.content || [])
    .filter((b) => b.type === 'text' && b.text)
    .map((b) => b.text)
    .join('\n');

  return extractJsonObject(text);
}

async function callGemini(
  apiKey: string,
  model: string,
  input: ClaimInput
): Promise<Record<string, unknown>> {
  const parts: Array<Record<string, unknown>> = [
    { text: `${SYSTEM_PROMPT}\n\n${buildUserPrompt(input)}` },
  ];

  for (const file of input.files) {
    parts.push({
      inlineData: {
        mimeType: file.mimeType,
        data: file.base64,
      },
    });
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    console.error('Gemini API failed with status:', resp.status);
    throw new Error(`分析服務暫時無法回應（HTTP ${resp.status}）：${errText.slice(0, 160)}`);
  }

  const data = (await resp.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const text =
    data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n') || '{}';

  return extractJsonObject(text);
}

async function handleStatus(request: Request, env: Env): Promise<Response> {
  const { provider, model } = resolveProvider(env);
  const dateKey = getTaiwanDateKey();
  const globalLimit = getPositiveInt(env.DAILY_GLOBAL_LIMIT, 30);
  const ipLimit = getPositiveInt(env.DAILY_IP_LIMIT, 5);
  const ipHash = await hashIp(getClientIp(request));

  const [globalUsed, ipUsed] = await Promise.all([
    getCounter(env, `quota:global:${dateKey}`),
    getCounter(env, `quota:ip:${dateKey}:${ipHash}`),
  ]);

  const status: ProxyStatus = {
    ready: provider !== 'none',
    provider,
    model,
    dailyGlobalLimit: globalLimit,
    dailyIpLimit: ipLimit,
    remainingGlobal: Math.max(0, globalLimit - globalUsed),
    remainingIp: Math.max(0, ipLimit - ipUsed),
    storageMode: env.QUOTA_KV ? 'kv' : 'memory',
  };

  return jsonResponse(status);
}

async function handleEstimate(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method Not Allowed' }, 405);
  }

  const { provider, model } = resolveProvider(env);
  if (provider === 'none' || !model) {
    return jsonResponse(
      {
        error:
          '目前尚未設定 AI 金鑰（本機測試請先在 .dev.vars 填入 ANTHROPIC_API_KEY 或 GEMINI_API_KEY；正式站請於 Cloudflare 設定 Secret）。你也可以先點首頁「免上傳・先看範例結果」看示範！',
        code: 'NO_API_KEY',
      },
      503
    );
  }

  const dateKey = getTaiwanDateKey();
  const globalLimit = getPositiveInt(env.DAILY_GLOBAL_LIMIT, 30);
  const ipLimit = getPositiveInt(env.DAILY_IP_LIMIT, 5);
  const ipHash = await hashIp(getClientIp(request));

  const globalKey = `quota:global:${dateKey}`;
  const ipKey = `quota:ip:${dateKey}:${ipHash}`;

  const [globalUsed, ipUsed] = await Promise.all([
    getCounter(env, globalKey),
    getCounter(env, ipKey),
  ]);

  if (globalUsed >= globalLimit) {
    return jsonResponse(
      {
        error: '今日全站免費額度已用完，明天 00:00 自動重置，歡迎先點上方操作範例看看！',
        code: 'GLOBAL_QUOTA_EXCEEDED',
      },
      429
    );
  }

  if (ipUsed >= ipLimit) {
    return jsonResponse(
      {
        error: `你今天的免費試用次數（${ipLimit} 次）已用完，明天 00:00 自動重置，歡迎先點上方操作範例看看！`,
        code: 'IP_QUOTA_EXCEEDED',
      },
      429
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: '無法讀取送出內容，請重新再試。' }, 400);
  }

  const validated = validateInput(body);
  if (!validated.ok) {
    return jsonResponse({ error: validated.error }, 400);
  }

  const input = validated.data;
  const activeModel = resolveModelForScenario(env, input.scenario);

  try {
    const rawJson =
      provider === 'claude'
        ? await callClaude(env.ANTHROPIC_API_KEY!, activeModel, input)
        : await callGemini(env.GEMINI_API_KEY!, activeModel, input);

    await Promise.all([incrementCounter(env, globalKey), incrementCounter(env, ipKey)]);

    const report = normalizeReport(rawJson, provider, input.scenario);

    return jsonResponse({
      report,
      quota: {
        remainingGlobal: Math.max(0, globalLimit - (globalUsed + 1)),
        remainingIp: Math.max(0, ipLimit - (ipUsed + 1)),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : '分析失敗，請稍後再試。';
    return jsonResponse({ error: message }, 502);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/status') {
      return handleStatus(request, env);
    }
    if (url.pathname === '/api/estimate') {
      return handleEstimate(request, env);
    }

    return env.ASSETS.fetch(request);
  },
};
