import { MAP_VERSION, type ControllerMap } from './input/types';

const KEY_SETTINGS = 'scratch-trainer:settings';
const KEY_MAPS = 'scratch-trainer:maps';

export interface Settings {
  bpm: number;
  /** Last exercise played (see music/catalog.ts). */
  exerciseId: string;
  /** 'midi' uses the saved controller map, 'keyboard' uses mouse + keys. */
  inputMode: 'midi' | 'keyboard';
  /** Name of the last MIDI input used, to pick it again on load. */
  deviceName: string | null;
  /** Backing track id (see audio/grooves.ts). */
  groove: string;
  /** Added to every input time, to cancel out audio/MIDI latency (ms). */
  latencyMs: number;
  /** The sound on the record, what the jog scratches (see audio/voices.ts). */
  voice: string;
  /** How long a run lasts, in seconds; 0 = endless (until the player finishes it). */
  lengthSec: number;
}

const DEFAULTS: Settings = {
  bpm: 85,
  exerciseId: 'baby-1',
  inputMode: 'keyboard',
  deviceName: null,
  groove: 'boombap',
  latencyMs: 0,
  lengthSec: 0,
  voice: 'ahh',
};

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

export function loadSettings(): Settings {
  return read(KEY_SETTINGS, DEFAULTS);
}

export function saveSettings(patch: Partial<Settings>): Settings {
  const next = { ...loadSettings(), ...patch };
  localStorage.setItem(KEY_SETTINGS, JSON.stringify(next));
  return next;
}

export function loadMap(deviceName: string): ControllerMap | null {
  const maps = read<Record<string, ControllerMap>>(KEY_MAPS, {});
  const map = maps[deviceName];
  // A map saved by an older version is learned again.
  return map?.v === MAP_VERSION ? map : null;
}

export function deleteMap(deviceName: string): void {
  const maps = read<Record<string, ControllerMap>>(KEY_MAPS, {});
  delete maps[deviceName];
  localStorage.setItem(KEY_MAPS, JSON.stringify(maps));
}

export function saveMap(deviceName: string, map: ControllerMap): void {
  const maps = read<Record<string, ControllerMap>>(KEY_MAPS, {});
  maps[deviceName] = map;
  localStorage.setItem(KEY_MAPS, JSON.stringify(maps));
}
