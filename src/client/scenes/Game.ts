import { Scene } from 'phaser';
import { EchoSliceScene } from './EchoSliceScene';

export class Game extends Scene {
  constructor() {
    super('Game');
  }

  create(): void {
    if (!this.scene.get('EchoSliceScene')) {
      this.scene.add('EchoSliceScene', EchoSliceScene, false);
    }
    this.scene.start('EchoSliceScene');
  }
}