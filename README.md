# Storytelling Studio｜英語說書練習室 v1.0

靜態網頁，無後端、無付費 API Key。以 GitHub Pages 的 HTTPS 執行。

## 快速部署（GitHub 網頁介面）
1. 解壓縮下載的 ZIP。
2. 登入 github.com。點 New repository 建立 Public repository，名稱例如 storytelling-studio（不要把學生資料放在 public repository）。
3. 建立後，選 Add file → Upload files；把解壓縮後 **資料夾內的所有檔案** 放到同一個 repository 根目錄（不要上傳 ZIP 本身，也不要多包一層）。
4. 按 Commit changes。確認 index.html、style.css、stories.js、app.js、whisper-worker.js、art.png 都在根目錄。
5. Settings → Pages → Build and deployment → Source 選 Deploy from a branch，Branch 選 main，資料夾選 /(root)，Save。
6. 等待 Pages 顯示部署網址：一般為 https://你的帳號.github.io/storytelling-studio/ 。看到綠色部署成功後，開啟網址。
7. 若更新故事，只需修改 stories.js；若更新其他功能，更新相應檔案並 commit。

若要本機測試，不要直接雙擊 index.html 來使用 Worker。從本資料夾開終端機：
`python -m http.server 8000`
然後在瀏覽器開 http://localhost:8000/ 。正式網站一定要 HTTPS 才能穩定使用麥克風。

## 教師快速測試
- Beginner：10 個傳統童話，逐頁錄音、示範朗讀、隱藏原稿、重錄。
- Experienced Storyteller：Fantasy / Mystery / Adventure / Romance，每類 5 篇，整篇錄音。
- Story Master：貼文字或讀取本機 TXT / Markdown，生成 GPT 指令；Word / PDF / 照片由學生自行在 ChatGPT 上傳。
- 每次錄音上限 3 分鐘；逐頁仍可重複練習。重錄會替換同頁前一版。錄音不必載入模型。
- 本機模型：Transformers.js 3.7.2 + Xenova/whisper-tiny.en，q8 / WASM；首次載入需從 CDN 和 Hugging Face 下載模型，需網路、時間與儲存空間。之後可利用瀏覽器快取，仍不保證完全離線。建議教師先在實際授課設備測試，特別是 Safari、iPad/手機與全班同時下載。
- 錄音與辨識稿存放 IndexedDB，亦可下載錄音和文字報告。沒有自動上傳；清除瀏覽器資料可能刪除紀錄。學生應自行備份，並於共用裝置清除本機練習。
- 評量方式是參考 GEPT 口說概念的課堂改編，不是官方成績；若沒有原始音訊，不能由文字判定發音、流暢度、語調等；沒有足夠證據的項目不評分也不補零。
- 網站本身不使用生成 API；外部 GPT 回饋由學生帳號的額度、工具功能與權限決定。
- 插畫為原創 AI 水彩風：10 個童話各一張封面圖（練習頁共用），4 個主題各一張主題圖，另有 2 張入口圖。封面圖可在未來替換為逐頁插圖。
- 語音合成採瀏覽器內建 TTS；不同裝置音色、可用性可能不同。模型及語音辨識不能直接當成發音評分器。
- 引用參考：GEPT 中級介紹 https://www.gept.org.tw/exam_intro/t02_introduction.asp 、官方 FAQ https://www.gept.org.tw/faq/FAQ_Show.asp?SearchID=131

## 檔案
- index.html：入口
- style.css：版面及響應式樣式
- stories.js：故事題庫
- app.js：練習流程、本機儲存、匯出及 GPT 指令
- whisper-worker.js：本機語音辨識
- art.png：內建水彩插畫圖集
