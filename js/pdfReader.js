/* ============================================================
   pdfReader.js
   Thin wrapper around pdf.js (loaded via CDN in study.html) that
   extracts plain text from an uploaded PDF File object.
   ============================================================ */

const PdfReader = (() => {

  const WORKER_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  let workerReady = null;

  // Loading the worker as a cross-origin script sometimes fails silently
  // (blocked entirely when the page is opened via file://, or blocked by
  // strict browser/security-extension settings on http/https too).
  // Fetching the script and re-hosting it as a same-origin blob URL avoids
  // that class of failure. Falls back to the direct CDN URL if the fetch
  // itself is blocked (e.g. no internet).
  async function init() {
    if (!window['pdfjsLib']) {
      throw new Error('PDF engine (pdf.js) failed to load from the CDN. Check your internet connection, then reload the page.');
    }
    if (workerReady) return workerReady;

    workerReady = (async () => {
      try {
        const res = await fetch(WORKER_URL);
        if (!res.ok) throw new Error('bad response');
        const scriptText = await res.text();
        const blob = new Blob([scriptText], { type: 'application/javascript' });
        pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(blob);
      } catch (e) {
        // Fallback: point straight at the CDN. Works fine when the page is
        // served over http/https; may still fail on file:// in which case
        // extractText() below will surface a clear error.
        pdfjsLib.GlobalWorkerOptions.workerSrc = WORKER_URL;
      }
    })();

    return workerReady;
  }

  async function extractText(file, onProgress) {
    await init();

    const buffer = await file.arrayBuffer();
    let pdf;
    try {
      pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
    } catch (err) {
      console.error('PDF load error:', err);
      throw new Error(
        'Could not read this PDF. If you opened this app by double-clicking index.html, try running it via a local server instead (see README.md) — some browsers block PDF processing on file:// pages. Also make sure the file is a real, unencrypted PDF.'
      );
    }
    const numPages = pdf.numPages;
    let fullText = '';

    for (let pageNum = 1; pageNum <= numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      const pageText = content.items.map(item => item.str).join(' ');
      fullText += pageText + '\n\n';

      if (onProgress) onProgress(pageNum, numPages);
    }

    return fullText.trim();
  }

  return { extractText };
})();
