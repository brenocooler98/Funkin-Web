import { HEIGHT, WIDTH } from '../../config.js';
import { Save } from '../../data/Save.js';
import { Assets, Paths } from '../../engine/Assets.js';
import { Camera } from '../../engine/Camera.js';
import { Conductor } from '../../engine/Conductor.js';
import { Ease } from '../../engine/Ease.js';
import { Input } from '../../engine/Input.js';
import { clamp, lerp } from '../../engine/MathUtil.js';
import { context, Sound, SoundEffects } from '../../engine/Sound.js';
import { Sprite } from '../../engine/Sprite.js';
import { Text } from '../../engine/Text.js';
import { drawTouchZones } from '../../engine/TouchZones.js';
import { TweenManager } from '../../engine/Tween.js';
import { NoteStyle } from '../../play/NoteStyle.js';
import { Strumline } from '../../play/Strumline.js';
import { BackButton } from '../BackButton.js';
import { MenuItem, MenuList } from './MenuList.js';
import { NumberItem } from './PreferenceItems.js';

const BPM = 100;
const BEAT = 60000 / BPM;
const SPACING = 120;
const TAPS = 30;
const LAST_BEAT = 124;
const ARROW = 'shared/images/latencyArrow.png';
const RECEPTOR = 'shared/images/latencyReceptor.png';

export class OffsetMenu {
  constructor(state) {
    this.state = state;
    this.camera = new Camera();
    this.tweens = new TweenManager();
    this.mode = null;
    this.phase = 0;
    this.enter = 0;
    this.slide = 0;
    this.scale = 1;
    this.arrows = [];
    this.differences = [];
    this.conductor = new Conductor();
    this.conductor.map([{ t: 0, bpm: BPM }]);
    this.lastTime = 0;
    this.leaving = false;
    this.title = new Text(WIDTH / 2, 150, '', 32, { align: 'center', border: '#000000', borderSize: 4 });
    this.count = new Text(WIDTH / 2, 600, '', 32, { align: 'center', border: '#000000', borderSize: 4 });
    this.receptor = Sprite.from(RECEPTOR).screenCenter();
    this.back = new BackButton(WIDTH - 230, HEIGHT - 200, 0.7);
    this.strumline = new Strumline(Assets.get('options:noteStyle'), true, [], 1, this.conductor, this.tweens);
    this.strumline.x = (WIDTH - this.strumline.width) / 2;
    this.items = new MenuList(this.camera);
    this.offsetItem = this.items.add(new NumberItem(0, 'Offset (Global)', '', {
      read: () => Save.options.offset,
      write: (value) => this.write(value),
      min: -1500,
      max: 1500,
      step: 1
    }));
    this.items.add(new MenuItem(0, 0, 'Reset Offset', () => this.write(0)));
    this.items.add(new MenuItem(0, 0, 'Offset Calibration', () => this.startCalibration()));
    this.items.add(new MenuItem(0, 0, 'Test', () => this.startTest()));
    this.music = new Sound(Assets.get(Paths.music('offsetsLoop')), { volume: 0, looped: true });
    this.drums = new Sound(Assets.get(Paths.music('offsetsLoop/drumsLoop')), { volume: 0, looped: true });
    const at = context.currentTime + 0.05;
    this.music.play(0, at);
    this.drums.play(0, at);
    this.tweens.tween(this.music, { volume: 1 }, 1);
    this.place();
  }

  static load() {
    return Promise.all([
      Assets.image(ARROW),
      Assets.image(RECEPTOR),
      Assets.sound(Paths.music('offsetsLoop')),
      Assets.sound(Paths.music('offsetsLoop/drumsLoop')),
      Assets.custom('options:noteStyle', () => NoteStyle.load('funkin'))
    ]);
  }

  write(value) {
    Save.options.offset = value;
    Save.flush();
  }

  get latency() {
    return clamp((context.outputLatency || context.baseLatency || 0) * 1000, 0, 400);
  }

  get beat() {
    return this.conductor.songPosition / BEAT;
  }

  average() {
    return this.differences.length ? this.differences.reduce((sum, value) => sum + value, 0) / this.differences.length : 0;
  }

  consistency() {
    if (!this.differences.length) return 0;
    const average = this.average();
    return Math.sqrt(this.differences.reduce((sum, value) => sum + (value - average) ** 2, 0) / this.differences.length);
  }

  begin(mode) {
    this.mode = mode;
    this.phase = 1;
    this.slide = 0;
    this.differences = [];
    this.arrows = [];
    this.items.enabled = false;
    this.clearStrumline();
    this.tweens.cancel(this.drums);
    this.tweens.tween(this.drums, { volume: 1 }, 1);
  }

