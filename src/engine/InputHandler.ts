export interface InputState {
  isPressing: boolean;
  x: number;
  y: number;
  startX: number;
  startY: number;
  pressDuration: number;
  // Multi-touch pinch support
  isPinching: boolean;
  pinchDistance: number;
  pinchCenterX: number;
  pinchCenterY: number;
}

export type InputCallback = (state: InputState) => void;

/**
 * Unified mouse + touch input handler.
 * Supports single-point press & hold and two-finger pinch on mobile.
 */
export class InputHandler {
  private canvas: HTMLCanvasElement;
  state: InputState = {
    isPressing: false,
    x: 0,
    y: 0,
    startX: 0,
    startY: 0,
    pressDuration: 0,
    isPinching: false,
    pinchDistance: 0,
    pinchCenterX: 0,
    pinchCenterY: 0,
  };

  private pressStartTime = 0;
  private activeTouches = new Map<number, { x: number; y: number }>();
  private onPressStart: (() => void) | null = null;
  private onPressEnd: (() => void) | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.bindEvents();
  }

  setCallbacks(onStart: () => void, onEnd: () => void): void {
    this.onPressStart = onStart;
    this.onPressEnd = onEnd;
  }

  private getPos(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / rect.width;
    const scaleY = this.canvas.height / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  }

  private bindEvents(): void {
    // ===== Mouse =====
    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      const pos = this.getPos(e.clientX, e.clientY);
      this.state.isPressing = true;
      this.state.x = pos.x;
      this.state.y = pos.y;
      this.state.startX = pos.x;
      this.state.startY = pos.y;
      this.pressStartTime = performance.now();
      this.state.pressDuration = 0;
      this.onPressStart?.();
    });

    window.addEventListener('mousemove', (e) => {
      const pos = this.getPos(e.clientX, e.clientY);
      this.state.x = pos.x;
      this.state.y = pos.y;
      if (this.state.isPressing) {
        this.state.pressDuration = performance.now() - this.pressStartTime;
      }
    });

    window.addEventListener('mouseup', () => {
      if (this.state.isPressing) {
        this.state.isPressing = false;
        this.onPressEnd?.();
      }
    });

    // ===== Touch =====
    this.canvas.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          const pos = this.getPos(t.clientX, t.clientY);
          this.activeTouches.set(t.identifier, pos);
        }
        this.updateTouchState();
        if (this.activeTouches.size === 1) {
          this.pressStartTime = performance.now();
          this.onPressStart?.();
        }
      },
      { passive: false },
    );

    this.canvas.addEventListener(
      'touchmove',
      (e) => {
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          const pos = this.getPos(t.clientX, t.clientY);
          this.activeTouches.set(t.identifier, pos);
        }
        this.updateTouchState();
      },
      { passive: false },
    );

    this.canvas.addEventListener(
      'touchend',
      (e) => {
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
          this.activeTouches.delete(e.changedTouches[i].identifier);
        }
        this.updateTouchState();
        if (this.activeTouches.size === 0) {
          this.onPressEnd?.();
        }
      },
      { passive: false },
    );

    this.canvas.addEventListener(
      'touchcancel',
      () => {
        this.activeTouches.clear();
        this.updateTouchState();
        this.onPressEnd?.();
      },
      { passive: false },
    );

    // Prevent context menu on long press
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private updateTouchState(): void {
    const touches = [...this.activeTouches.values()];
    if (touches.length === 0) {
      this.state.isPressing = false;
      this.state.isPinching = false;
      return;
    }

    if (touches.length === 1) {
      this.state.isPressing = true;
      this.state.isPinching = false;
      this.state.x = touches[0].x;
      this.state.y = touches[0].y;
      if (this.state.startX === 0 && this.state.startY === 0) {
        this.state.startX = touches[0].x;
        this.state.startY = touches[0].y;
      }
      this.state.pressDuration = performance.now() - this.pressStartTime;
    } else if (touches.length >= 2) {
      // Pinch gesture: two fingers squeezing
      const [a, b] = touches;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      this.state.isPressing = true;
      this.state.isPinching = true;
      this.state.pinchDistance = Math.sqrt(dx * dx + dy * dy);
      this.state.pinchCenterX = (a.x + b.x) / 2;
      this.state.pinchCenterY = (a.y + b.y) / 2;
      this.state.x = this.state.pinchCenterX;
      this.state.y = this.state.pinchCenterY;
      this.state.pressDuration = performance.now() - this.pressStartTime;
    }
  }

  reset(): void {
    this.state.isPressing = false;
    this.state.isPinching = false;
    this.state.pressDuration = 0;
    this.state.startX = 0;
    this.state.startY = 0;
    this.activeTouches.clear();
  }
}
