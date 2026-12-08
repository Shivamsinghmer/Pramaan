export type OrbitalCardsOptions = { radiusX: number; radiusY: number; steps: number; entry: number; exitStart: number; scatter: number; farBlur: number; farFade: number };
/** Starts the scroll-driven ring on its root element and returns the cleanup. */
export function initOrbitalCards(root: HTMLElement, options: OrbitalCardsOptions): () => void;
