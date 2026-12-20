# AI Smart Scanner (Google Gemini API)

Mobile-first AI inventory scanner with three scan modes:
- **အရေအတွက်:** count visible individual objects.
- **အမျိုးအစား:** group visible objects by type/category.
- **အရောင်:** group visible objects by their main color.

Features include phone camera capture, image upload, Gemini vision analysis, scan history, category filtering, keyword search, history detail view, delete history, and CSV export.

## Run locally
1. Install Node.js 18.17 or newer.
2. Extract this ZIP and open the `ai-smart-scanner-v2` folder in a terminal.
3. Run `npm install`.
4. Copy `.env.example` to `.env` and add your Google Gemini API key as `GEMINI_API_KEY`.
5. Run `npm start` and open `http://localhost:3000`.

Get a Gemini API key at https://aistudio.google.com/apikey. The default model is `gemini-3.5-flash-lite`; change `GEMINI_MODEL` in `.env` if your AI Studio project supports a different model. Free-tier availability and quotas vary by model, account, and region; free use is not unlimited.

Camera access on a deployed website requires HTTPS.

## Online deployment
Deploy to a Node.js host and set `GEMINI_API_KEY`, `GEMINI_MODEL`, and `PORT` as environment variables. History is stored in `data/history.json`; attach a persistent disk/volume for the `data` folder. On ephemeral hosts, history can be lost during redeploy/restart. For production multi-user use, migrate to a managed database.

AI counts are estimates and may be wrong when objects overlap or are hidden. Images are sent to Google Gemini for analysis. Keep `.env` private and never put the API key in frontend code or commit it to GitHub. Free-tier use is subject to Google's model availability, rate limits, and terms.

## Version 5 UI updates
- The image preview hides the empty-state message after a photo is selected and sizes its height to the displayed image (within screen limits), preserving the image aspect ratio.
- Scan History is collapsed by default. Press the History toggle to open it; it loads records only when opened.


## Version 6 — Fortune page
- Added a separate Fortune page linked beside Scan History.
- Palm image reading is presented as traditional entertainment, not factual prediction.
- Face image responses are limited to visible, non-sensitive appearance and expression; no ethnicity, personality, or future inference.
- Fortune questions and answers are saved in data/fortune-history.json with view/delete controls.


## Version 7 — playful face fortune
- Face-photo readings now include a clearly fictional, for-entertainment-only outlook (work/study, relationships, and money/opportunities) after describing only visible non-sensitive details.
- The model is instructed not to infer ethnicity, personality, health, or real future events from a face.
- Palm readings remain traditional palmistry entertainment.
