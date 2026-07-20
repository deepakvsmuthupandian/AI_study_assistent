# AI Study Assistant (RAG) — No API Keys

A fully client-side study tool: upload a PDF, ask questions about it, generate
a summary, extract key points, and build a quiz — all running locally in your
browser. No API keys, no accounts, no backend server, no data leaves your
machine (except a one-time load of the pdf.js library from a CDN).

## Project structure

```
ai-study-assistant/
├── index.html        landing/menu page
├── study.html         the actual app (upload, ask, summary, quiz)
├── css/style.css      styling
├── js/
│   ├── pdfReader.js    PDF text extraction (pdf.js)
│   ├── nlpEngine.js     TF-IDF search, summarization, quiz generation
│   └── app.js            UI wiring
├── run.sh              start a local server (Mac/Linux)
└── run.bat              start a local server (Windows)
```

## How to run

### Option 1 — Double-click (quickest)
Just open `index.html` directly in your browser. This project only uses
`<script src="...">` tags, so it works fine straight from disk.

### Option 2 — Terminal / local server (recommended for demos & submissions)
Running from a local server is closer to how real web apps are deployed, and
avoids browser quirks with `file://` links.

**Mac/Linux:**
```bash
cd ai-study-assistant
./run.sh
```

**Windows:**
```bat
cd ai-study-assistant
run.bat
```

**Or manually, if you have Python installed:**
```bash
cd ai-study-assistant
python3 -m http.server 8000
```
Then open `http://localhost:8000` in your browser.

**Or with Node.js installed:**
```bash
cd ai-study-assistant
npx serve
```

Press `Ctrl + C` in the terminal to stop the server when you're done.

## Notes
- Requires internet access once, to load `pdf.js` from a CDN in `study.html`.
  Everything after that (text extraction, search, summarization, quiz) runs
  fully offline.
- Works best on PDFs with real selectable text. Scanned image-only PDFs
  without OCR won't extract text.
