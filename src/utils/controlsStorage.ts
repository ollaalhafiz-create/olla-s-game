import type { ControlButtonId, ControlsLayout } from '../types/game';

const STORAGE_KEY = 'apex_ridge_touch_controls_v1';

export const DEFAULT_CONTROLS_LAYOUT: ControlsLayout = {
  // Left side: steering buttons
  left: { xPct: 10, yPct: 79, scale: 1.05 },
  right: { xPct: 24, yPct: 79, scale: 1.05 },
  // Right side: brake, stunt/flip, gas buttons
  brake: { xPct: 75, yPct: 81, scale: 1.0 },
  stunt: { xPct: 84, yPct: 58, scale: 0.92 },
  gas: { xPct: 90, yPct: 75, scale: 1.15 },
};

const VALID_IDS: ControlButtonId[] = ['left', 'right', 'gas', 'brake', 'stunt'];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function cloneLayout(layout: ControlsLayout): ControlsLayout {
  return {
    left: { ...layout.left },
    right: { ...layout.right },
    gas: { ...layout.gas },
    brake: { ...layout.brake },
    stunt: { ...layout.stunt },
  };
}

export function loadControlsLayout(): ControlsLayout {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return cloneLayout(DEFAULT_CONTROLS_LAYOUT);
    const parsed = JSON.parse(raw) as Partial<ControlsLayout>;
    const result = cloneLayout(DEFAULT_CONTROLS_LAYOUT);

    for (const id of VALID_IDS) {
      const item = parsed?.[id];
      if (
        item &&
        typeof item.xPct === 'number' &&
        typeof item.yPct === 'number' &&
        typeof item.scale === 'number' &&
        Number.isFinite(item.xPct) &&
        Number.isFinite(item.yPct) &&
        Number.isFinite(item.scale)
      ) {
        result[id] = {
          xPct: clamp(item.xPct, 6, 94),
          yPct: clamp(item.yPct, 12, 90),
          scale: clamp(item.scale, 0.7, 1.5),
        };
      }
    }
    return result;
  } catch {
    return cloneLayout(DEFAULT_CONTROLS_LAYOUT);
  }
}

export function saveControlsLayout(layout: ControlsLayout): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
  } catch {
    // Ignore storage quota or private-mode failures gracefully
  }
}

export function resetControlsLayout(): ControlsLayout {
  const fresh = cloneLayout(DEFAULT_CONTROLS_LAYOUT);
  saveControlsLayout(fresh);
  return fresh;
}
