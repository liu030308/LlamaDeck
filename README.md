# LlamaDeck — llama.cpp 桌面啟動器

作者：**J.-W. Liu**  
授權：MIT License

基於 **Electron + React + TypeScript + Tailwind CSS** 打造的現代深色風格 Windows `llama.cpp` 桌面啟動器、模型管理器與即時硬體監測工具。

## 主要功能

- **系統即時監測（監測頁）**
  - 即時顯示 **VRAM**、**GPU 使用率 / 溫度 / 功耗**（`nvidia-smi`）、**RAM**、**CPU** 與即時折線圖。
  - **Token 用量統計**（今日 / 最近 7 天 / 最近 30 天 / 累計長條圖）與 **輸入 / 輸出實時速度 (t/s)**，透過 `llama-server --metrics` 自動統計。
- **模型管理（模型頁）**
  - 自動掃描本地 `.gguf` 資料夾，辨識量化格式與參數量，一鍵載入至運行頁。
  - **一鍵匯入現有 `.gguf` 模型**（支援多選、路徑參照零複製匯入，移除清單不刪原檔）。
  - 內建 **HuggingFace GGUF 搜尋與下載器**，支援進度條、速度顯示與中途取消。
- **運行控制與區域網分享（運行頁）**
  - 一鍵切換 **允許區域網連線 (LAN / `0.0.0.0`)**，自動偵測本機乙太網路 / Wi-Fi / ZeroTier IP，附一鍵複製端點、選填 `--api-key` 與**一鍵放行 Windows 防火牆埠口**。
  - 完整參數控制（Host、Port、GPU Layers `-ngl`、Context `-c`、Batch `-b`、Threads `-t`、並發槽 `-np`、Flash Attention `-fa`、額外 CLI 參數）、多組啟動預設與即時終端日誌。
- **內建對話測試（首頁）**
  - 直接透過 OpenAI 相容串流 API 與啟動中的模型對話，即時顯示生成速度 (`t/s`) 與 Token 數。
- **環境管理（環境頁）**
  - 兩步驟安裝精靈：**步驟 1 選 `llama.cpp` 版本 → 步驟 2 選 GPU 加速 / CPU 運算**（預設隱藏 ARM64），一鍵下載解壓並切換使用，也支援手動指定現有 `llama-server.exe`。
- **檢查更新與設定保留（設置頁）**
  - 內建檢查 GitHub Releases 新版本與一鍵下載更新；所有設定、已匯入模型清單、啟動預設與 Token 統計皆保存在獨立的系統資料目錄（`%APPDATA%\llamadeck`），更新版本時自動無痛保留，並支援匯出 / 匯入 JSON 備份。

## 開發與打包

```powershell
# 安裝依賴
npm install

# 開發模式（支援熱重載）
npm run dev

# 建置前端並啟動
npm run build
npm start

# 打包 Windows 可攜版 .exe（輸出於 release/）
npm run dist
```

打包產出位於 `release/`：
- `release/LlamaDeck-1.0.0-Portable.exe`（單一免安裝可攜檔）
- `release/win-unpacked/LlamaDeck.exe`（解壓縮目錄版）
