// Stereo 16-bit WAV kirjutaja
export function toWav(left, right, sampleRate) {
  const n = left.length;
  const buf = new ArrayBuffer(44 + n * 4);
  const v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 4, true);
  v.setUint16(32, 4, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 4, true);
  let o = 44;
  const clip = (x) => Math.max(-1, Math.min(1, x));
  for (let i = 0; i < n; i++) {
    v.setInt16(o, clip(left[i]) * 32767, true); o += 2;
    v.setInt16(o, clip(right[i]) * 32767, true); o += 2;
  }
  return new Blob([buf], { type: 'audio/wav' });
}
