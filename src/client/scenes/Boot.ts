import { Scene } from 'phaser';
import { fitCamera } from './scaleHelper';

export class Boot extends Scene {
  constructor() {
    super('Boot');
  }

  preload() {
    //  The Boot Scene is typically used to load in any assets you require for your Preloader, such as a game logo or background.
    //  The smaller the file size of the assets, the better, as the Boot Scene itself has no preloader.

    this.load.image('background', '../assets/bg.png');
  }

  create() {
    fitCamera(this);
    this.scene.start('Preloader');
  }
}
