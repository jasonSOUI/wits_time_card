# Timesheet 自動產生器（Wits Time Card）

一個**純前端、零後端、資料完全保存在瀏覽器本機**的每月工時表（`.xlsx`）自動產生器。  
選擇年月後自動載入台灣國定假日與補班日，在互動式月曆上設定請假、颱風假、補假與加班時段，即可即時預覽並一鍵匯出與公司原格式完全一致的 Excel 工時表。

- **線上網址**：https://wits-time-card.pages.dev/
- **隱私保證**：所有運算皆在使用者瀏覽器本機完成，設定與休假紀錄存於 `localStorage`，不需輸入 `SR #` 與工作內容，零公司機密外流風險。

---

## 核心功能

### 1. 台灣行事曆自動判定（雙層備援）
- **離線優先**：專案內建 2025～2027 年 `TaiwanCalendar` 政府辦公日曆表（`public/calendar/{year}.json`），即使在公司內網封鎖外網仍可正常運作。
- **線上同步**：查詢未來尚未內建的年份或手動點擊同步時，自動從 jsDelivr CDN 抓取並快取於 `localStorage`；若無資料則自動降級排除六日並提示。
- **自動辨識**：週一～週五國定假日自動帶入 `O02_Holiday` 與假日名稱；政府公告補班日自動納入工作日並標示「補班」；支援雙向手動覆寫（國定假日改回上班、補班日取消、週末納入等）。

### 2. 8-Slot 工作時間軸切分演算法
- 標準工時固定為 `09:00~12:00`（3h）＋ `13:00~18:00`（5h），自動跳過 `12:00~13:00` 午休。
- 支援單日單段或多段不重疊整點休假（最小單位 1 小時），依時間先後自動合併相鄰同類型時段並拆列，數學保證每日基準工時合計必為 **8 小時**。
- **請假欄位保護**：只要類型為 `O01_Leave`，強制清空 `Project Code` 與 `SR #`，備註固定輸出 `請假{N}小時`。

### 3. 自訂加班時段（`E07_Overtime`）
- 單日設定視窗採用 **「自訂請假／特殊假」與「自訂加班」雙頁籤**設計，操作清爽不眼花：
  - **工作日（平日／補班日）**：開放下班後 **`18:00 ~ 24:00`** 整點加班，附加於當日 8 小時上班／請假列之後。
  - **週六、週日**：開放全天 **`00:00 ~ 24:00`** 整點加班，僅產出 `E07_Overtime` 列（不額外補出正常上班列，且不計入 8h 基準工作日數）。
- 加班列自動帶入預設 `Project Code`、備註 `加班{N}小時`，並自動計入週統計 `SUMIF` 與總時數。

### 4. Excel 原格式 100% 還原匯出
- 透過 `exceljs` 載入已去識別化的靜態範本（`public/template.xlsx`）動態寫回：
  - 完整保留 **`TaskCode`**、**`Entries`（預設開啟頁籤）**、**`工作表1`** 三個頁籤。
  - 完整保留 `Task_0911` 名稱定義與 `D` 欄下拉選單驗證、合併儲存格（`D:F`、`J:L`）、框線、字型與 `I8` 填寫提示註解。
  - 自動更新 `K1`（Staff Name）、`A` 欄流水號、`B` 欄 `=WEEKDAY(C{r},2)` 公式、第 6 列 `C6:I6` `SUMIF` 範圍與 `J6` `=SUM(C6:I6)`。
  - 針對中文版 Excel 拉寬 `C` 欄（Date）寬度，避免兩位數日期顯示 `####`；並清除原範本殘留的孤兒外部連結名稱與異常 VML 屬性，開啟零警告。
- 下載檔名自動命名為 `Timesheet_{YYYY}_{MM}_{StaffName}.xlsx`。

### 5. 本機持久化與備份還原
- 個人基本設定（`Staff Name`、`Project Code`、`預設上班 Task`）與各月手動調整皆即時儲存於 `localStorage`。
- 支援一鍵 **匯出備份（`.json`）** 與 **匯入備份（`.json`）**，方便切換瀏覽器或更換電腦時快速還原，並內建格式檢核防呆。

