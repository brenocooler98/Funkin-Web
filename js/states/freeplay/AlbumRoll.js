import { WIDTH } from '../../config.js';
import { AnimateAtlas } from '../../engine/AnimateAtlas.js';
import { Assets, Paths } from '../../engine/Assets.js';
import { Frames } from '../../engine/Frames.js';
import { Sprite } from '../../engine/Sprite.js';
import { DifficultyStars } from './DifficultyStars.js';
import { ROOT } from './shared.js';

const ATLAS = `${ROOT}albumRoll/freeplayAlbum`;
const ART_SYMBOL = 'album art placeholder';
const TITLE_DELAY = 0.75;

const dataPath = (id) => Paths.data(`ui/freeplay/albums/${id}.json`);

export class AlbumRoll {
  constructor(tweens) {
    this.tweens = tweens;
    this.id = undefined;
    this.visible = false;
    this.revealed = false;
    this.shift = { x: 0 };
    this.art = new Sprite(WIDTH - 360, 220);
    this.art.setAtlas(Assets.get(`atlas:${ATLAS}`));
    for (const name of ['intro', 'switch', 'idle']) this.art.animation.addFromAtlas(name, name, { looped: name === 'idle' });
    this.art.animation.onFinish = () => this.art.animation.play('idle', true);
    this.art.visible = false;
    this.title = null;
    this.stars = new DifficultyStars(WIDTH - 330, 209);
  }

  static load(ids) {
    return Promise.all([
      AnimateAtlas.load(ATLAS, true),
      DifficultyStars.load(),
      ...ids.map(async (id) => {
        const path = dataPath(id);
        if (!Assets.exists(path)) return;
        const data = await Assets.json(path, true);
        await Promise.all([Assets.image(Paths.image(data.albumArtAsset), true), Frames.sparrow(Paths.image(data.albumTitleAsset), true)]);
      })
    ]);
  }

  setAlbum(id) {
    if (this.id === id) return false;
    this.id = id;
    const data = id && Assets.get(`json:${dataPath(id)}`);
    this.visible = Boolean(data);
    if (!data) return false;
    this.art.atlas.replaceSymbol(ART_SYMBOL, Assets.get(Paths.image(data.albumArtAsset)));
    const [offsetX, offsetY] = data.albumTitleOffsets ?? [0, 0];
    this.title = new Sprite(WIDTH - 355 + offsetX, 500 + offsetY);
    this.title.setSheet(Assets.get(`frames:${Paths.image(data.albumTitleAsset)}`));
    this.title.animation.addByPrefix('idle', 'idle0', { looped: true });
    this.title.animation.addByPrefix('switch', 'switch0');
    const { animation } = this.title;
    animation.onFinish = () => animation.play('idle');
    animation.play('idle');
    return true;
  }

  playIntro() {
    this.art.visible = true;
    this.art.animation.play('intro', true);
    this.tweens.timer(TITLE_DELAY, () => {
      this.revealed = true;
      this.stars.show();
      this.title?.animation.play('switch', true);
    });
  }

  skipIntro() {
    this.art.visible = true;
    this.art.animation.play('switch', true);
    this.title?.animation.play('switch', true);
  }

  showAll() {
    this.revealed = true;
    this.skipIntro();
    this.stars.show();
  }

  update(elapsed) {
    this.art.update(elapsed);
    this.title?.update(elapsed);
    this.stars.update(elapsed);
  }

  draw(renderer, camera) {
    if (!this.visible) return;
    const shift = this.shift.x;
    this.art.x = WIDTH - 360 + shift;
    this.art.draw(renderer, camera);
    this.stars.draw(renderer, camera, shift);
    if (!this.revealed || !this.title) return;
    const { x } = this.title;
    this.title.x = x + shift;
    this.title.draw(renderer, camera);
    this.title.x = x;
  }
}
