const API = '';

let notes = [];
let curIdx = -1;
let imgFile = null;
let selText = '';

// ── Utils ──
function $(id) { return document.getElementById(id); }

function showToast(msg, duration = 2200) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), duration);
}

function updateCount() {
  $('countPill').textContent = notes.length + ' 篇笔记';
}

async function apiFetch(path, opts = {}) {
  const res = await fetch(API + path, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || '请求失败');
  return data;
}

// ── Tab navigation ──
function goTab(tab) {
  ['cam', 'notes'].forEach(s => {
    const screenId = s === 'cam' ? 'camScreen' : 'notesScreen';
    $(screenId).classList.toggle('on', s === tab);
  });
  document.querySelectorAll('.nav-item').forEach(el => {
    el.classList.toggle('on', el.dataset.tab === tab);
  });
  if (tab === 'notes') renderNotes();
}

// ── Camera ──
function initCamera() {
  const fileIn = $('fileIn');
  const shutterBtn = $('shutterBtn');
  const resetBtn = $('resetBtn');
  const aiBtn = $('aiBtn');

  $('camZone').addEventListener('click', e => {
    if (e.target !== fileIn) fileIn.click();
  });
  shutterBtn.addEventListener('click', () => fileIn.click());
  resetBtn.addEventListener('click', resetCam);
  fileIn.addEventListener('change', loadImg);
  aiBtn.addEventListener('click', doAnalyze);
}

let zoomScale = 1;
let panX = 0, panY = 0;
let isDragging = false, dragStartX = 0, dragStartY = 0, panStartX = 0, panStartY = 0;

function applyTransform() {
  const p = $('previewImg');
  p.style.transform = `scale(${zoomScale}) translate(${panX}px, ${panY}px)`;
  $('zoomLabel').textContent = Math.round(zoomScale * 100) + '%';
}

function initZoom() {
  const preview = $('previewImg');
  $('zoomIn').addEventListener('click', e => { e.stopPropagation(); zoomScale = Math.min(zoomScale + 0.25, 4); applyTransform(); });
  $('zoomOut').addEventListener('click', e => { e.stopPropagation(); zoomScale = Math.max(zoomScale - 0.25, 0.5); if (zoomScale <= 1) { panX = 0; panY = 0; } applyTransform(); });
  $('zoomReset').addEventListener('click', e => { e.stopPropagation(); zoomScale = 1; panX = 0; panY = 0; applyTransform(); });
  preview.addEventListener('mousedown', e => { if (zoomScale <= 1) return; isDragging = true; dragStartX = e.clientX; dragStartY = e.clientY; panStartX = panX; panStartY = panY; e.preventDefault(); });
  document.addEventListener('mousemove', e => { if (!isDragging) return; panX = panStartX + (e.clientX - dragStartX) / zoomScale; panY = panStartY + (e.clientY - dragStartY) / zoomScale; applyTransform(); });
  document.addEventListener('mouseup', () => { isDragging = false; });
  let lastDist = 0;
  preview.addEventListener('touchstart', e => { if (e.touches.length === 2) lastDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); }, { passive: true });
  preview.addEventListener('touchmove', e => { if (e.touches.length === 2) { const dist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); if (lastDist > 0) { zoomScale = Math.min(Math.max(zoomScale * (dist / lastDist), 0.5), 4); applyTransform(); } lastDist = dist; e.preventDefault(); } }, { passive: false });
  $('camZone').addEventListener('wheel', e => { if ($('previewImg').style.display === 'none') return; e.preventDefault(); zoomScale = Math.min(Math.max(zoomScale - e.deltaY * 0.001, 0.5), 4); if (zoomScale <= 1) { panX = 0; panY = 0; } applyTransform(); }, { passive: false });
}

function loadImg(e) {
  const f = e.target.files[0];
  if (!f) return;
  imgFile = f;
  const url = URL.createObjectURL(f);
  const p = $('previewImg');
  p.src = url;
  p.style.display = 'block';
  zoomScale = 1; panX = 0; panY = 0; applyTransform();
  $('zoomBar').classList.add('on');
  $('camEmpty').style.display = 'none';
  const btn = $('aiBtn');
  btn.style.display = 'block';
  btn.textContent = '✦ AI 识别并生成笔记';
  btn.onclick = doAnalyze;
}

function resetCam() {
  imgFile = null;
  const p = $('previewImg');
  p.style.display = 'none';
  p.style.transform = '';
  zoomScale = 1; panX = 0; panY = 0;
  $('zoomBar').classList.remove('on');
  $('camEmpty').style.display = 'block';
  $('aiBtn').style.display = 'none';
  $('fileIn').value = '';
}