---

## 各類型欄位輸出規則

| 類別 | Task (`D:F`) | Project Code (`G`) | Time (`H`) | SR # (`I`) | Description (`J:L`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **正常上班** | 預設 `E03_Coding and Perform SIT Plan` | 預設 `09PM16-P` | 依剩餘時數 | *(空白)* | *(空白)* |
| **國定假日** | `O02_Holiday` | 跟隨預設 Project Code | `8` | *(空白)* | 政府行事曆假日名稱（空值則填 `國定假日`） |
| **颱風假／補假** | `O02_Holiday` | 跟隨預設 Project Code | 依設定時數 | *(空白)* | `颱風假`、`補假` 或自訂文字 |
| **一般請假** | `O01_Leave` | **強制空白** | `1`～`8` | **強制空白** | `請假{N}小時` |
| **加班（平日／週末）** | `E07_Overtime` | 跟隨預設 Project Code | 平日 `1`～`6`／週末 `1`～`24` | *(空白)* | `加班{N}小時` |

---

## 技術棧

- **前端框架**：React 19 + TypeScript + Vite 6
- **樣式系統**：Tailwind CSS v4 + Lucide React Icons
- **Excel 引擎**：ExcelJS
- **單元測試**：Vitest（24 項自動化測試，涵蓋 8-Slot 切分、工作日／週末加班、Excel 讀寫還原與備份解析）
- **部署平台**：Cloudflare Pages（純靜態託管）

---

## 本機開發與指令

```bash
# 安裝相依套件
npm install

# 啟動本機開發伺服器
npm run dev

# 執行全部單元測試
npm test

# TypeScript 型別檢查與正式靜態建置（產出至 dist/）
npm run build

# 預覽正式建置產物
npm run preview
```

---

## 專案目錄結構

```text
├── public/
│   ├── calendar/                  # 內建台灣行事曆 JSON（2025.json ~ 2027.json）
│   └── template.xlsx              # 已去識別化之公司 Excel 基礎範本
├── src/
│   ├── components/
│   │   ├── CalendarGrid.tsx       # 互動式月曆（週一～週日）
│   │   ├── DayEditModal.tsx       # 單日設定視窗（原生 <dialog> + 請假／加班雙頁籤）
│   │   ├── PreviewPanel.tsx       # 即時 Excel 預覽表與週統計條
│   │   └── SettingsBar.tsx        # 基本設定、備份匯出／匯入與 KPI 統計摘要
│   ├── constants/
│   │   └── taskCodes.ts           # Task 代碼常數、預設設定與合法時段定義
│   ├── types/
│   │   └── timesheet.ts           # TypeScript 資料模型定義
│   ├── utils/
│   │   ├── calendar.ts            # TaiwanCalendar 雙層備援載入器
│   │   ├── excelExporter.ts       # ExcelJS 範本還原與下載引擎
│   │   ├── storage.ts             # localStorage 持久化與 JSON 備份匯出／匯入
│   │   └── timesheetEngine.ts     # 8-Slot 時間軸切分與加班計算核心
│   ├── App.tsx                    # 主工作台
│   ├── index.css                  # 全域樣式、原生 dialog 與 sticky 表格樣式
│   └── main.tsx                   # 進入點
├── DESIGN_SPEC.md                 # 系統設計規格書
└── vite.config.ts                 # Vite 與 Vitest 設定
```

---

## Cloudflare Pages 部署設定

連結 GitHub Repository 至 Cloudflare Pages，填入以下設定即可免環境變數自動部署：

- **Production branch**：`main`
- **Build command**：`npm run build`
- **Build output directory**：`dist`

---

## 維護說明

- **新增隔年台灣行事曆**：將新年度 `TaiwanCalendar` JSON 放入 `public/calendar/{year}.json` 並推送至 `main` 即可（未手動補檔時前端也會自動嘗試線上同步）。
- **開啟更多「預設上班 Task」下拉選項**：目前前端下拉選單僅保留 `E03_Coding and Perform SIT Plan`，其餘 31 項已註解保留於 `src/constants/taskCodes.ts`，需要時取消註解即可。
