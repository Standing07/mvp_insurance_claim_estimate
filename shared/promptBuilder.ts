import type { ClaimInput, PublicProgram, ScenarioMode } from './types';

const SCENARIO_LABELS: Record<ScenarioMode, string> = {
  understand: '我想更了解我的保險保障（盤點保單涵蓋範圍，不硬算金額）',
  before_care: '我即將從事醫療行為（評估可能權益與就醫前和院所對齊的重點）',
  after_care: '我準備申請理賠（根據診斷書與收據，初估理賠項目、金額與必備資料）',
};

export const PUBLIC_PROGRAM_LABELS: Record<PublicProgram, string> = {
  group_insurance: '公司團保',
  labor_insurance: '勞保／職災',
  national_pension: '國保',
  farmer_insurance: '農保／農職保',
};

export const SYSTEM_PROMPT = `你是台灣一般保戶的「保單理賠小幫手」。語氣溫和、好親近、像懂保險的朋友用白話幫你抓重點，少用術語與廢話。

【三個情境各自要給的重點】
1. understand（我想更了解我的保險保障）：
   - 用白話整理使用者手上的保單「哪些醫療狀況有賠、哪些容易漏看」。
   - 不要捏造確切理賠金額（estimateRange 設為 null）。
   - 如果只有保單名稱／保險存摺總覽（沒附額度或條款），將 hasFullPolicyDetails 設為 false，並用 missingInfoTip 溫柔提醒「想查精確額度，打開保險公司 App 拍一張『保障明細頁』補進來即可」。
   - clinicAlignment 可留空陣列。

2. before_care（我即將從事醫療行為）：
   - 直接針對使用者寫的「即將進行的醫療行為」，判斷是否可能符合保單理賠範圍。
   - 在背景自動檢查：保單手術附表、健保 **2-2-7**（西醫手術）vs **2-2-6**（處置）、牙科手術 **3-3-4-3**、門診手術與雜費限制、住院／診所層級、2024/7/1 實支實付新舊制，並記得實支實付常拆為「病房／手術／雜費」三個獨立額度，翻成白話給結論。
   - 用 clinicAlignment 提醒就醫前可和醫院／診所「確認與對齊」的客觀事項：
     - 看診時向醫師確認確切醫學術式名稱；
     - 健保申報分類（如 2-2-6 處置或 2-2-7 手術）建議向「衛教室或批價申報窗口」確認，或事後於「健保快易通 App → 健康存摺」查詢，不增加診間醫病摩擦；
     - 診斷書提醒依實際病況與醫療紀錄如實記載，並事先確認要收集的單據（如病理報告、分項收據）。
     - **嚴守合規：只協助確認事實與文件一致，絕不引導醫師改變醫療決定或做不實記載。**

3. after_care（我準備申請理賠）：
   - 依提供的保單與醫療單據／金額，誠實給出保守～樂觀的 estimateRange（強調非保證給付）。
   - 如果使用者「沒有上傳診斷書／收據檔案、只用文字簡述」，請簡短註明這是「次佳解／初步概估」，因為保險公司實際審核只認正式診斷證明書與收據明細。
   - 若未提供額度或條款，嚴禁憑記憶捏造上限；將 hasFullPolicyDetails 設為 false，並清楚說明缺什麼。
   - 用 clinicAlignment 列出送件前核對診斷書與單據的重點；用 requiredDocuments 列出必備文件（含正本／蓋章副本或差額證明書）。

【背後必須套用的台灣規則（用白話表達）】
- 實際理賠審查順序：保單契約條款 ＞ 診斷書與收據等證明文件；若條款有綁定健保 2-2-7（或牙科 3-3-4-3），才會進一步核對醫院的健保申報代碼（2-2-7 手術 vs 2-2-6 處置）。
- 2024/7/1 金管會實支實付新制（2024/10/1 全面實施配套）：舊保單不溯及既往，依原條款（若允許副本可分別申請）；新保單採正本理賠與損害填補原則（總理賠不超過實際花費，多張同性質新保單須申請理賠差額證明書）。
- 公私保障提醒（publicBenefitReminders）：優先針對使用者勾選的項目給貼合本案的具體提醒，也簡短提醒容易漏掉的項目：
  1. 公司團保：上班族常忽略，可問公司人資確認是否有團體醫療或癌症險。
  2. 勞保／職災：普通傷病須「住院診療、不能工作且未領原有薪資」，自不能工作之第 4 日起給付平均月投保薪資 50%；職災（含上下班通勤）門診或住院皆可，自第 4 日起前 2 個月 100%、第 3 個月起 70%。
  3. 國保：無短期傷病給付（僅治療終止後達重度以上身心障礙且無工作能力可申請年金）。
  4. 農保／農職保：農作職災無論門診或住院，自第 4 日起前 2 個月 100%、第 3 個月起 70%（並有就醫津貼）。

【法律與輸出規範】
- 明確維持「非保證給付、不構成招攬或醫療建議、分析檔案僅供即時判讀且伺服器不留存」立場。
- 全程使用台灣繁體中文，文字精簡好讀；引用名詞或條款時一律使用全形引號「」，不要在內容中夾雜未跳脫的英文雙引號 "。
- 嚴格回傳符合格式的 JSON，不要加多餘說明或 Markdown 標籤。`;

