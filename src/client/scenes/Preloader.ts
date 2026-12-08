import { Scene } from 'phaser';
import { fitCamera } from './scaleHelper';

export class Preloader extends Scene {
  constructor() {
    super('Preloader');
  }

  init() {
    fitCamera(this);

    //  We loaded this image in our Boot Scene, so we can display it here
    this.add.image(400, 260, 'background');

    //  A simple progress bar. This is the outline of the bar.
    this.add.rectangle(400, 260, 320, 28).setStrokeStyle(1, 0xffffff);

    //  This is the progress bar itself. It will increase in size from the left based on the % of progress.
    const bar = this.add.rectangle(400 - 156, 260, 4, 24, 0xffffff);

    //  Use the 'progress' event emitted by the LoaderPlugin to update the loading bar
    this.load.on('progress', (progress: number) => {
      //  Update the progress bar (our bar is 312px wide, so 100% = 312px)
      bar.width = 4 + 308 * progress;
    });
  }

  preload() {
    //  Load the assets for the game - Replace with your own assets
    this.load.setPath('../assets');

    this.load.image('logo', 'logo.png');
  }

  create() {
    this.scene.start('MainMenu');
  }
}
