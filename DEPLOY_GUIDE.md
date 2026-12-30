# 上線部署指引（Cloudflare Workers 單站版）

這份指引說明如何把 **保單理賠小幫手（ClaimEstimate TW）** 安全部署到你現有的 Cloudflare Workers 環境（跟 `mrstan.net` 同架構），確保：
- **API Key 絕對不外洩到瀏覽器**（只存在 Cloudflare Secret）
- **即使社團貼文爆紅，帳單也不會失控**（內建每日全站 30 次、單一 IP 5 次上限，可隨時調整）

---

## 一、部署前檢查（只在本機，尚未公開）

1. 先在本機跑完建置並用瀏覽器確認畫面與 3 個互動範例都滿意：
   ```bash
   npm run build
   npm run dev:worker
   ```
   打開 `http://127.0.0.1:8787` 檢查。
2. 確認你準備哪一把 API Key（**二選一即可**，有填 Claude 會優先用 Claude）：
   - **Anthropic Claude API Key**（建議，搭配 Claude Taiwan 社團最有共鳴；預設模型 `claude-sonnet-5-6`）
   - **Google Gemini API Key**（備選；預設模型 `gemini-3.8-flash`）

---

## 二、建立 Cloudflare KV（建議，讓每日免費額度跨節點準確生效）

> 不建 KV 也能跑，但免費額度只存在單一節點記憶體裡，重啟會歸零。花 1 分鐘建一個 KV 最保險：

1. 登入 Cloudflare Dashboard → 左側 **Storage & Databases → KV** → 點 **Create a namespace**，命名為 `claim-estimate-quota`。
2. 複製產生的 **Namespace ID**。
3. 打開 [`wrangler.jsonc`](wrangler.jsonc)，取消最下方 `kv_namespaces` 的註解並貼入該 ID。

---

## 三、把專案部署到 Cloudflare Workers

### 方式 A：接 GitHub 自動部署（與你其他 `mrstan.net` 專案相同）
1. 在 GitHub **Settings → Applications → Cloudflare** 把 `mvp_insurance_claim_estimate` 加入存取清單（注意：目前清單僅含 power / tree / medals / mrstan-home）。
2. 在 Cloudflare Dashboard → **Workers & Pages → Create → Import a repository** 選 `Standing07/mvp_insurance_claim_estimate`：
   - **Build command**：`npm run build`
   - **Deploy command**：`npx wrangler deploy`
3. 部署完後，進該 Worker 的 **Settings → Variables and Secrets → Add**，新增 **Secret**（務必選 Encrypt / Secret，不要選 Plaintext）：
   - `ANTHROPIC_API_KEY` = 你的 Anthropic Key（或改設 `GEMINI_API_KEY`）
4. 在 **Settings → Domains & Routes** 綁定自訂網域 **`claim.mrstan.net`**；等實際測試 AI 準度與體驗滿意後，再決定是否同步把一張卡片掛到 `mrstan.net` 總站首頁並對外宣傳。

### 方式 B：從本機終端機手動部署
```bash
npx wrangler login
npx wrangler secret put ANTHROPIC_API_KEY
npm run build
npx wrangler deploy
```

---

## 四、控制成本與隨時微調（不用改程式碼）

在 Cloudflare Dashboard → Worker → **Settings → Variables and Secrets** 可隨時修改：
- `DAILY_GLOBAL_LIMIT`：全站每日免費上限（預設 `30`；社團發文當天可先維持 30，想放寬再調高）
- `DAILY_IP_LIMIT`：單一訪客每日上限（預設 `5`）
- `CLAUDE_MODEL`：主力精準模型，預設 `claude-sonnet-5-6`（用於「我即將從事醫療行為」與「我準備申請理賠」的條款比對與試算）
- `CLAUDE_FAST_MODEL`：輕量高速模型，預設 `claude-haiku-5-5`（用於「我想更了解我的保險保障」的快速盤點，節省 token 成本）
- `GEMINI_MODEL`：Gemini 主力模型，預設 `gemini-3.8-flash`
- `GEMINI_FAST_MODEL`：Gemini 輕量模型，預設 `gemini-3.5-flash-lite`

> 當每日額度用完時，網頁會自動提示訪客明天 00:00 重置，並引導回首頁先看操作範例，不會出現錯誤白屏。