  startCalibration() {
    this.begin('calibration');
    this.savedOffset = Save.options.offset;
    this.temporary = 0;
    this.applied = 0;
    this.previous = 0;
    this.blend = 1;
    this.arrowBeat = Math.floor(this.beat) + 4;
    this.title.text = Input.touch ? 'Tap to the beat!' : 'Press any key to the beat!';
    this.title.y = 100;
    this.count.text = 'Current Offset: 0ms';
  }

  startTest() {
    this.begin('test');
    this.arrowBeat = Math.floor(this.beat / 4) * 4 + 4;
    this.direction = 0;
    this.title.text = 'Hit the notes as they come in!';
    this.title.y = Save.options.downscroll ? HEIGHT - 425 : 350;
    Input.zones = true;
    Input.zoneFilter = (point) => this.back.overlaps(point);
  }

  stop(completed) {
    if (this.phase !== 1) return;
    this.phase = -1;
    this.back.enabled = false;
    Input.zones = false;
    Input.zoneFilter = null;
    if (completed) this.write(Math.trunc(this.temporary));
    SoundEffects.play(completed ? 'confirmMenu' : 'cancelMenu');
    this.tweens.cancel(this.drums);
    this.tweens.tween(this.drums, { volume: 0 }, 1);
  }

  clearStrumline() {
    this.strumline.clean();
    this.strumline.data = [];
  }

  updatePosition(elapsed) {
    const offset = this.mode === 'test' ? Save.options.offset : 0;
    const raw = this.music.time;
    const target = raw - this.latency + offset;
    if (raw < this.lastTime) {
      const shift = this.music.length / BEAT;
      for (const arrow of this.arrows) arrow.beat -= shift;
      this.arrowBeat = this.mode === 'calibration' ? this.arrowBeat - shift : 4;
      this.direction = 0;
      this.clearStrumline();
      this.conductor.songPosition = target;
    } else {
      const predicted = this.conductor.songPosition + elapsed * 1000;
      const drift = target - predicted;
      this.conductor.songPosition = Math.abs(drift) > 50 ? target : predicted + drift * (1 - Math.exp(-12 * elapsed));
    }
    this.lastTime = raw;
  }

  tap(time) {
    const beat = this.beat - clamp(performance.now() - time, 0, 100) / BEAT;
    const difference = (Math.round(beat) - beat) * BEAT;
    const closest = this.arrows.find((arrow) => Math.abs((arrow.beat - beat) * BEAT - this.temporary) <= 80);
    if (closest) this.arrows.splice(this.arrows.indexOf(closest), 1);
    if (this.consistency() > 40 && this.differences.length > 8) {
      this.title.text = 'Try to be a little more consistent with your timing!';
      this.differences = [];
      this.temporary = 0;
      this.applied = 0;
      this.previous = 0;
      return;
    }
    this.differences.push(difference);
    if (this.differences.length % 4 === 0) {
      this.previous = this.applied;
      this.temporary = Math.trunc(this.average());
      this.blend = 0;
    }
    if (this.differences.length >= TAPS) {
      this.title.text = 'Calibration complete!';
      this.stop(true);
      return;
    }
    const praise = Math.abs(difference - this.temporary) < 45 ? 'Great job' : 'Nice job';
    this.title.text = `${praise}${this.differences.length < 8 ? ', keep going!' : '!'}\n${this.differences.length}/${TAPS}`;
    this.scale = 0.75;
  }

  updateCalibration(elapsed) {
    this.blend = Math.min(1, this.blend + elapsed * 2);
    this.applied = lerp(this.previous, this.temporary, this.blend);
    this.count.text = `Current Offset: ${Math.trunc(this.applied)}ms`;
    while (this.beat >= this.arrowBeat - 1) {
      this.arrowBeat = this.arrowBeat - (this.arrowBeat % 2) + 2;
      if (this.differences.length >= 8) {
        const sprite = Sprite.from(ARROW);
        this.arrows.push({ beat: this.arrowBeat, sprite });
      }
    }
    for (const press of Input.presses) {
      if (press.point && this.back.overlaps(press.point)) continue;
      this.tap(press.time);
      if (this.phase !== 1) return;
    }
  }

  updateTest() {
    while (this.beat >= this.arrowBeat - 2 && this.beat < LAST_BEAT) {
      this.arrowBeat++;
      this.addNote(this.direction);
      if (this.arrowBeat % 8 === 0 && this.direction !== 2) this.addNote(2);
      this.direction = (this.direction + 1) % 4;
    }
    const now = performance.now();
    for (const input of Input.queue) {
      if (!input.down) {
        this.strumline.release(input.direction, input.key);
        continue;
      }
      this.strumline.press(input.direction, input.key);
      const note = this.strumline.hittable().find((entry) => entry.direction === input.direction);
      if (note) this.hit(note, Math.trunc(note.time - this.conductor.songPosition + clamp(now - input.time, 0, 100)));
      else this.strumline.receptors[input.direction].play('press');
    }
  }

