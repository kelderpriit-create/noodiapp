import { BasicPitch, addPitchBendsToNoteEvents, noteFramesToTime, outputToNotesPoly } from '@spotify/basic-pitch';
import { notesToMidi } from './midi.js';
import { toWav } from './wav.js';

const $ = (id) => document.getElementById(id);
const base = new URL(import.meta.env.BASE_URL, location.href).href;

async function decode(file, sampleRate) {
  const data = await file.arrayBuffer();
  const ctx = sampleRate ? new AudioContext({ sampleRate }) : new AudioContext();
  try {
    return await ctx.decodeAudioData(data);
  } finally {
    ctx.close();
  }
}

/* ---------- 1. Basic Pitch ---------- */
let bpModel = null;
let lastMidi = null;
let lastName = 'noot';

function drawRoll(notes) {
  const c = $('roll');
  c.hidden = false;
  const dpr = devicePixelRatio || 1;
  c.width = c.clientWidth * dpr;
  c.height = c.clientHeight * dpr;
  const g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height);
  if (!notes.length) return;
  const end = Math.max(...notes.map((n) => n.startTimeSeconds + n.durationSeconds));
  const lo = Math.min(...notes.map((n) => n.pitchMidi)) - 1;
  const hi = Math.max(...notes.map((n) => n.pitchMidi)) + 1;
  const h = c.height / (hi - lo + 1);
  g.fillStyle = '#6fdc8c';
  for (const n of notes) {
    const x = (n.startTimeSeconds / end) * c.width;
    const w = Math.max(2, (n.durationSeconds / end) * c.width);
    const y = c.height - (n.pitchMidi - lo + 1) * h;
    g.globalAlpha = 0.4 + 0.6 * Math.min(1, n.amplitude ?? 0.7);
    g.fillRect(x, y, w, Math.max(2, h - 1));
  }
  g.globalAlpha = 1;
}

$('bpFile').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  lastName = file.name.replace(/\.[^.]+$/, '');
  const out = $('bpOut');
  const prog = $('bpProg');
  $('bpDownload').disabled = true;
  prog.hidden = false; prog.value = 0;
  const t0 = performance.now();
  try {
    out.textContent = 'Dekodeerin heli...';
    // Basic Pitch nõuab 22 050 Hz monoheli: brauser ümberhäälestab dekodeerimisel, miksime ise monoks
    const audio = await decode(file, 22050);
    const mono = new Float32Array(audio.length);
    for (let ch = 0; ch < audio.numberOfChannels; ch++) {
      const d = audio.getChannelData(ch);
      for (let i = 0; i < mono.length; i++) mono[i] += d[i] / audio.numberOfChannels;
    }
    out.textContent = `Heli ${audio.duration.toFixed(1)} s. Laen mudelit ja analüüsin...`;
    bpModel ??= new BasicPitch(base + 'model/model.json');
    const frames = [], onsets = [], contours = [];
    await bpModel.evaluateModel(
      mono,
      (f, o, c) => { frames.push(...f); onsets.push(...o); contours.push(...c); },
      (p) => { prog.value = p; },
    );
    const notes = noteFramesToTime(
      addPitchBendsToNoteEvents(contours, outputToNotesPoly(frames, onsets, 0.25, 0.25, 5)),
    );
    lastMidi = notesToMidi(notes);
    drawRoll(notes);
    const sec = (performance.now() - t0) / 1000;
    out.textContent = `Valmis: ${notes.length} nooti, analüüs ${sec.toFixed(1)} s (heli ${audio.duration.toFixed(1)} s).`;
    $('bpDownload').disabled = notes.length === 0;
  } catch (err) {
    out.textContent = 'VIGA: ' + (err && err.message || err);
  }
  prog.hidden = true;
});

$('bpDownload').addEventListener('click', () => {
  if (!lastMidi) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([lastMidi], { type: 'audio/midi' }));
  a.download = lastName + '.mid';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
});

/* ---------- 2. Demucs ---------- */
let dmFile = null;
const dmLog = [];
function dmPrint(line) {
  dmLog.push(line);
  $('dmOut').textContent = dmLog.join('\n');
}