async function doAnalyze() {
  if (!imgFile) return;
  const btn = $('aiBtn');
  btn.classList.add('busy');
  btn.innerHTML = '<span class="dot-row"><span class="d"></span><span class="d"></span><span class="d"></span></span> AI 识别中...';
  $('scanLine').style.display = 'block';

  try {
    const fd = new FormData();
    fd.append('image', imgFile);
    const data = await apiFetch('/api/analyze', { method: 'POST', body: fd });

    notes.unshift({
      title: data.title,
      content: data.content,
      tag: data.tag,
      imageUrl: URL.createObjectURL(imgFile),
      time: new Date(),
      translation: null
    });
    updateCount();

    btn.classList.remove('busy');
    btn.innerHTML = '✓ 笔记已生成 — 点击查看';
    btn.onclick = () => {
      goTab('notes');
      btn.innerHTML = '✦ AI 识别并生成笔记';
      btn.onclick = doAnalyze;
    };
  } catch (err) {
    btn.classList.remove('busy');
    btn.innerHTML = '✦ AI 识别并生成笔记';
    showToast('识别失败：' + err.message);
  }
  $('scanLine').style.display = 'none';
}

// ── Notes list ──
function renderNotes() {
  const list = $('notesList');
  const empty = $('emptyState');
  if (!notes.length) {
    list.style.display = 'none';
    empty.style.display = 'flex';
    return;
  }
  empty.style.display = 'none';
  list.style.display = 'block';
  list.innerHTML = notes.map((n, i) => {
    const t = n.time.toLocaleString('zh', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    const ex = n.content.replace(/标题[：:].+\n?/, '').replace(/标签[：:].+/g, '').trim().slice(0, 55);
    const thumb = n.imageUrl
      ? `<div class="nc-thumb"><img src="${n.imageUrl}" alt="" /></div>`
      : `<div class="nc-thumb">📝</div>`;
    return `<div class="note-card" onclick="openDetail(${i})">
      <div class="nc-row">${thumb}
        <div class="nc-body">
          <div class="nc-title">${n.title}</div>
          <div class="nc-exc">${ex}</div>
        </div>
      </div>
      <div class="nc-foot">
        <span class="nc-time">${t}</span>
        <span class="nc-tag">${n.tag}</span>
      </div>
    </div>`;
  }).join('');
}

// ── Detail ──
function openDetail(i) {
  curIdx = i;
  const n = notes[i];
  $('dTitle').textContent = n.title;
  $('dContent').textContent = n.content;

  const img = $('dImg');
  if (n.imageUrl) { img.src = n.imageUrl; img.style.display = 'block'; }
  else { img.style.display = 'none'; }

  const tb = $('transBox');
  if (n.translation) { tb.textContent = n.translation; tb.classList.add('on'); }
  else { tb.textContent = ''; tb.classList.remove('on'); }

  $('transBtn').classList.toggle('active', !!n.translation);
  $('aiReply').textContent = '';
  $('aiReply').classList.remove('on');
  $('askInput').value = '';
  $('askHint').textContent = '选中文字可向 AI 提问';

  $('detailLayer').classList.add('open');
}

function closeDetail() {
  $('detailLayer').classList.remove('open');
  hideCtx();
}

// ── Translate ──
async function doTranslate() {
  const n = notes[curIdx];
  if (!n) return;

  if (n.translation) {
    const tb = $('transBox');
    const on = tb.classList.toggle('on');
    $('transBtn').classList.toggle('active', on);
    return;
  }

  const btn = $('transBtn');
  btn.style.opacity = '.45';
  btn.style.pointerEvents = 'none';

  try {
    const data = await apiFetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: n.content })
    });
    notes[curIdx].translation = data.translation;
    const tb = $('transBox');
    tb.textContent = data.translation;
    tb.classList.add('on');
    btn.classList.add('active');
    showToast('翻译完成');
  } catch (err) {
    showToast('翻译失败：' + err.message);
  }
  btn.style.opacity = '';
  btn.style.pointerEvents = '';
}

// ── Ask AI ──
async function sendAsk(overrideQ) {
  const input = $('askInput');
  const q = overrideQ || input.value.trim();
  if (!q) return;
  const n = notes[curIdx];
  if (!n) return;

  const reply = $('aiReply');
  reply.textContent = '思考中...';
  reply.classList.add('on');
  input.value = '';

  try {
    const data = await apiFetch('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: n.content, question: q })
    });
    reply.textContent = data.answer;
    $('askHint').textContent = 'AI 已回答 ↑';
  } catch (err) {
    reply.textContent = '请求失败：' + err.message;
  }
}

