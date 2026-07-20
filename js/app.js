/* ============================================================
   app.js — wires the UI on study.html to PdfReader + StudyEngine
   ============================================================ */

(() => {
  const state = {
    files: [],          // [{name, status}]
    fullText: '',
    doc: null,          // built by StudyEngine.buildDocument
    lastSummary: [],
    lastKeyPoints: []
  };

  // ---------- element refs ----------
  const dropzone = document.getElementById('dropzone');
  const fileInput = document.getElementById('fileInput');
  const fileList = document.getElementById('fileList');
  const progressWrap = document.getElementById('progressWrap');
  const progressBar = document.getElementById('progressBar');

  const questionInput = document.getElementById('questionInput');
  const askBtn = document.getElementById('askBtn');
  const suggestRow = document.getElementById('suggestRow');
  const answerArea = document.getElementById('answerArea');

  const summaryBtn = document.getElementById('summaryBtn');
  const keypointsBtn = document.getElementById('keypointsBtn');
  const quizBtn = document.getElementById('quizBtn');
  const exportBtn = document.getElementById('exportBtn');

  const tabs = document.querySelectorAll('.tab');
  const tabPanels = {
    summary: document.getElementById('tab-summary'),
    keypoints: document.getElementById('tab-keypoints'),
    quiz: document.getElementById('tab-quiz')
  };

  const statusDot = document.getElementById('statusDot');
  const statusText = document.getElementById('statusText');

  // ---------- helpers ----------
  function setStatus(text, mode) {
    statusText.textContent = text;
    statusDot.className = 'dot' + (mode ? ' ' + mode : '');
  }

  function enableTools(enabled) {
    [questionInput, askBtn, summaryBtn, keypointsBtn, quizBtn, exportBtn]
      .forEach(el => el.disabled = !enabled);
  }

  function renderFileList() {
    fileList.innerHTML = state.files.map((f, idx) => `
      <div class="file-chip">
        <span class="fc-name">📄 ${escapeHtml(f.name)} <span class="fc-status">${f.status}</span></span>
        <button class="fc-remove" data-idx="${idx}">remove</button>
      </div>
    `).join('');

    fileList.querySelectorAll('.fc-remove').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.idx);
        state.files.splice(idx, 1);
        rebuildFromFiles();
      });
    });
  }

  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  let bannerTimer = null;
  function showBanner(message) {
    let el = document.getElementById('errorBanner');
    if (!el) {
      el = document.createElement('div');
      el.id = 'errorBanner';
      el.style.cssText = 'margin-top:14px;padding:14px 16px;border-radius:8px;background:rgba(193,91,74,0.15);border:1px solid #C15B4A;color:#F7F3E8;font-size:0.88rem;line-height:1.5;';
      dropzone.insertAdjacentElement('afterend', el);
    }
    el.textContent = message;
    el.style.display = 'block';
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => { el.style.display = 'none'; }, 12000);
  }

  // ---------- file handling ----------
  async function handleFiles(fileObjs) {
    const pdfs = Array.from(fileObjs).filter(f => f.type === 'application/pdf');
    if (!pdfs.length) return;

    progressWrap.style.display = 'block';
    setStatus('Extracting text…', 'busy');

    for (const file of pdfs) {
      const entry = { name: file.name, status: 'reading…', text: '' };
      state.files.push(entry);
      renderFileList();

      try {
        const text = await PdfReader.extractText(file, (page, total) => {
          progressBar.style.width = `${Math.round((page / total) * 100)}%`;
        });
        if (!text || !text.trim()) {
          entry.status = 'no extractable text';
          showBanner(
            `"${file.name}" loaded, but no selectable text was found. It may be a scanned/image-only PDF, which this tool can't read without OCR.`
          );
        } else {
          entry.text = text;
          entry.status = `${text.split(/\s+/).length} words`;
        }
      } catch (err) {
        entry.status = 'failed to read';
        console.error(err);
        showBanner(err.message || `Could not read "${file.name}".`);
      }
      renderFileList();
    }

    progressWrap.style.display = 'none';
    progressBar.style.width = '0%';
    rebuildFromFiles();
  }

  function rebuildFromFiles() {
    renderFileList();
    state.fullText = state.files.map(f => f.text || '').join('\n\n');

    if (!state.fullText.trim()) {
      state.doc = null;
      enableTools(false);
      setStatus('No document loaded');
      resetOutputs();
      return;
    }

    state.doc = StudyEngine.buildDocument(state.fullText);
    enableTools(true);
    setStatus(`Ready — ${state.doc.sentences.length} sentences indexed`, 'ready');
    resetOutputs();
    renderSuggestions();
  }

  function resetOutputs() {
    answerArea.innerHTML = '';
    tabPanels.summary.innerHTML = '<div class="empty-state">Click "Generate Summary" to build one from your document.</div>';
    tabPanels.keypoints.innerHTML = '<div class="empty-state">Click "Extract Key Points" to see the top ideas.</div>';
    tabPanels.quiz.innerHTML = '<div class="empty-state">Click "Generate Quiz" to test yourself.</div>';
    exportBtn.disabled = true;
  }

  function renderSuggestions() {
    const kws = StudyEngine.extractKeyPoints(state.doc, 3);
    suggestRow.innerHTML = kws.map(s => {
      const short = s.length > 40 ? s.slice(0, 40) + '…' : s;
      return `<button class="chip-suggest" data-q="${escapeHtml(s.replace(/"/g, ''))}">${escapeHtml(short)}</button>`;
    }).join('');
    suggestRow.querySelectorAll('.chip-suggest').forEach(btn => {
      btn.addEventListener('click', () => {
        questionInput.value = 'What does this mean: ' + btn.dataset.q.slice(0, 60);
        askQuestion();
      });
    });
  }

  // ---------- dropzone events ----------
  dropzone.addEventListener('click', e => {
    if (e.target !== fileInput) fileInput.click();
  });
  fileInput.addEventListener('change', e => handleFiles(e.target.files));

  ['dragover', 'dragenter'].forEach(evt =>
    dropzone.addEventListener(evt, e => { e.preventDefault(); dropzone.classList.add('drag'); })
  );
  ['dragleave', 'drop'].forEach(evt =>
    dropzone.addEventListener(evt, e => { e.preventDefault(); dropzone.classList.remove('drag'); })
  );
  dropzone.addEventListener('drop', e => {
    e.preventDefault();
    handleFiles(e.dataTransfer.files);
  });

  // ---------- Ask ----------
  function askQuestion() {
    const q = questionInput.value.trim();
    if (!q || !state.doc) return;

    const result = StudyEngine.answerQuestion(state.doc, q);

    if (!result.found) {
      answerArea.innerHTML = `
        <div class="answer-box">
          <p class="qa-q">Q: ${escapeHtml(q)}</p>
          <p class="qa-a">${escapeHtml(result.message)}</p>
        </div>`;
      return;
    }

    answerArea.innerHTML = `
      <div class="answer-box">
        <p class="qa-q">Q: ${escapeHtml(q)}</p>
        <p class="qa-a">${escapeHtml(result.answer)}</p>
        <p class="qa-src">match confidence ${result.confidence} · sentence(s) ${result.sentenceIndexes.map(i => i + 1).join(', ')}</p>
      </div>`;
  }

  askBtn.addEventListener('click', askQuestion);
  questionInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') askQuestion();
  });

  // ---------- Tabs ----------
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      Object.entries(tabPanels).forEach(([key, panel]) => {
        panel.hidden = key !== tab.dataset.tab;
      });
    });
  });
  function activateTab(name) {
    tabs.forEach(t => t.classList.toggle('active', t.dataset.tab === name));
    Object.entries(tabPanels).forEach(([key, panel]) => { panel.hidden = key !== name; });
  }

  // ---------- Summary ----------
  summaryBtn.addEventListener('click', () => {
    if (!state.doc) return;
    setStatus('Summarizing…', 'busy');
    setTimeout(() => {
      const summary = StudyEngine.summarize(state.doc);
      state.lastSummary = summary;
      tabPanels.summary.innerHTML = summary.length
        ? `<p style="line-height:1.7; margin:0;">${summary.map(escapeHtml).join(' ')}</p>`
        : `<div class="empty-state">Not enough text to summarize.</div>`;
      activateTab('summary');
      exportBtn.disabled = false;
      setStatus(`Ready — ${state.doc.sentences.length} sentences indexed`, 'ready');
    }, 50);
  });

  // ---------- Key points ----------
  keypointsBtn.addEventListener('click', () => {
    if (!state.doc) return;
    const points = StudyEngine.extractKeyPoints(state.doc, 8);
    state.lastKeyPoints = points;
    tabPanels.keypoints.innerHTML = points.length
      ? `<ul class="kp-list">${points.map(p => `<li>${escapeHtml(p)}</li>`).join('')}</ul>`
      : `<div class="empty-state">Not enough text to extract key points.</div>`;
    activateTab('keypoints');
    exportBtn.disabled = false;
  });

  // ---------- Quiz ----------
  quizBtn.addEventListener('click', () => {
    if (!state.doc) return;
    const quiz = StudyEngine.generateQuiz(state.doc, 6);
    if (!quiz.length) {
      tabPanels.quiz.innerHTML = `<div class="empty-state">Couldn't build a quiz — try a document with more sentences.</div>`;
      activateTab('quiz');
      return;
    }
    tabPanels.quiz.innerHTML = quiz.map((item, qi) => `
      <div class="quiz-card">
        <div class="q-num">Question ${qi + 1}</div>
        <div class="q-text">${escapeHtml(item.question)}</div>
        <div class="quiz-options">
          ${item.options.map(opt => `<div class="quiz-opt" data-answer="${escapeHtml(item.answer)}" data-opt="${escapeHtml(opt)}">${escapeHtml(opt)}</div>`).join('')}
        </div>
      </div>
    `).join('');

    tabPanels.quiz.querySelectorAll('.quiz-opt').forEach(el => {
      el.addEventListener('click', () => {
        const card = el.closest('.quiz-card');
        if (card.querySelector('.quiz-reveal')) return; // already answered
        const correct = el.dataset.answer;
        card.querySelectorAll('.quiz-opt').forEach(o => {
          if (o.dataset.opt === correct) o.classList.add('correct');
          else if (o === el) o.classList.add('wrong');
        });
        const note = document.createElement('div');
        note.className = 'quiz-reveal';
        note.textContent = el.dataset.opt === correct
          ? 'Correct.'
          : `Not quite — the answer was "${correct}".`;
        card.appendChild(note);
      });
    });

    activateTab('quiz');
  });

  // ---------- Export ----------
  exportBtn.addEventListener('click', () => {
    const lines = [];
    lines.push('AI STUDY ASSISTANT — SUMMARY EXPORT');
    lines.push('='.repeat(40));
    lines.push('');
    if (state.lastSummary.length) {
      lines.push('SUMMARY');
      lines.push('-'.repeat(20));
      lines.push(state.lastSummary.join(' '));
      lines.push('');
    }
    if (state.lastKeyPoints.length) {
      lines.push('KEY POINTS');
      lines.push('-'.repeat(20));
      state.lastKeyPoints.forEach(p => lines.push('• ' + p));
      lines.push('');
    }
    if (!state.lastSummary.length && !state.lastKeyPoints.length) {
      lines.push('No summary or key points generated yet.');
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'study-summary.txt';
    a.click();
    URL.revokeObjectURL(url);
  });

  // ---------- init ----------
  enableTools(false);
  resetOutputs();
})();
