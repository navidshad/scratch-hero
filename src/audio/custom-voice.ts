import { CUE_SEC } from './voices';

/**
 * "Your sound": a real recording on the virtual record, from a file or the
 * microphone. A real voice sounds far more like a scratch record than any
 * synth. It is cued like the built-in sounds (silence, then the sound starts
 * right away) and kept in the browser (IndexedDB), never uploaded.
 */

/** Longest part of a recording that is kept (s). Scratch samples are short. */
const MAX_SEC = 2.5;
/** The sound starts where it first gets this loud (part of its peak). */
const ONSET = 0.08;
/** How long the microphone records (s). */
export const RECORD_SEC = 3;

/** Mono, cued, trimmed and normalised, ready for the record. */
export function prepare(buf: AudioBuffer): Float32Array {
  const sr = buf.sampleRate;
  const mono = new Float32Array(buf.length);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < d.length; i++) mono[i] += d[i] / buf.numberOfChannels;
  }
  let peak = 0;
  for (const v of mono) peak = Math.max(peak, Math.abs(v));
  if (peak === 0) throw new Error('The recording is silent.');
  // Start a hair before the onset, so its attack is kept whole.
  let start = mono.findIndex((v) => Math.abs(v) >= ONSET * peak);
  start = Math.max(0, start - Math.floor(sr * 0.003));
  const len = Math.min(mono.length - start, Math.floor(sr * MAX_SEC));
  const cue = Math.floor(sr * CUE_SEC);
  const out = new Float32Array(cue + len);
  const fade = Math.floor(sr * 0.03);
  for (let i = 0; i < len; i++) {
    const tail = Math.min(1, (len - i) / fade); // fade out the end: no click when a pull runs past it
    out[cue + i] = (mono[start + i] / peak) * tail;
  }
  return out;
}

export async function fromFile(file: File, ctx: BaseAudioContext): Promise<Float32Array> {
  return prepare(await ctx.decodeAudioData(await file.arrayBuffer()));
}

/** Record RECORD_SEC from the microphone (the browser asks the player first). */
export async function fromMic(ctx: BaseAudioContext): Promise<Float32Array> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
  try {
    const rec = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    const done = new Promise((r) => (rec.onstop = r));
    rec.start();
    await new Promise((r) => setTimeout(r, RECORD_SEC * 1000));
    rec.stop();
    await done;
    const blob = new Blob(chunks, { type: rec.mimeType });
    return prepare(await ctx.decodeAudioData(await blob.arrayBuffer()));
  } finally {
    stream.getTracks().forEach((t) => t.stop());
  }
}

// ── storage (IndexedDB: a recording is too big for localStorage) ──

const DB = 'scratch-trainer';
const STORE = 'sounds';
const KEY = 'custom';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

interface Saved {
  sampleRate: number;
  data: Float32Array;
}

export async function saveCustom(data: Float32Array, sampleRate: number): Promise<void> {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put({ sampleRate, data } satisfies Saved, KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

/** The saved sound at this sample rate, or null if there is none. */
export async function loadCustom(sampleRate: number): Promise<Float32Array | null> {
  try {
    const db = await open();
    const saved = await new Promise<Saved | undefined>((resolve, reject) => {
      const req = db.transaction(STORE).objectStore(STORE).get(KEY);
      req.onsuccess = () => resolve(req.result as Saved | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (!saved) return null;
    return saved.sampleRate === sampleRate ? saved.data : resample(saved.data, saved.sampleRate, sampleRate);
  } catch {
    return null;
  }
}

/** Linear resampling (only when the audio device's rate changed since it was saved). */
function resample(x: Float32Array, from: number, to: number): Float32Array {
  const out = new Float32Array(Math.floor((x.length * to) / from));
  for (let i = 0; i < out.length; i++) {
    const p = (i * from) / to;
    const k = Math.floor(p);
    out[i] = x[k] + ((x[Math.min(x.length - 1, k + 1)] ?? 0) - x[k]) * (p - k);
  }
  return out;
}
