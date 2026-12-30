import type { DemoScenario, ScenarioMode } from '../../shared/types';

export const DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: 'demo-understand',
    scenario: 'understand',
    chipLabel: '範例：保險存摺盤點',
    input: {
      scenario: 'understand',
      policyText:
        '【模擬範例清單（類似保險存摺畫面）】\n・A 人壽：住院醫療終身健康保險（有效）\n・A 人壽：手術醫療終身健康保險（有效）\n・B 人壽：公司團體健康保險（有效）\n・B 人壽：公司團體定期壽險（有效）',
      publicPrograms: ['group_insurance', 'labor_insurance'],
      treatmentText: '',
      estimatedOrActualExpense: 0,
      hospitalizationDays: 0,
    },
    report: {
      scenario: 'understand',
      hasFullPolicyDetails: false,
      missingInfoTip:
        '目前只看到保單名稱（還沒看到保額、附約與條款）。想算出更準的金額，只要打開該家保險公司 App 拍一張「保障明細頁」補進來就好。',
      headline: '你有基本的住院與手術保障，也別漏掉公司的團體保險',
      coverageItems: [
        {
          itemName: '住院醫療終身險（個人）',
          status: 'covered',
          summary: '通常涵蓋住院期間的定額津貼（住幾天領幾天），屬於基本保障。',
          clauseNote: '待補拍保障明細頁，確認每日給付金額與有沒有包含實支實付。',
        },
        {
          itemName: '手術醫療終身險（個人）',
          status: 'check',
          summary: '開刀或符合定義的手術可申請定額給付，但早期保單常常對「門診手術」有限制。',
          clauseNote: '若要看門診手術（如大腸鏡切息肉）賠不賠，需對照條款有沒有綁定健保 2-2-7。',
        },
        {
          itemName: '公司團體健康保險',
          status: 'covered',
          summary: '上班族最容易忘記！通常包含基礎醫療或住院實支，常常可以跟個人保單一起申請。',
          clauseNote: '可向公司人資索取「團保保障簡表」留存。',
        },
        {
          itemName: '高額自費醫材（雜費）',
          status: 'check',
          summary: '只從這張清單看不出你有沒有「實支實付附約」（幫你出防沾黏、微創耗材的那種）。',
          clauseNote: '很多實支實付掛在主約底下的「附約」，保險存摺總覽頁不會全部列出來。',
        },
      ],
      clinicAlignment: [],
      requiredDocuments: [
        '個人保單的「保障明細頁」截圖（從保險公司 App 查最快）',
        '公司團保的給付簡表（向人資詢問即可）',
      ],
      publicBenefitReminders: [
        {
          program: '公司團保',
          applicableHint: '已看到你有團保！就醫或住院時記得一併向公司人資索取申請書。',
        },
        {
          program: '勞保／職災',
          applicableHint:
            '有勞保者，普通傷病須住院診療、不能工作且未領原有薪資，自不能工作之第 4 日起給付平均月投保薪資 50%；職災（含上下班通勤）門診或住院皆可，前 2 個月 100%、第 3 個月起 70%。',
        },
        {
          program: '國保',
          applicableHint: '無短期傷病給付，僅治療終止後達重度以上身心障礙可申請年金。',
        },
        {
          program: '農保／農職保',
          applicableHint:
            '農作職災無論門診或住院，第 4 日起前 2 個月 100%、第 3 個月起 70%（並有就醫津貼）。',
        },
      ],
      nextSteps: [
        '打開 A 人壽 App 拍一張「保障明細頁」，確認底下還有哪些醫療附約。',
        '把這份清單存起來，之後要看門診手術或住院時，直接切換到「我即將從事醫療行為」先查一次。',
      ],
      providerUsed: 'demo',
    },
  },
  {
    id: 'demo-before',
    scenario: 'before_care',
    chipLabel: '範例：門診切大腸息肉',
    input: {
      scenario: 'before_care',
      policyText:
        '【模擬範例保單】2018 年投保實支實付醫療附約（計畫 10）：\n・住院雜費與住院手術各上限 10 萬\n・門診手術限額 1.5 萬（條款寫明限符合健保 2-2-7 手術）',
      publicPrograms: ['group_insurance', 'labor_insurance'],
      treatmentText: '門診做無痛大腸鏡檢查，如果現場發現息肉會一併切除並用止血夾（當天回家）',
      estimatedOrActualExpense: 18500,
      hospitalizationDays: 0,
    },
    report: {
      scenario: 'before_care',
      hasFullPolicyDetails: true,
      headline: '關鍵在院方健保歸類是 2-2-7 還是 2-2-6，去之前先確認就好',
      estimateRange: {
        low: 0,
        high: 15000,
        note: '若歸類為 2-2-6 處置且嚴格依條款審核可能為 0；若符合 2-2-7 手術，最高在 1.5 萬限額內。',
      },
      coverageItems: [
        {
          itemName: '門診息肉切除與止血夾耗材',
          status: 'check',
          estimatedLow: 0,
          estimatedHigh: 15000,
          summary:
            '因為這張保單寫明手術須符合「健保 2-2-7（手術章節）」，如果醫院向健保申報的是「2-2-6（處置章節）」，即使診斷書寫手術也可能卡關。',
          clauseNote: '條款：門診手術每次上限 NT$ 15,000（限健保 2-2-7）。',
        },
        {
          itemName: '無痛舒眠麻醉費用',
          status: 'unlikely',
          estimatedLow: 0,
          estimatedHigh: 3500,
          summary:
            '如果是例行健康檢查順便做無痛，保險公司常排除麻醉費；如果是因腹痛、血便等症狀就醫，機會較高。',
          clauseNote: '一般醫療險不理賠單純預防性健康檢查項目。',
        },
      ],
      clinicAlignment: [
        {
          topic: '確認醫學術式名稱與健保歸類',
          detail:
            '看診時向醫師確認確切醫學術式名稱；健保申報歸類（2-2-6 處置或 2-2-7 手術）可一併向「衛教室或批價申報窗口」確認，或事後於「健保快易通 App → 健康存摺」查詢。',
        },
        {
          topic: '確認診斷書會如實寫清就醫原因與完整術式',
          detail:
            '開立診斷書前，確認實際的就醫症狀（若有）與完整切除術式名稱都有如實記載，避免只寫「大腸鏡檢查」。',
        },
        {
          topic: '預先確認要收集的醫院單據',
          detail:
            '提醒自己當天記得拿「含分項明細的醫療收據」，回診看報告時順便申請「病理組織切片報告影本」。',
        },
      ],
      requiredDocuments: [
        '診斷證明書正本',
        '醫療費用收據與費用明細表（分開看麻醉費與止血夾）',
        '大腸鏡檢查報告與病理切片報告影本',
      ],
      publicBenefitReminders: [
        {
          program: '公司團保',
          applicableHint: '部分團保的門診手術條款比較寬鬆，送件前值得問問公司團保窗口。',
        },
        {
          program: '勞保／職災',
          applicableHint: '一般門診切息肉未住院，不適用勞保普通傷病給付（須住院第 4 日起）。',
        },
        {
          program: '國保',
          applicableHint: '無短期門診或手術傷病給付。',
        },
        {
          program: '農保／農職保',
          applicableHint: '非農作職災事故，不適用農職保傷病給付。',
        },
      ],
      nextSteps: [
        '先問保險業務員：「如果醫院申報 2-2-6 處置，這張保單實務上有沒有給付或融通空間？」',
        '做完檢查與切除後，拿回診斷書、明細收據與病理報告，切到「我準備申請理賠」再初估一次。',
      ],
      providerUsed: 'demo',
    },
  },
  {
    id: 'demo-after',
    scenario: 'after_care',
    chipLabel: '範例：住院微創手術',
    input: {
      scenario: 'after_care',
      policyText:
        '【模擬範例保單（兩張）】\n1. A 公司（2020 年投保實支實付）：雜費 12 萬、病房每日 2,000、手術 10 萬（可副本理賠）\n2. B 公司（2025 年投保實支實付）：雜費 15 萬、病房每日 3,000（新制正本理賠＋損害填補）',
      publicPrograms: ['group_insurance', 'labor_insurance'],
      treatmentText:
        '急性膽囊炎住院 4 天做腹腔鏡膽囊切除手術。收據自費：單人病房差額 12,000、手術費 16,000、防沾黏貼片與止血耗材等雜費 58,000。',
      estimatedOrActualExpense: 86000,
      hospitalizationDays: 4,
    },
    report: {
      scenario: 'after_care',
      hasFullPolicyDetails: true,
      headline: '兩張保單都在額度內，關鍵是「正本收據要先給哪一家」',
      estimateRange: {
        low: 82000,
        high: 164000,
        note: '保守約 8.2 萬～8.6 萬（新制以不超過實際花費為限）；若舊制副本與新制正本分別核算，才可能拉高到約 16.4 萬，送件前先問清楚兩家順序。',
      },
      coverageItems: [
        {
          itemName: 'A 公司（2020 舊制・可副本）',
          status: 'covered',
          estimatedLow: 82000,
          estimatedHigh: 82000,
          summary:
            '2024/7/1 前買的舊保單不受新制影響，可憑蓋章副本申請。雜費 5.8 萬＋手術 1.6 萬全額在內；病房費上限每日 2,000 元，4 天最多 8,000 元。',
          clauseNote: '舊保單依原條款辦理（病房 2,000×4＝8,000）。',
        },
        {
          itemName: 'B 公司（2025 新制・須正本）',
          status: 'check',
          estimatedLow: 4000,
          estimatedHigh: 82000,
          summary:
            '新制採「損害填補（總理賠不超過實際花費）」且收正本收據。若扣抵 A 已賠金額則補病房差額 4,000 元；實務核付方式依兩家送件順序而定。',
          clauseNote: '適用金管會 2024/7/1 實支實付新制（2024/10/1 全面實施配套）。',
        },
      ],
      clinicAlignment: [
        {
          topic: '核對診斷書日期與術式',
          detail: '確認有寫明「急性膽囊炎」「腹腔鏡膽囊切除手術」及確切住院起訖（共 4 天），天數會直接影響病房費與勞保資格。',
        },
        {
          topic: '出院一次申請正本＋蓋章副本',
          detail: '別把唯一正本寄給只要求副本的舊保單！出院時直接請櫃檯開「正本 1 份＋蓋『與正本相符』章副本 1 份＋明細表 2 份＋診斷書 2 份」。',
        },
      ],
      requiredDocuments: [
        '診斷證明書正本（建議申請 2 份）',
        '醫療費用收據「正本 1 份」＋「加蓋醫院『與正本相符』章副本 1 份」',
        '住院費用明細表（區分病房費、手術費、醫材雜費）',
        '若同時有多張新制同性質實支，向首家申請「理賠差額證明書」',
      ],
      publicBenefitReminders: [
        {
          program: '公司團保',
          applicableHint: '上班族別漏申請！可憑副本收據一併詢問公司人資能否申請團保醫療。',
        },
        {
          program: '勞保／職災',
          applicableHint:
            '這次住院剛好滿 4 天！若住院診療期間不能工作且未領原有薪資，自不能工作之第 4 日起可申請勞保普通傷病給付（平均月投保薪資 50%）。',
        },
        {
          program: '國保',
          applicableHint: '無短期住院傷病給付。',
        },
        {
          program: '農保／農職保',
          applicableHint: '非農作職災，不適用農職保傷病給付。',
        },
      ],
      nextSteps: [
        '先問 A、B 兩家理賠客服或業務員：正本收據要先交給 B 還是先給 A？',
        '同步確認自己請病假期間是否有領半薪／無薪，符合條件就能一併送件勞保普通傷病給付。',
      ],
      providerUsed: 'demo',
    },
  },
];

export function getDemoByScenario(scenario: ScenarioMode): DemoScenario | undefined {
  return DEMO_SCENARIOS.find((d) => d.scenario === scenario);
}
