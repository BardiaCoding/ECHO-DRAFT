import Phaser from 'phaser';
import { fitCamera } from './scaleHelper';

export class GameOver extends Phaser.Scene {
  constructor() {
    super('GameOver');
  }

  create() {
    this.cameras.main.setBackgroundColor(0x1e242b);
    fitCamera(this);

    this.add.image(400, 260, 'background').setOrigin(0.5).setAlpha(0.35);

    this.add
      .text(400, 260, 'Game Over', {
        fontFamily: 'Arial Black',
        fontSize: '56px',
        color: '#ffffff',
        stroke: '#000000',
        strokeThickness: 8,
        align: 'center',
      })
      .setOrigin(0.5);

    this.input.once('pointerdown', () => {
      this.scene.start('MainMenu');
    });
  }
}
