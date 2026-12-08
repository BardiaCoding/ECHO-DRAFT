import { Boot } from './scenes/Boot';
import { GameOver } from './scenes/GameOver';
import { Game as MainGame } from './scenes/Game';
import { EchoSliceScene } from './scenes/EchoSliceScene';
import { LevelBrowserScene } from './scenes/LevelBrowserScene';
import { LevelEditorScene } from './scenes/LevelEditorScene';
import { MainMenu } from './scenes/MainMenu';
import * as Phaser from 'phaser';
import { AUTO, Game } from 'phaser';
import { Preloader } from './scenes/Preloader';
import { DESIGN_HEIGHT, DESIGN_WIDTH, SUPERSAMPLE } from './scenes/scaleHelper';

const config: Phaser.Types.Core.GameConfig = {
  type: AUTO,
  parent: 'game-container',
  backgroundColor: '#f4efe6',
  render: {
    antialias: true,
    pixelArt: false,
  },
  scale: {
    // Fit the fixed 800x520 landscape design into the iframe (Reddit modal /
    // mobile) while preserving the aspect ratio, letterboxing and centring the
    // overflow. On a portrait phone this keeps the game landscape.
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    autoRound: true,
    width: DESIGN_WIDTH * SUPERSAMPLE,
    height: DESIGN_HEIGHT * SUPERSAMPLE,
  },
  scene: [Boot, Preloader, MainMenu, MainGame, EchoSliceScene, LevelEditorScene, LevelBrowserScene, GameOver],
};

// Text is rasterised into a texture, so it would blur once the supersampled
// camera zoom scales it up. Render every text object at the supersampled
// resolution instead. Patching the shared factory keeps all current and future
// text objects (including ones created mid-game) sharp.
const baseText = Phaser.GameObjects.GameObjectFactory.prototype.text;
Phaser.GameObjects.GameObjectFactory.prototype.text = function (
  this: Phaser.GameObjects.GameObjectFactory,
  x: number,
  y: number,
  text: string | string[],
  style?: Phaser.Types.GameObjects.Text.TextStyle
): Phaser.GameObjects.Text {
  return baseText.call(this, x, y, text, style).setResolution(SUPERSAMPLE);
};

const StartGame = (parent: string) => {
  return new Game({ ...config, parent });
};

document.addEventListener('DOMContentLoaded', () => {
  StartGame('game-container');
});