$('dmFile').addEventListener('change', (e) => {
  dmFile = e.target.files[0] || null;
  $('dmRun').disabled = !dmFile;
  dmLog.length = 0;
  dmPrint(dmFile ? `Valitud: ${dmFile.name}` : 'Faili pole valitud.');
});

function heapMB() {
  return performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
}

$('dmRun').addEventListener('click', async () => {
  if (!dmFile) return;
  const btn = $('dmRun');
  const prog = $('dmProg');
  btn.disabled = true; $('dmCopy').disabled = true;
  $('dmStems').innerHTML = '';
  dmLog.length = 0;
  prog.hidden = false; prog.value = 0;
  try {
    dmPrint('Brauser: ' + navigator.userAgent);
    dmPrint('Valitud: ' + dmFile.name);
    const [ort, { DemucsProcessor, CONSTANTS }] = await Promise.all([
      import('onnxruntime-web/webgpu'),
      import('demucs-web'),
    ]);
    ort.env.wasm.numThreads = 1; // GitHub Pages ei luba SharedArrayBuffer'it
    ort.env.wasm.wasmPaths = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ort.env.versions?.web || '1.31.1'}/dist/`;
    dmPrint('WebGPU olemas: ' + ('gpu' in navigator));

    dmPrint('Dekodeerin heli (44,1 kHz)...');
    const audio = await decode(dmFile, CONSTANTS.SAMPLE_RATE);
    const maxSec = Number($('dmLen').value);
    const total = maxSec ? Math.min(audio.length, maxSec * CONSTANTS.SAMPLE_RATE) : audio.length;
    const left = audio.getChannelData(0).slice(0, total);
    const right = (audio.numberOfChannels > 1 ? audio.getChannelData(1) : audio.getChannelData(0)).slice(0, total);
    const durSec = total / CONSTANTS.SAMPLE_RATE;
    dmPrint(`Töötlen ${durSec.toFixed(1)} s heli`);

    const proc = new DemucsProcessor({
      ort,
      onProgress: (p) => { prog.value = p.progress; },
      onLog: (phase, msg) => dmPrint(`[${phase}] ${msg}`),
      onDownloadProgress: (loaded, tot) => { if (tot) prog.value = loaded / tot; },
    });
    const tLoad = performance.now();
    dmPrint('Laen mudelit (~172 MB)...');
    await proc.loadModel(CONSTANTS.DEFAULT_MODEL_URL);
    dmPrint(`Mudel laetud: ${((performance.now() - tLoad) / 1000).toFixed(1)} s`);
    dmPrint('JS mälu pärast laadimist (MB): ' + heapMB());

    prog.value = 0;
    const t0 = performance.now();
    const res = await proc.separate(left, right);
    const sec = (performance.now() - t0) / 1000;
    dmPrint(`VALMIS: eraldamine ${sec.toFixed(1)} s ${durSec.toFixed(1)} s heli kohta (kiirus ${(durSec / sec).toFixed(2)}x reaalajast)`);
    dmPrint('JS mälu lõpus (MB): ' + heapMB());

    const names = { drums: 'Trummid', bass: 'Bass', other: 'Muu', vocals: 'Vokaal' };
    const box = $('dmStems');
    for (const key of CONSTANTS.TRACKS) {
      const s = res[key];
      const wav = toWav(s.left, s.right, CONSTANTS.SAMPLE_RATE);
      const url = URL.createObjectURL(wav);
      const row = document.createElement('div');
      row.innerHTML = `<b>${names[key]}</b> `;
      const audioEl = document.createElement('audio');
      audioEl.controls = true; audioEl.src = url; audioEl.style.width = '100%';
      const a = document.createElement('a');
      a.href = url; a.download = `${key}.wav`; a.textContent = 'Lae alla'; a.style.color = '#8fb4ff';
      row.append(audioEl, a);
      box.append(row);
    }
  } catch (err) {
    dmPrint('VIGA: ' + (err && err.message || err));
  }
  prog.hidden = true;
  btn.disabled = false;
  $('dmCopy').disabled = false;
});

$('dmCopy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(dmLog.join('\n')); $('dmCopy').textContent = 'Kopeeritud'; }
  catch { $('dmCopy').textContent = 'Vali tekst käsitsi ja kopeeri'; }
});
