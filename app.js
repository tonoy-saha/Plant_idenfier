/* ────────────────────────────────────────
   Leafwise — Plant Identifier  |  app.js
   ──────────────────────────────────────── */

/* ── DOM refs ── */
const uploadZone      = document.getElementById('uploadZone');
const fileInput       = document.getElementById('fileInput');
const previewWrap     = document.getElementById('previewWrap');
const previewImg      = document.getElementById('previewImg');
const scanLine        = document.getElementById('scanLine');
const previewOverlay  = document.getElementById('previewOverlay');
const controls        = document.getElementById('controls');
const identifyBtn     = document.getElementById('identifyBtn');
const errorBox        = document.getElementById('errorBox');
const resultsDiv      = document.getElementById('results');

/* camera */
const tabUpload       = document.getElementById('tabUpload');
const tabCamera       = document.getElementById('tabCamera');
const cameraPanel     = document.getElementById('cameraPanel');
const cameraVideo     = document.getElementById('cameraVideo');
const cameraCanvas    = document.getElementById('cameraCanvas');
const captureBtn      = document.getElementById('captureBtn');
const switchCamBtn    = document.getElementById('switchCamBtn');

/* ── State ── */
let currentBase64   = null;
let cameraStream    = null;
let facingMode      = 'environment';   // back camera default
let activeTab       = 'upload';

/* ══════════════════════════════════════
   TAB SWITCHING
══════════════════════════════════════ */
tabUpload.addEventListener('click', () => switchTab('upload'));
tabCamera.addEventListener('click', () => switchTab('camera'));

function switchTab(tab) {
  activeTab = tab;
  tabUpload.classList.toggle('active', tab === 'upload');
  tabCamera.classList.toggle('active', tab === 'camera');

  if (tab === 'upload') {
    stopCamera();
    cameraPanel.classList.remove('visible');
    uploadZone.style.display = 'block';
  } else {
    uploadZone.style.display = 'none';
    cameraPanel.classList.add('visible');
    startCamera();
  }

  /* clear any existing preview / results */
  previewWrap.classList.remove('visible');
  controls.style.display = 'none';
  resultsDiv.classList.remove('visible');
  resultsDiv.innerHTML = '';
  hideError();
  currentBase64 = null;
}

/* ══════════════════════════════════════
   CAMERA
══════════════════════════════════════ */
async function startCamera() {
  stopCamera();
  hideError();
  captureBtn.disabled = true;

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false
    });
    cameraStream  = stream;
    cameraVideo.srcObject = stream;
    await cameraVideo.play();
    captureBtn.disabled = false;
  } catch (err) {
    showError('Camera access denied or unavailable. Please allow camera permission and try again.');
    captureBtn.disabled = true;
  }
}

function stopCamera() {
  if (cameraStream) {
    cameraStream.getTracks().forEach(t => t.stop());
    cameraStream = null;
  }
  cameraVideo.srcObject = null;
}

/* Switch between front / back camera */
switchCamBtn.addEventListener('click', () => {
  facingMode = facingMode === 'environment' ? 'user' : 'environment';
  switchCamBtn.textContent = facingMode === 'environment' ? '🔄 Front cam' : '🔄 Back cam';
  startCamera();
});

/* Capture a frame from the video stream */
captureBtn.addEventListener('click', () => {
  if (!cameraStream) return;

  const video  = cameraVideo;
  const canvas = cameraCanvas;
  canvas.width  = video.videoWidth  || 640;
  canvas.height = video.videoHeight || 480;

  const ctx = canvas.getContext('2d');
  /* mirror if front camera */
  if (facingMode === 'user') {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

  const dataUrl   = canvas.toDataURL('image/jpeg', 0.92);
  currentBase64   = dataUrl.split(',')[1];

  previewImg.src  = dataUrl;
  stopCamera();
  cameraPanel.classList.remove('visible');
  previewWrap.classList.add('visible');
  controls.style.display = 'flex';
  hideError();
  resultsDiv.classList.remove('visible');
  resultsDiv.innerHTML = '';
});

/* ══════════════════════════════════════
   FILE UPLOAD
══════════════════════════════════════ */
uploadZone.addEventListener('dragover', e => {
  e.preventDefault();
  uploadZone.classList.add('drag-over');
});
uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('drag-over'));
uploadZone.addEventListener('drop', e => {
  e.preventDefault();
  uploadZone.classList.remove('drag-over');
  const file = e.dataTransfer.files[0];
  if (file && file.type.startsWith('image/')) loadFile(file);
});

fileInput.addEventListener('change', () => {
  if (fileInput.files[0]) loadFile(fileInput.files[0]);
});

function loadFile(file) {
  const reader = new FileReader();
  reader.onload = ev => {
    currentBase64 = ev.target.result.split(',')[1];
    previewImg.src = ev.target.result;
    uploadZone.style.display = 'none';
    previewWrap.classList.add('visible');
    controls.style.display = 'flex';
    hideError();
    resultsDiv.classList.remove('visible');
    resultsDiv.innerHTML = '';
  };
  reader.readAsDataURL(file);
}