  addNote(direction) {
    this.strumline.data.push({ time: this.arrowBeat * BEAT, direction, player: true, length: 0, kind: '' });
  }

  hit(note, difference) {
    this.differences.push(difference);
    this.strumline.hit(note);
    if (difference === 0) this.strumline.splash(note.direction);
    const verdict = difference === 0 ? 'Perfect!\n' : `${difference > 0 ? 'Early!' : 'Late!'}\n${difference}ms`;
    this.title.text = `${verdict}\nAvg: ${Math.trunc(this.average())}ms`;
  }

  updateArrows(elapsed) {
    const x = WIDTH / 2;
    const y = HEIGHT / 2;
    for (const arrow of this.arrows) {
      const time = arrow.beat * BEAT - (this.applied ?? 0);
      arrow.sprite.x = x - arrow.sprite.width / 2;
      arrow.sprite.y = y + (time - this.conductor.songPosition) * 0.9 - arrow.sprite.height / 2;
      if (this.phase !== 1 || time - this.conductor.songPosition < -180) arrow.sprite.alpha -= elapsed * 5;
    }
    this.arrows = this.arrows.filter((arrow) => arrow.sprite.alpha > 0);
  }

  updatePhase(elapsed) {
    this.enter = Math.min(1, this.enter + elapsed / 2);
    this.scale = Math.min(1, this.scale + elapsed / 2);
    if (this.phase === 1) {
      this.slide = Math.min(1, this.slide + elapsed / 2);
    } else if (this.phase === -1) {
      this.slide -= elapsed / 3;
      if (this.slide <= 0) {
        this.slide = 0;
        this.phase = 0;
        this.mode = null;
        this.back.enabled = true;
        this.items.enabled = true;
      }
    }
  }

  place() {
    const x = lerp(0, WIDTH, Ease.cubeInOut(this.slide));
    const y = lerp(-480, 100, Ease.cubeInOut(this.enter));
    this.items.items.forEach((item, index) => {
      item.y = y + SPACING * index + 30;
      if (item === this.offsetItem) {
        const { valueText } = item;
        valueText.x = x + WIDTH / 2 - (valueText.width + item.width + 20) / 2;
        valueText.y = item.y;
        item.x = valueText.x + valueText.width + 20;
      } else {
        item.x = x + WIDTH / 2 - item.width / 2;
      }
    });
    const alpha = Ease.cubeInOut(this.slide);
    this.title.alpha = alpha;
    this.count.alpha = this.mode === 'calibration' ? alpha : 0;
    this.receptor.alpha = this.count.alpha;
    this.receptor.setScale(alpha * this.scale);
    this.back.y = this.mode === 'test' ? lerp(HEIGHT - 200, 50, alpha) : HEIGHT - 200;
  }

  async leave() {
    if (this.leaving) return;
    this.leaving = true;
    this.items.enabled = false;
    this.tweens.tween(this.music, { volume: 0 }, 0.5, {
      onComplete: () => {
        this.state.restoreMusic();
        this.state.openPage('main');
      }
    });
  }

  update(elapsed) {
    this.tweens.update(elapsed);
    this.updatePosition(elapsed);
    this.back.update(elapsed);
    const exit = () => (this.phase === 1 ? this.stop(false) : this.leave());
    if (!this.leaving && !this.items.busy && this.phase !== -1) {
      if (Input.justPressed('back')) {
        if (this.phase === 0) SoundEffects.play('cancelMenu');
        exit();
      } else {
        this.back.handle(exit);
      }
    }
    if (this.phase === 1 && this.mode === 'calibration') this.updateCalibration(elapsed);
    else if (this.phase === 1) this.updateTest();
    this.updateArrows(elapsed);
    this.strumline.update(elapsed);
    for (const note of this.strumline.notes) if (note.missed) note.handled = true;
    this.offsetItem.enabled = this.items.enabled;
    this.items.update(elapsed);
    this.updatePhase(elapsed);
    this.place();
  }

  draw(renderer) {
    renderer.fill(0x000000, 0.5 * Ease.cubeInOut(this.enter));
    if (this.mode === 'test') {
      const alpha = Ease.cubeInOut(this.slide);
      drawTouchZones(renderer, this.camera.matrix, alpha);
      renderer.pushLayer();
      this.strumline.draw(renderer, this.camera);
      renderer.popLayer('source-over', alpha);
    }
    this.receptor.draw(renderer, this.camera);
    for (const arrow of this.arrows) arrow.sprite.draw(renderer, this.camera);
    this.title.draw(renderer, this.camera);
    this.count.draw(renderer, this.camera);
    this.items.draw(renderer);
    this.back.draw(renderer, this.camera);
  }

  destroy() {
    Input.zones = false;
    Input.zoneFilter = null;
    this.tweens.clear();
    this.music.destroy();
    this.drums.destroy();
  }
}
