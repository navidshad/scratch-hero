import { MAP_VERSION, type ControllerMap, type JogEncoding } from './types';

/**
 * Controllers we know exactly. When one of these is plugged in, its MIDI
 * port name is recognised and the whole map is used straight away: no
 * learning, and the jog is exact (measuring a turn by hand never is).
 *
 * Source: Mixxx's controller mappings (github.com/mixxxdj/mixxx,
 * res/controllers/*.midi.xml and *-script(s).js). ticksPerTurn is the value
 * each mapping passes to engine.scratchEnable(deck, ticksPerTurn, ...).
 * Channels are 0-based (status 0xB1 = channel 1).
 *
 * The side ring of the wheel is included as a jog CC: when you scratch,
 * turning the edge moves the record just like the top does.
 * Shift / search CCs are left out on purpose.
 */
export interface Preset {
  name: string;
  /** Tested against the MIDI port name (and manufacturer). */
  match: RegExp;
  /** null = the mapping is unclear; the fader is learned by hand. */
  fader: { ch: number; cc: number; lsb: number | null } | null;
  jog: { decks: { ch: number; cc: number[] }[]; encoding: JogEncoding; ticksPerTurn: number };
  /** Touch sensor notes, per deck. Empty = the controller has none. */
  touch: { ch: number; note: number }[];
  /** Play button notes, per deck. Missing = not confirmed from the mapping: learned by hand. */
  play?: { ch: number; note: number }[];
}

/** The same CCs (and touch notes) on several deck channels. */
const decks = (chs: number[], cc: number[]) => chs.map((ch) => ({ ch, cc }));
const touches = (chs: number[], notes: number[]) => chs.flatMap((ch) => notes.map((note) => ({ ch, note })));

// Play buttons (all presets): the note bound to [ChannelN] play in each Mixxx mapping.
// Pioneer: 0x22 top (vinyl mode), 0x23 top (vinyl mode off), 0x21 side ring.
const PIONEER_FADER = { ch: 6, cc: 0x1f, lsb: 0x3f };
const pioneer = (name: string, match: RegExp, ticksPerTurn: number, notes = [0x36]): Preset => ({
  name,
  match,
  fader: PIONEER_FADER,
  jog: { decks: decks([0, 1], [0x21, 0x22, 0x23]), encoding: 'offset64', ticksPerTurn },
  touch: touches([0, 1], notes),
  play: touches([0, 1], [0x0b]),
});

// Numark: one jog CC (6) per deck, two's complement, touch on note 6.
const numark = (name: string, match: RegExp, ticksPerTurn: number, hasTouch = true): Preset => ({
  name,
  match,
  fader: { ch: 15, cc: 0x08, lsb: null },
  jog: { decks: decks([0, 1], [0x06]), encoding: 'twos', ticksPerTurn },
  touch: hasTouch ? touches([0, 1], [0x06]) : [],
  play: touches([0, 1], [0x00]),
});

// Hercules: decks on channels 1 and 2, CC 10 top + CC 9 side, touch on note 8.
const hercules = (name: string, match: RegExp, ticksPerTurn: number): Preset => ({
  name,
  match,
  fader: { ch: 0, cc: 0x00, lsb: null },
  jog: { decks: decks([1, 2], [0x09, 0x0a]), encoding: 'twos', ticksPerTurn },
  touch: touches([1, 2], [0x08]),
  play: touches([1, 2], [0x07]),
});