// ── Text selection context menu ──
function onSelect() {
  setTimeout(() => {
    const sel = window.getSelection();
    if (!sel || sel.toString().trim().length < 2) { hideCtx(); return; }
    selText = sel.toString().trim();

    const menu = $('ctxMenu');
    const layer = $('detailLayer');
    const layerRect = layer.getBoundingClientRect();
    const r = sel.getRangeAt(0).getBoundingClientRect();

    let tx = r.left - layerRect.left;
    let ty = r.bottom - layerRect.top + 6;
    tx = Math.min(Math.max(tx, 4), layerRect.width - 144);
    if (ty + 110 > layerRect.height) ty = r.top - layerRect.top - 115;

    menu.style.left = tx + 'px';
    menu.style.top = ty + 'px';
    menu.classList.add('on');
  }, 30);
}

function hideCtx() {
  $('ctxMenu').classList.remove('on');
}

// ── Export ──
function openExport() {
  $('exportLayer').classList.add('open');
}
function closeExport() {
  $('exportLayer').classList.remove('open');
}

function doExport(fmt) {
  const n = notes[curIdx];
  if (!n) return;
  const time = n.time.toLocaleString('zh');
  let content = '', filename = '', mime = '';

  if (fmt === 'txt') {
    content = [
      n.title,
      '─'.repeat(32),
      `时间：${time}`,
      `标签：${n.tag}`,
      '',
      n.content,
      n.translation ? '\n── English Translation ──\n' + n.translation : ''
    ].join('\n');
    filename = n.title + '.txt';
    mime = 'text/plain;charset=utf-8';

  } else if (fmt === 'md') {
    const body = n.content
      .replace(/^标题[：:].*\n?/m, '')
      .replace(/^(摘要|要点|标签)[：:]/gm, '\n## $1\n');
    content = `# ${n.title}\n\n> 📅 ${time}　🏷 #${n.tag}\n\n${body.trim()}${n.translation ? '\n\n## English Translation\n\n' + n.translation : ''}`;
    filename = n.title + '.md';
    mime = 'text/markdown;charset=utf-8';

  } else if (fmt === 'json') {
    const obj = { title: n.title, tag: n.tag, time, content: n.content, translation: n.translation || null };
    content = JSON.stringify(obj, null, 2);
    filename = n.title + '.json';
    mime = 'application/json;charset=utf-8';

  } else if (fmt === 'copy') {
    const txt = `${n.title}\n\n${n.content}${n.translation ? '\n\n' + n.translation : ''}`;
    navigator.clipboard.writeText(txt)
      .then(() => { showToast('已复制到剪贴板'); closeExport(); })
      .catch(() => showToast('复制失败，请手动复制'));
    return;
  }

  const blob = new Blob([content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  showToast('已导出：' + filename);
  closeExport();
}

// ── Init event listeners ──
function init() {
  initCamera();
  initZoom();

  $('detailBack').addEventListener('click', closeDetail);
  $('transBtn').addEventListener('click', doTranslate);
  $('exportBtn').addEventListener('click', openExport);
  $('exportBack').addEventListener('click', closeExport);

  $('askInput').addEventListener('keydown', e => { if (e.key === 'Enter') sendAsk(); });
  $('askSend').addEventListener('click', () => sendAsk());

  $('dContent').addEventListener('mouseup', onSelect);
  $('dContent').addEventListener('touchend', onSelect);

  $('ctxAsk').addEventListener('click', () => {
    hideCtx();
    if (selText) {
      $('askInput').value = '关于"' + selText.slice(0, 20) + (selText.length > 20 ? '...' : '') + '"';
      sendAsk('关于以下内容：' + selText + '\n请回答：这是什么意思？有什么值得关注的？');
    }
  });
  $('ctxExplain').addEventListener('click', () => {
    hideCtx();
    if (selText) sendAsk('请解释这段话的含义：' + selText);
  });
  $('ctxTransSel').addEventListener('click', () => {
    hideCtx();
    if (selText) sendAsk('请将以下文字翻译成英文：' + selText);
  });

  document.querySelectorAll('.export-opt').forEach(el => {
    el.addEventListener('click', () => doExport(el.dataset.fmt));
  });

  document.addEventListener('click', e => {
    if (!e.target.closest('#ctxMenu') && !e.target.closest('#dContent')) hideCtx();
  });
}

document.addEventListener('DOMContentLoaded', init);
