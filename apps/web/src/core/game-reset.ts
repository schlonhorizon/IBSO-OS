import type { ResetArea } from "@ibso/shared";

export const gameResetEvent = "ibso:game.reset";

declare global {
  interface WindowEventMap {
    [gameResetEvent]: CustomEvent<{ area: ResetArea }>;
  }
}

export function notifyGameReset(area: ResetArea) {
  window.dispatchEvent(new CustomEvent(gameResetEvent, { detail: { area } }));
}