export const PRESETS: Preset[] = [
  pioneer('Pioneer DDJ-FLX4', /DDJ-?FLX4/i, 720),
  pioneer('Pioneer DDJ-400', /DDJ-?400/i, 720),
  pioneer('Pioneer DDJ-200', /DDJ-?200/i, 128),
  pioneer('Pioneer DDJ-SB2', /DDJ-?SB2/i, 720, [0x36, 0x35]),
  pioneer('Pioneer DDJ-SB3', /DDJ-?SB3/i, 720, [0x36, 0x35]),
  {
    name: 'Denon MC4000',
    match: /MC-?4000/i,
    fader: { ch: 15, cc: 0x08, lsb: null },
    jog: { decks: decks([0, 1], [0x06]), encoding: 'twos', ticksPerTurn: 605 },
    touch: touches([0, 1], [0x06]),
    play: touches([0, 1], [0x00]),
  },
  {
    // Deck 2 is on channel 2 (channel 1 is deck 3). The mapping lists two
    // crossfader CCs, so the fader is learned by hand.
    name: 'Denon MC6000MK2',
    match: /MC-?6000\s*MK\s*2/i,
    fader: null,
    jog: { decks: decks([0, 2], [0x51, 0x52]), encoding: 'offset64', ticksPerTurn: 600 },
    touch: touches([0, 2], [0x51, 0x56]),
    play: touches([0, 2], [0x43]),
  },
  {
    // The crossfader is not in the mapping (it is handled in hardware): learned by hand.
    name: 'Denon MC7000',
    match: /MC-?7000/i,
    fader: null,
    jog: { decks: decks([0, 1], [0x06]), encoding: 'twos', ticksPerTurn: 894 },
    touch: touches([0, 1], [0x06]),
    play: touches([0, 1], [0x00]),
  },
  numark('Numark Mixtrack Pro FX', /Mixtrack\s*Pro\s*FX/i, 1024),
  numark('Numark Mixtrack Platinum FX', /Mixtrack\s*Platinum\s*FX/i, 1024),
  numark('Numark DJ2GO2 Touch', /DJ2GO2\s*Touch/i, 236),
  // No touch sensor; 340 is hand-tuned in the mapping. Not the Party Mix II / Live.
  numark('Numark Party Mix', /Party\s*Mix(?!\s*(II|2|MK|Live|Pro))/i, 340, false),
  {
    name: 'Numark Mixtrack Pro 3',
    match: /Mixtrack\s*(Pro\s*)?3/i,
    fader: { ch: 0, cc: 0x07, lsb: null },
    jog: { decks: decks([1, 2], [0x11]), encoding: 'twos', ticksPerTurn: 1200 },
    touch: touches([1, 2], [0x0c]),
    play: touches([1, 2], [0x01]),
  },
  hercules('Hercules DJControl Inpulse 200', /Inpulse\s*200(?!\s*MK)/i, 248),
  hercules('Hercules DJControl Inpulse 300', /Inpulse\s*300(?!\s*MK)/i, 248),
  hercules('Hercules DJControl Inpulse 500', /Inpulse\s*500/i, 720),
  hercules('Hercules DJControl Starlight', /Starlight/i, 248),
  hercules('Hercules DJControl MIX', /DJControl\s*Mix(?!\s*Ultra)/i, 248),
];

/** The preset for a MIDI port, by its name (and manufacturer), or null. */
export function presetFor(name: string | null | undefined, manufacturer?: string | null): Preset | null {
  const id = `${manufacturer ?? ''} ${name ?? ''}`.trim();
  if (!id) return null;
  return PRESETS.find((p) => p.match.test(id)) ?? null;
}

/** A ready-to-use controller map from a preset. */
export function mapFromPreset(p: Preset): ControllerMap {
  return {
    v: MAP_VERSION,
    fader: p.fader && { ...p.fader, flip: false },
    jog: { sources: p.jog.decks, encoding: p.jog.encoding, ticksPerTurn: p.jog.ticksPerTurn },
    touch: p.touch,
    play: p.play,
    preset: p.name,
  };
}

/** A saved map from a preset, made before play buttons existed: add them from the preset. */
export function withPresetPlay(map: ControllerMap): ControllerMap {
  if (map.play?.length || !map.preset) return map;
  const p = PRESETS.find((x) => x.name === map.preset);
  return p?.play ? { ...map, play: p.play } : map;
}
