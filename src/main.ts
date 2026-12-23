import './style.css';
import { GameEngine } from './engine/GameEngine';
import { UIManager } from './ui/UIManager';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;

if (!canvas) {
  throw new Error('Canvas element not found');
}

let ui: UIManager;

const engine = new GameEngine(canvas, {
  onHudUpdate: (data) => ui?.updateHud(data),
  onResult: (result, pimple) => ui?.showResult(result, pimple),
  onPopup: (text, x, y, type) => ui?.showPopup(text, x, y, type),
  onPhaseChange: (phase) => ui?.onPhaseChange(phase),
});

ui = new UIManager(engine, () => engine.playUiClick());

// Expose for debugging in console
declare global {
  interface Window {
    __game: GameEngine;
  }
}
window.__game = engine;
