import { clampPos, STROKE_TURNS, type ControlState, type InputSource } from './types';

/** Pixels of mouse drag for one full stroke. */
const PX_PER_STROKE = 260;
/** Strokes per second while an arrow key is held. */
const ARROW_SPEED = 5;

/**
 * Keyboard + mouse stand-in for a controller.
 * Drag left/right (or hold ← →) = move the record. Hold Space = fader open.
 */
export class KeyboardInput implements InputSource {
  readonly kind = 'keyboard' as const;
  onChange: ((s: ControlState, perfMs: number) => void) | null = null;
  /** No play button on a keyboard: Enter does it (handled by the screen). */
  onPlay: (() => void) | null = null;

  private s: ControlState = { recordPos: 0, fader: 0, touch: false, jogTurns: 0 };
  private dragging = false;
  private lastX = 0;
  private arrow = 0;
  private raf = 0;
  private lastFrame = 0;

  constructor(private dragTarget: HTMLElement | Window = window) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    this.dragTarget.addEventListener('pointerdown', this.onPointerDown as EventListener);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
  }

  state(): ControlState {
    return this.s;
  }

  recenter(): void {
    this.s = { ...this.s, recordPos: 0, jogTurns: 0 };
    this.onChange?.(this.s, performance.now());
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.dragTarget.removeEventListener('pointerdown', this.onPointerDown as EventListener);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    cancelAnimationFrame(this.raf);
  }

  private set(patch: Partial<ControlState>, perfMs: number) {
    this.s = { ...this.s, ...patch };
    this.onChange?.(this.s, perfMs);
  }

  /** Move the record by `d` strokes. No real wheel: one push = STROKE_TURNS of a turn. */
  private move(d: number, perfMs: number) {
    this.set({ recordPos: clampPos(this.s.recordPos + d), jogTurns: this.s.jogTurns + d * STROKE_TURNS }, perfMs);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) this.set({ fader: 1 }, e.timeStamp);
    } else if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') {
      e.preventDefault();
      const dir = e.code === 'ArrowRight' ? 1 : -1;
      if (this.arrow !== dir) {
        this.arrow = dir;
        this.lastFrame = e.timeStamp;
        cancelAnimationFrame(this.raf);
        this.raf = requestAnimationFrame(this.tickArrow);
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    if (e.code === 'Space') this.set({ fader: 0 }, e.timeStamp);
    if ((e.code === 'ArrowRight' && this.arrow === 1) || (e.code === 'ArrowLeft' && this.arrow === -1)) {
      this.arrow = 0;
    }
  };

  private onBlur = () => {
    this.arrow = 0;
    this.dragging = false;
    this.set({ fader: 0 }, performance.now());
  };

  private tickArrow = (now: number) => {
    if (!this.arrow) return;
    const dt = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    this.move(this.arrow * ARROW_SPEED * dt, now);
    this.raf = requestAnimationFrame(this.tickArrow);
  };

  private onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    this.dragging = true;
    this.lastX = e.clientX;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.dragging) return;
    const dx = e.clientX - this.lastX;
    this.lastX = e.clientX;
    this.move(dx / PX_PER_STROKE, e.timeStamp);
  };

  private onPointerUp = () => {
    this.dragging = false;
  };
}
