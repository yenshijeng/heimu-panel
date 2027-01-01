# heimu-panel　黑木村・領主帳本

LunaTalk 卡《邊境的奇蹟》的全面板。一天一回合：清晨派工、白天 3 個行動點、夜裡結算。數字只在這裡算，AI 只照結果敘事。

- `index.html`　面板入口（GitHub Pages 直接提供）
- `core.js`　規則核心（所有數值；Node 也能載入）
- `ui.js`　介面與載入器溝通
- `store.js`　存檔（IndexedDB，退回 localStorage）
- `loader/host_v1.0.js`　貼進卡片版面規則的載入器
- `test/core_test.js`　`node test/core_test.js`
- `test/e2e.py`　`python test/e2e.py`（要 Playwright 與 Chrome）

版本：面板 2.2.0／規則 2.2.0／載入器 1.0

## 想見你（aitai）版

- 打包：`python tools/build_aitai.py` → `aitai/panel.html`（單一檔，內嵌 core.js、map.js、ui.js；不含 store.js）。
- 上傳：到想見你的卡片「互動面板」編輯頁上傳 `aitai/panel.html`，層級選「整個畫面」（cover）、預設打開。
- 圖片：`img/*.webp` 逐張上傳成面板檔案，檔名不變（例 `map_base.webp`、`b_house.webp`、`p_lilith.webp`）。
- 測試：`python test/e2e_aitai.py`（用 `test/aitai_fake.js` 假裝平台）。
- ui.js 以 `window.aitai` 是否存在分流；GitHub Pages＋LunaTalk 載入器那條路沒有改動。
- 存檔（3.1.0 起）：進度放 `aitai.chatStorage` 的 `hm:c:<對話 id>`（只屬於這段對話，開新對話時平台整包複製）；`aitai.storage` 只放 `hm:idx`（各段的精簡進度，給「帶著別段對話的進度繼續」）。3.0.1 以前的 `hm:c:*` 留在 `aitai.storage` 不刪，第一次打開時抄過去。對話 id 與訊息 id 一律原樣存。
- 測試：`python test/e2e_save.py`（搬移、開新對話、互不影響、退回、寫入次數）。