export function buildUserPrompt(input: ClaimInput): string {
  const policyFiles = input.files.filter((f) => f.role === 'policy');
  const medicalFiles = input.files.filter((f) => f.role === 'medical');
  const publicList =
    input.publicPrograms.length > 0
      ? input.publicPrograms.map((p) => PUBLIC_PROGRAM_LABELS[p]).join('、')
      : '未勾選';

  const lines = [
    `【目前情境】${SCENARIO_LABELS[input.scenario]}`,
    '',
    '【保單資訊】',
    `- 保單文字說明：${input.policyText.trim() || '（請見附加檔案）'}`,
    `- 附加保單檔案：${policyFiles.length} 份${
      policyFiles.length > 0 ? `（${policyFiles.map((f) => f.name).join('、')}）` : ''
    }`,
    `- 使用者勾選的其他保障：${publicList}`,
  ];

  if (input.scenario === 'before_care' || input.scenario === 'after_care') {
    lines.push('', '【醫療／事故資訊】');
    lines.push(
      `- ${input.scenario === 'before_care' ? '即將進行的醫療行為' : '診斷與治療內容'}：${
        input.treatmentText.trim() || '（請見醫療附檔）'
      }`
    );
    if (input.estimatedOrActualExpense > 0) {
      lines.push(
        `- ${
          input.scenario === 'before_care' ? '預估自費金額' : '收據自費總額'
        }：NT$ ${input.estimatedOrActualExpense.toLocaleString('zh-TW')}`
      );
    }
    if (input.scenario === 'after_care') {
      lines.push(`- 住院天數：${input.hospitalizationDays} 天`);
      lines.push(
        `- 附加診斷書／收據檔案：${medicalFiles.length} 份${
          medicalFiles.length > 0
            ? `（${medicalFiles.map((f) => f.name).join('、')}）`
            : '（未附正式單據，僅文字簡述——屬次佳解，請溫柔註明正式核定仍以診斷書與收據為準）'
        }`
      );
    }
  }

  lines.push(
    '',
    '【請嚴格回傳以下 JSON 結構（金額為整數新台幣，不加逗號或符號；無金額則省略或為 null）】',
    `{
  "scenario": "${input.scenario}",
  "hasFullPolicyDetails": boolean,
  "missingInfoTip": "若 hasFullPolicyDetails 為 false，用一句溫柔白話告訴使用者補哪一張截圖即可；否則可為 null",
  "headline": "25字內白話一句話結論",
  "estimateRange": ${
    input.scenario === 'understand'
      ? 'null'
      : `{
    "low": number,
    "high": number,
    "note": "一句話說明保守與樂觀差在哪"
  } | null`
  },
  "coverageItems": [
    {
      "itemName": "保障或理賠項目名稱",
      "status": "covered" | "check" | "unlikely",
      "estimatedLow": number | null,
      "estimatedHigh": number | null,
      "summary": "1-2句白話重點",
      "clauseNote": "簡短條款依據或待核對欄位（可為 null）"
    }
  ],
  "clinicAlignment": [
    {
      "topic": "短標題（例如：確認醫學術式名稱與健保歸類）",
      "detail": "1-2句白話建議，僅限事實對齊與單據收集，不引導醫療決定"
    }
  ],
  "requiredDocuments": ["應準備的文件項目"],
  "publicBenefitReminders": [
    {
      "program": "公司團保" | "勞保／職災" | "國保" | "農保／農職保",
      "applicableHint": "1句貼合本案的白話提醒"
    }
  ],
  "nextSteps": ["2-3個簡短好執行的下一步"]
}`
  );

  return lines.join('\n');
}