/* ══════════════════════════════════════
   RESET
══════════════════════════════════════ */
function resetAll() {
  stopCamera();
  activeTab = 'upload';
  tabUpload.classList.add('active');
  tabCamera.classList.remove('active');

  uploadZone.style.display = 'block';
  cameraPanel.classList.remove('visible');
  previewWrap.classList.remove('visible');
  controls.style.display = 'none';
  resultsDiv.classList.remove('visible');
  resultsDiv.innerHTML = '';
  hideError();
  scanLine.classList.remove('active');
  previewOverlay.classList.remove('active');
  fileInput.value = '';
  currentBase64 = null;
  identifyBtn.disabled = false;
  identifyBtn.textContent = '🔍 Identify Plant';
  facingMode = 'environment';
  switchCamBtn.textContent = '🔄 Front cam';
}

/* ══════════════════════════════════════
   IDENTIFY  (Claude API)
══════════════════════════════════════ */
async function identifyPlant() {
  if (!currentBase64) return;

  identifyBtn.disabled = true;
  identifyBtn.innerHTML = '<span class="dots">Identifying</span>';
  scanLine.classList.add('active');
  previewOverlay.classList.add('active');
  hideError();
  resultsDiv.classList.remove('visible');
  resultsDiv.innerHTML = '';

  const systemPrompt = `You are a professional botanist and plant identification expert.
When given an image of a plant, identify it and respond ONLY with a valid JSON object — no markdown fences, no extra text — in this exact structure:
{
  "common_name": "string",
  "scientific_name": "string",
  "family": "string",
  "origin": "string (native region/continent)",
  "type": "string (e.g. Flowering shrub, Tropical tree, Succulent, Herb, etc.)",
  "confidence": "High | Medium | Low",
  "description": "string (2-3 sentences about the plant)",
  "sunlight": "string",
  "watering": "string",
  "soil": "string",
  "care_tips": ["tip1", "tip2", "tip3", "tip4"],
  "fun_fact": "string"
}
If you cannot identify the plant, set common_name to "Unknown Plant" and fill what you can.`;

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 1000,
        system: systemPrompt,
        messages: [{
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: currentBase64 } },
            { type: 'text',  text: 'Please identify this plant and return the JSON.' }
          ]
        }]
      })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message || 'API error');

    const raw   = data.content.map(b => b.text || '').join('').replace(/```json|```/g, '').trim();
    const plant = JSON.parse(raw);
    renderResults(plant);

  } catch (err) {
    showError('Could not identify the plant. Try a clearer photo or check your connection. (' + err.message + ')');
  } finally {
    scanLine.classList.remove('active');
    previewOverlay.classList.remove('active');
    identifyBtn.disabled = false;
    identifyBtn.textContent = '🔍 Identify Plant';
  }
}

/* ══════════════════════════════════════
   RENDER RESULTS
══════════════════════════════════════ */
function renderResults(p) {
  const careTips = (p.care_tips || []).map(t => `<li>${t}</li>`).join('');

  resultsDiv.innerHTML = `
    <hr class="result-divider" />

    <div class="result-header">
      <div>
        <div class="plant-name">${p.common_name}</div>
        <div class="plant-scientific">${p.scientific_name}</div>
      </div>
      <div class="confidence-badge">${p.confidence} confidence</div>
    </div>

    <div class="result-grid">
      <div class="info-tile">
        <div class="info-tile-label">Family</div>
        <div class="info-tile-value">${p.family}</div>
      </div>
      <div class="info-tile">
        <div class="info-tile-label">Type</div>
        <div class="info-tile-value">${p.type}</div>
      </div>
      <div class="info-tile">
        <div class="info-tile-label">Origin</div>
        <div class="info-tile-value">${p.origin}</div>
      </div>
      <div class="info-tile">
        <div class="info-tile-label">Sunlight</div>
        <div class="info-tile-value">${p.sunlight}</div>
      </div>
    </div>

    <div class="desc-block">
      <div class="desc-block-label">About this plant</div>
      <p>${p.description}</p>
    </div>

    <div class="result-grid">
      <div class="info-tile">
        <div class="info-tile-label">Watering</div>
        <div class="info-tile-value">${p.watering}</div>
      </div>
      <div class="info-tile">
        <div class="info-tile-label">Soil</div>
        <div class="info-tile-value">${p.soil}</div>
      </div>
    </div>

    <div class="desc-block">
      <div class="desc-block-label">Care guide</div>
      <ul class="care-list">${careTips}</ul>
    </div>

    <div class="desc-block fun-fact-block">
      <div class="desc-block-label fun-fact-label">🌟 Fun fact</div>
      <p>${p.fun_fact}</p>
    </div>
  `;

  resultsDiv.classList.add('visible');
  resultsDiv.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ══════════════════════════════════════
   HELPERS
══════════════════════════════════════ */
function showError(msg) {
  errorBox.textContent = msg;
  errorBox.classList.add('visible');
}
function hideError() { errorBox.classList.remove('visible'); }
