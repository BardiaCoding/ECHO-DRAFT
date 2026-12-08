import type { Scene } from 'phaser';

export const DESIGN_WIDTH = 800;
export const DESIGN_HEIGHT = 520;

/**
 * The whole game is authored in a fixed 800x520 landscape design space.
 *
 * We render that space into a larger canvas (a multiple of the design size) so
 * Phaser's Scale Manager can stretch it up to the iframe size without the
 * result turning blurry, including on high-DPI ("retina") displays. The
 * matching camera zoom in `fitCamera` keeps every authored coordinate working
 * exactly as before.
 */
export const SUPERSAMPLE = (() => {
  const dpr = window.devicePixelRatio || 1;

  return Math.max(2, Math.min(4, Math.ceil(dpr) + 1));
})();

/**
 * Scales the visible game to the screen.
 *
 * The canvas is fitted and centred by Phaser's `Scale.FIT` mode (see the game
 * config), which preserves the 800:520 aspect ratio and letterboxes the
 * overflow. On a portrait phone that renders the game as a centred landscape
 * strip instead of stretching or cropping it.
 *
 * This applies the matching camera zoom so the fixed design space fills the
 * supersampled canvas.
 */
export function fitCamera(scene: Scene): void {
  const camera = scene.cameras.main;

  camera.setZoom(SUPERSAMPLE);

  // Zooming scales the view around the camera's centre, which would push the
  // fixed design space off-screen (its top-left corner lands at a negative
  // screen position and the whole thing appears blank). Offset the scroll so
  // the design space's top-left maps back to the canvas' top-left, keeping
  // worldView === [0, 0, DESIGN_WIDTH, DESIGN_HEIGHT].
  camera.setScroll(
    -(DESIGN_WIDTH * (SUPERSAMPLE - 1)) / 2,
    -(DESIGN_HEIGHT * (SUPERSAMPLE - 1)) / 2
  );
}
