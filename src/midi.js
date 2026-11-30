// Väike MIDI-faili kirjutaja (format 0, ilma sõltuvusteta, töötab brauseris).
// notes: [{startTimeSeconds, durationSeconds, pitchMidi, amplitude}]
const PPQ = 480;
const BPM = 120; // ainult ajatelg; sekundid -> tickid: 480 tickki / 0.5 s

function vlq(n) {
  const bytes = [n & 0x7f];
  while ((n >>= 7) > 0) bytes.unshift((n & 0x7f) | 0x80);
  return bytes;
}

export function notesToMidi(notes) {
  const toTicks = (s) => Math.round(s * PPQ * (BPM / 60));
  const events = [];
  for (const n of notes) {
    const pitch = Math.max(0, Math.min(127, Math.round(n.pitchMidi)));
    const vel = Math.max(1, Math.min(127, Math.round((n.amplitude ?? 0.7) * 127)));
    const on = toTicks(n.startTimeSeconds);
    const off = Math.max(on + 1, toTicks(n.startTimeSeconds + n.durationSeconds));
    events.push({ t: on, order: 1, data: [0x90, pitch, vel] });
    events.push({ t: off, order: 0, data: [0x80, pitch, 0] });
  }
  events.sort((a, b) => a.t - b.t || a.order - b.order);

  const track = [];
  const mpqn = Math.round(60000000 / BPM);
  track.push(0x00, 0xff, 0x51, 0x03, (mpqn >> 16) & 255, (mpqn >> 8) & 255, mpqn & 255);
  let last = 0;
  for (const e of events) {
    track.push(...vlq(e.t - last), ...e.data);
    last = e.t;
  }
  track.push(0x00, 0xff, 0x2f, 0x00);

  const header = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, (PPQ >> 8) & 255, PPQ & 255];
  const len = track.length;
  const trackHeader = [0x4d, 0x54, 0x72, 0x6b, (len >>> 24) & 255, (len >>> 16) & 255, (len >>> 8) & 255, len & 255];
  return new Uint8Array([...header, ...trackHeader, ...track]);
}
