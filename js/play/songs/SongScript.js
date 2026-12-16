export class SongScript {
  constructor(play) {
    this.play = play;
  }

  async load() {}

  start() {}

  accepts() {
    return true;
  }

  missDamage() {
    return null;
  }

  noteEvent() {}

  beatHit() {}

  draw() {}
}
