# QRACON 官方網站入口與共用網域

這個 repository 管理共用網域 <https://qracon.entangletech.tw/>：

- 根路徑 `/` 自動顯示**最新年度**的官網。
- `/verify/` 是不分年度的證明文件查證網站。

## 網址怎麼分

| 網址 | 內容 | 由哪個 repository 部署 |
|---|---|---|
| `/` | 最新年度官網（以根路徑重新建置） | 本 repository |
| `/verify/` | 證明文件查證網站 | 本 repository |
| `/2026/` | 2026 年度官網 | `QRACON-tw/2026` |
| `/2026/tarot/`、`/2026/orienteering/` | 塔羅、大地遊戲（子網站） | `QRACON-tw/2026` 的部署流程一起建置 |

年度網站和根路徑是同一份內容，所以 `/` 和 `/2026/` 都能瀏覽 2026 年官網。DNS 把 `qracon.entangletech.tw` 以 CNAME 指向 `QRACON-tw.github.io`，自訂網域設定在本 repository 的 Pages 設定裡。各年度 repository 的 Pages 沿用同一個網域，以 repository 名稱當路徑。

## 自動部署

`.github/workflows/deploy.yml` 會在下列時機執行：

- 每 15 分鐘排程一次：找出 QRACON-tw 裡名稱是四位數年份、公開、已啟用 Pages、未封存的 repository，取最大的年份當最新年度。如果該年度 `main` 從上次部署後有新 commit，就重新部署；沒有就跳過。
- 本 repository 的 `main` 有新 commit 時。
- 在 Actions 頁手動執行（Run workflow）時。

部署流程：clone 最新年度的 `main` → 依它鎖定的相依套件安裝（`pnpm install --frozen-lockfile`）→ 以根路徑建置 → 複製本 repository 的 `verify/` 到 `/verify/`（覆蓋年度網站同名路徑）→ 發布到 GitHub Pages。

判斷是否部署、建置、發布分成三個工作，只有發布工作拿得到 Pages 寫入權限；所有 Actions 都釘在固定的 commit。

## 明年（新年度）怎麼接上

1. 在 QRACON-tw 建立公開的年度 repository，名稱就是年份（例如 `2027`），在它的 Settings → Pages 啟用 GitHub Actions 部署。
2. 年度網站要能以 `ASTRO_BASE_PATH=/` 建置（2026 年的 `astro.config.mjs` 已經這樣寫，可以照抄），並用 pnpm 與 `pnpm-lock.yaml` 鎖定相依套件。
3. 不需要改本 repository，也不需要設定任何 token：下一次排程就會發現新年度，把根路徑換成新年度官網。
4. 想讓切換馬上生效，到本 repository 的 Actions 手動執行一次。

在新年度準備好之前，不要先把空的年度 repository 設為公開並啟用 Pages，否則根路徑會被換成未完成的網站。

## 證明文件查證 `/verify/`

輸入文件印章上的 6 碼驗證編號加本名，瀏覽器在本機導出解密鑰匙，解密並預覽主辦單位留存的原件（每頁一張圖）。查詢不經過任何伺服器。

| 檔案 | 用途 |
|---|---|
| `verify/index.html`、`verify.css`、`app.js` | 查證頁面 |
| `verify/core.js` | 編號正規化、鑰匙導出與解密；必須和私有工具 `lib/crypto.mjs` 保持一致 |
| `verify/data/` | 只有加密檔。檔名由「編號＋本名」導出，沒有對照表，看不出誰拿了什麼文件 |
| `verify/assets/` | 圖示與印章範例圖 |

### 發布新一批文件

加密檔由私有 repository `QRACON-tw/Qracon2026_Verify`（證明文件工具，**不可公開**）產生：

1. 在工具 repository 照它的 README 發號、產生 PDF，執行 `node bin/qv.mjs check <年度>` 核對。
2. `node bin/qv.mjs publish <本 repository>/verify`：重新加密所有年度的文件，寫進 `verify/data/`。
3. 在本機開啟查證頁實際查幾份（見下方「本機預覽」），確認找得到、錯誤姓名查不到。
4. 提交並推送本 repository，部署流程會自動更新網站。

不要手動編輯 `verify/data/`。2026 年發布 588 份文件、2,518 個加密檔，約 140 MB。

### 修改查證頁

- 改了 `verify.css` 或 `app.js` 後，把 `index.html` 引用網址上的 `?v=` 版本號一起改掉，避免使用者拿到新舊混雜的快取。
- 改了 `core.js` 的解密邏輯，要同步修改工具的 `lib/crypto.mjs`，並跑工具的測試。
- `index.html` 有內容安全政策（CSP）：只允許本站的程式與資料、Google Fonts，以及解密後顯示用的 `blob:` 圖片。要加外部資源時記得一起調整，否則瀏覽器會擋下來。
- `index.html` 也設了 `referrer` 為 `no-referrer`：查詢網址可能帶驗證編號（`?code=`），不要外送。

## 本機預覽

```sh
python3 -m http.server 8000
# 開啟 http://localhost:8000/verify/
```

根路徑的年度官網要在年度 repository 裡預覽（`pnpm dev`）。

## 常見狀況

- **根路徑沒有更新**：到 Actions 看最近一次執行。排程在沒有新 commit 時會顯示成功但跳過部署；要強制重新部署就手動執行一次。
- **建置失敗在安裝相依套件**：年度 repository 的 `pnpm-lock.yaml` 和 `package.json` 不一致，或 `packageManager` 指定的 pnpm 版本無法用 corepack 取得。先在年度 repository 本機跑 `pnpm install --frozen-lockfile` 確認。
- **`/verify/` 查不到某份文件**：確認工具端已重新 `qv publish` 並推送；編號的 0 與 O、1 與 I 與 L 不會自動互換，查不到時頁面會提醒使用者逐字確認；姓名要填文件上的本名（暱稱、空白、全形半形與英文大小寫會自動忽略）。
- **自訂網域失效**：檢查本 repository 的 Settings → Pages 的自訂網域與 HTTPS，以及 DNS 的 CNAME 是否仍指向 `QRACON-tw.github.io`。
