import { HEIGHT, WIDTH } from '../config.js';
import { Registry } from '../data/Registry.js';
import { Save } from '../data/Save.js';
import { Assets, Paths } from '../engine/Assets.js';
import { Camera } from '../engine/Camera.js';
import { Conductor } from '../engine/Conductor.js';
import { Ease, stepped } from '../engine/Ease.js';
import { Frames } from '../engine/Frames.js';
import { Game } from '../engine/Game.js';
import { Haptics } from '../engine/Haptics.js';
import { Input } from '../engine/Input.js';
import { clamp, formatScore, lerp, randomFloat, randomInt } from '../engine/MathUtil.js';
import { multiply } from '../engine/Matrix.js';
import { context, Music, Sound, SoundEffects } from '../engine/Sound.js';
import { Group, Sprite, imagesOf } from '../engine/Sprite.js';
import { State } from '../engine/State.js';
import { Stickers } from '../engine/Stickers.js';
import { BitmapText } from '../engine/BitmapText.js';
import { drawTouchZones } from '../engine/TouchZones.js';
import { loadCharacter } from './characters/index.js';
import { createCutscenes } from './cutscenes/index.js';
import { deathStyle } from './Deaths.js';
import { GameOver } from './GameOver.js';
import { HealthIcon } from './HealthIcon.js';
import { NoteStyle } from './NoteStyle.js';
import { PauseMenu } from './PauseMenu.js';
import { PopUps } from './PopUps.js';
import { combineTallies, completionOf, DROP_THRESHOLD, emptyTallies, HEALTH, HEALTH_MAX, judgeNote, rankOf, SCORE, scoreNote } from './Scoring.js';
import { SongEvents } from './SongEvents.js';
import { createSongScript } from './songs/index.js';
import { Stage } from './Stage.js';
import { Strumline, usesArrows } from './Strumline.js';

const DRIFT_THRESHOLD = 65;
const SCORE_FONT = 'fonts/vcr-bmp';

export class PlayState extends State {
  constructor(params) {
    super();
    this.params = params;
    this.song = params.song;
    this.difficulty = params.difficulty;
    this.variation = this.song.variationOf(this.difficulty);
    this.metadata = this.song.metadata[this.variation];
    this.hud = new Camera();
    this.hudGroup = new Group();
    this.conductor = new Conductor();
    this.conductor.map(this.metadata.timeChanges);
    this.conductor.onStep = (step) => this.stepHit(step);
    this.conductor.onBeat = (beat) => this.beatHit(beat);
    this.deathOverride = null;
    this.songScript = createSongScript(this);
    this.cutscenes = createCutscenes(this);
    this.cutscene = null;
    this.hudAlpha = 1;
    this.opponentDead = false;
    this.deaths = 0;
    this.paused = false;
    this.ended = false;
    this.sounds = new Set();
    this.practice = Save.options.practice;
    this.practiceUsed = this.practice;
  }

  get botplay() {
    return Save.options.botplay;
  }

  async load(loader) {
    Assets.purge();
    Music.stop();
    const data = this.metadata.playData;
    const pack = data.stickerPack ?? (await Registry.playerOf(data.characters.player))?.data.stickerPack;
    const { player, girlfriend, opponent, playerVocals, opponentVocals } = data.characters;
    const jobs = [
      this.song.chart(this.variation, this.difficulty).then((chart) => (this.chart = chart)),
      NoteStyle.load(data.noteStyle).then((style) => (this.style = style)),
      Stage.load(data.stage, this).then((stage) => (this.stage = stage)),
      loadCharacter(player, this).then((character) => (this.bf = character)),
      girlfriend ? loadCharacter(girlfriend, this).then((character) => (this.gf = character)) : null,
      opponent ? loadCharacter(opponent, this).then((character) => (this.dad = character)) : null,
      Assets.sound(this.song.instrumental(this.variation)).then((buffer) => (this.instrumental = new Sound(buffer))),
      ...this.song.voices(this.variation, playerVocals, player).map((path) => Assets.sound(path).then((buffer) => (this.playerVoice = new Sound(buffer)))),
      ...this.song.voices(this.variation, opponentVocals, opponent).map((path) => Assets.sound(path).then((buffer) => (this.opponentVoice = new Sound(buffer)))),
      Assets.image(Paths.image('healthBar')),
      Frames.sparrow(Paths.image('pauseButton')),
      SoundEffects.preload(['missnote1', 'missnote2', 'missnote3']),
      GameOver.load(deathStyle(this)),
      this.songScript.load(),
      BitmapText.load(SCORE_FONT),
      ...Object.values(this.cutscenes).map((cutscene) => cutscene?.prepare().catch(() => {})),
      Stickers.load(pack).catch(() => {})
    ].filter(Boolean);
    let done = 0;
    for (const job of jobs) {
      job.then(() => {
        done++;
        if (loader) loader.progress = done / (jobs.length + 2);
      }, () => {});
    }
    await Promise.all(jobs);
    await Promise.all([this.bf, this.dad].filter(Boolean).map((character) => HealthIcon.load(character.iconData)));
    await Promise.all(this.chart.events.filter((event) => event.kind === 'SetHealthIcon').map((event) => HealthIcon.load({ id: event.value.id })));
    if (loader) loader.progress = 1;
  }

  create() {
    this.chart.notes.forEach((note, index) => (note.id = index));
    if (this.gf) this.stage.addCharacter(this.gf, 'gf');
    this.stage.addCharacter(this.bf, 'bf');
    this.bf.isHolding = () => this.player?.isAnyHeld ?? false;
    this.followPoint = { x: 0, y: 0 };
    if (this.dad) {
      this.stage.addCharacter(this.dad, 'dad');
      Object.assign(this.followPoint, this.dad.focus);
    }
    this.buildHud();
    this.popups = new PopUps(this.style, this.conductor, this.tweens);
    this.countdowns = new Group();
    this.buildStrumlines();
    this.resetValues();
    Input.zones = true;
    this.startIntro();
    Input.zoneFilter = (point) => this.pauseButton.overlaps(point);
    this.onBlur = () => Save.options.autoPause && this.pause();
    this.onVisibility = () => document.hidden && this.pause();
    addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  buildHud() {
    this.arrows = usesArrows();
    const downscroll = this.arrows || Save.options.downscroll;
    this.bar = Sprite.from(Paths.image('healthBar'), 0, downscroll ? HEIGHT * 0.1 : HEIGHT * 0.9).screenCenter('X');
    this.fill = { x: this.bar.x + 4, y: this.bar.y + 4, width: Math.trunc(this.bar.width - 8), height: Math.trunc(this.bar.height - 8) };
    this.scoreText = new BitmapText(this.bar.x + this.bar.width - 190, this.bar.y + 30, SCORE_FONT, -1);
    this.iconPlayer = new HealthIcon(this.bf.iconData, true);
    this.iconOpponent = this.dad ? new HealthIcon(this.dad.iconData, false) : null;
    this.pauseButton = new Sprite();
    this.pauseButton.setSheet(Assets.get(`frames:${Paths.image('pauseButton')}`));
    this.pauseButton.animation.addByIndices('idle', 'pause', [0]);
    this.pauseButton.animation.play('idle');
    this.pauseButton.setScale(0.8);
    this.pauseButton.updateHitbox();
    this.pauseButton.x = WIDTH - this.pauseButton.width - 35;
    this.pauseButton.y = 35;
  }

  buildStrumlines() {
    const { notes, scrollSpeed } = this.chart;
    this.player = new Strumline(this.style, true, notes.filter((note) => note.player), scrollSpeed, this.conductor, this.tweens, this.arrows);
    this.opponent = new Strumline(this.style, false, notes.filter((note) => !note.player), scrollSpeed, this.conductor, this.tweens, this.arrows);
  }

  resetValues() {
    this.health = HEALTH_MAX / 2;
    this.healthLerp = this.health;
    this.score = 0;
    this.tallies = emptyTallies();
    this.tallies.total = this.chart.notes.filter((note) => note.player && note.kind !== 'non_scoreable').length;
    this.bopIntensity = 1.015;
    this.hudBopIntensity = 0.03;
    this.bopRate = 4;
    this.bopOffset = 0;
    this.bopMultiplier = 1;
    this.cameraZoom = this.stage.zoom;
    this.hud.zoom = 1;
    this.camera.zoom = this.cameraZoom;
    this.stage.script.cameraStart(this.followPoint);
    this.camera.follow(this.followPoint);
    this.camera.focusOn(this.followPoint);
    this.starting = true;
    this.ended = false;
    this.countdownStep = -1;
    this.playerVolume = 1;
    this.hudHidden = false;
    this.hudAlpha = 1;
    this.songScript.start();
    Input.zoneAreas = this.arrows ? this.player.touchAreas : null;
    this.stage.script.start();
    for (const event of this.chart.events) event.done = false;
  }

  loadSounds(keys, level) {
    return SoundEffects.preload(keys, level);
  }

  get images() {
    return imagesOf(this.stage.members);
  }

  get cast() {
    return Object.values(this.stage.characters);
  }

  broadcast(type, note, rating = null, change = 0) {
    const event = { type, note, rating, lethal: this.health + change <= 0 };
    for (const receiver of [this.songScript, this.stage.script, ...this.cast]) receiver.noteEvent(event);
  }

  get singers() {
    return this.stage.script.singers() ?? [this.bf];
  }

  startIntro() {
    const { intro } = this.cutscenes;
    if (!intro?.ready) {
      this.startCountdown();
      return;
    }
    this.playCutscene(intro, () => {
      this.cutscene = null;
      Input.flush();
      if (intro.failed) {
        this.cutscene = intro;
        this.finishSong();
        return;
      }
      Input.zones = true;
      this.startCountdown();
    });
  }

  playCutscene(cutscene, onEnd) {
    this.cutscene = cutscene;
    cutscene.onEnd = onEnd;
    Input.zones = false;
    cutscene.start();
  }

  placeIcons() {
    this.iconPlayer.place(this.fill, this.healthLerp);
    this.iconOpponent?.place(this.fill, this.healthLerp);
  }

  updateCutscene(elapsed) {
    const { cutscene } = this;
    this.placeIcons();
    if (!cutscene.done) {
      const paused = Input.tapped(this.pauseButton);
      if (cutscene.advance && !paused && (Input.justPressed('accept') || Input.taps.length)) cutscene.advance();
      else if (paused || Input.justPressed('pause')) {
        this.pause();
        return;
      }
      cutscene.update(elapsed);
    }
    this.tweens.update(elapsed);
    this.stage.update(elapsed);
    this.camera.zoom = this.cameraZoom;
    this.camera.update(elapsed);
  }

  startCountdown() {
    this.conductor.songPosition = this.conductor.beatLength * -5;
    this.conductor.currentStep = -20;
    this.conductor.currentBeat = -5;
    this.countdownActive = true;
  }

  updateCountdown() {
    const step = Math.floor(this.conductor.songPosition / this.conductor.beatLength) + 4;
    if (step <= this.countdownStep || step > 3 || step < 0) return;
    this.countdownStep = step;
    const { sprite, sound, offsets } = this.style.countdown(step);
    this.playSound(sound, 0.6);
    if (!sprite) return;
    sprite.screenCenter();
    sprite.x += offsets[0];
    sprite.y += offsets[1];
    this.countdowns.add(sprite);
    this.tweens.tween(sprite, { alpha: 0 }, this.conductor.beatLength / 1000, {
      ease: this.style.isPixel ? stepped(8) : Ease.cubeInOut,
      onComplete: () => this.countdowns.remove(sprite)
    });
  }

  playSound(key, volume = 1, level = null) {
    const sound = SoundEffects.play(key, volume, level);
    if (!sound) return null;
    this.sounds.add(sound);
    sound.onComplete = () => {
      this.sounds.delete(sound);
      sound.destroy();
    };
    return sound;
  }

  get tracks() {
    return [this.instrumental, this.playerVoice, this.opponentVoice].filter(Boolean);
  }

  startTracks(position) {
    const at = context.currentTime + 0.03;
    for (const track of this.tracks) {
      if (position < track.length) track.play(Math.max(0, position), at);
    }
    this.instrumental.onComplete = () => this.endSong();
  }

  startSong() {
    this.starting = false;
    this.countdownActive = false;
    this.startTracks(0);
    for (const character of this.cast) character.songStart();
    if (this.playerVoice) this.playerVoice.volume = 1;
    if (this.opponentVoice && this.opponentDead) this.opponentVoice.volume = 0;
  }

  get audioLatency() {
    return clamp((context.outputLatency || context.baseLatency || 0) * 1000, 0, 400);
  }

  updatePosition(elapsed) {
    if (this.starting) {
      const next = this.conductor.songPosition + elapsed * 1000;
      this.conductor.update(next);
      if (this.countdownActive) this.updateCountdown();
      if (next >= 0) this.startSong();
      return;
    }
    const target = this.instrumental.time - this.audioLatency + Save.options.offset;
    const predicted = this.conductor.songPosition + elapsed * 1000;
    const drift = target - predicted;
    const next = Math.abs(drift) > DRIFT_THRESHOLD ? target : predicted + drift * (1 - Math.exp(-12 * elapsed));
    this.conductor.update(Math.abs(drift) > DRIFT_THRESHOLD ? next : Math.max(this.conductor.songPosition, next));
  }

  update(elapsed) {
    if (this.paused) {
      this.camera.update(0);
      return;
    }
    if (this.cutscene) {
      this.updateCutscene(elapsed);
      return;
    }
    if (this.ended) {
      this.tweens.update(elapsed);
      this.stage.update(elapsed);
      this.camera.update(elapsed);
      return;
    }
    this.updatePosition(elapsed);
    if (this.ended) return;
    this.processEvents();
    this.processInput();
    this.player.autoplay = this.botplay;
    this.player.update(elapsed);
    this.opponent.update(elapsed);
    this.processNotes(elapsed);
    this.tweens.update(elapsed);
    this.stage.update(elapsed);
    for (const character of Object.values(this.stage.characters)) character.updateSinging(elapsed, this.conductor);
    this.popups.update(elapsed);
    this.health = clamp(this.health, 0, HEALTH_MAX);
    const ratio = 1 - 0.85 ** (elapsed * 60);
    this.healthLerp = this.botplay ? HEALTH_MAX : lerp(this.healthLerp, this.health, ratio);
    this.placeIcons();
    const decay = 0.95 ** (elapsed * 60);
    this.bopMultiplier = lerp(1, this.bopMultiplier, decay);
    this.hud.zoom = lerp(1, this.hud.zoom, decay);
    this.camera.zoom = this.cameraZoom * this.bopMultiplier;
    this.camera.update(elapsed);
    this.scoreText.text = this.botplay ? 'Bot Play Enabled' : `Score: ${formatScore(this.score)}`;
    if (Input.justPressed('reset') && !this.botplay) this.health = 0;
    if (this.health <= 0 && !this.practice && !this.botplay) {
      this.die();
      return;
    }
    if (Input.justPressed('pause') || Input.tapped(this.pauseButton)) this.pause();
  }

  stepHit(step) {
    if (!this.player) return;
    this.iconPlayer.stepHit(step, this.conductor, this.tweens);
    this.iconOpponent?.stepHit(step, this.conductor, this.tweens);
    this.stage.stepHit(step);
    if (step < 0 || !Save.options.zoomCamera || this.bopRate <= 0 || this.hud.zoom >= 1.35) return;
    if ((step + this.bopOffset * 4) % (this.bopRate * 4) !== 0) return;
    this.bopMultiplier = this.bopIntensity;
    this.hud.zoom += this.hudBopIntensity;
  }

  beatHit(beat) {
    if (beat < 0) return;
    this.stage?.beatHit(beat);
    this.songScript.beatHit(beat);
  }

  processEvents() {
    for (const event of this.chart.events) {
      if (event.time > this.conductor.songPosition) break;
      if (event.done) continue;
      event.done = true;
      SongEvents[event.kind]?.(this, event);
      this.stage.script.songEvent(event);
      for (const character of this.cast) character.songEvent(event);
    }
  }

  processInput() {
    const now = performance.now();
    for (const input of Input.queue) {
      if (this.botplay) continue;
      if (!input.down) {
        this.player.release(input.direction, input.key);
        continue;
      }
      this.player.press(input.direction, input.key);
      for (const singer of this.singers) singer.holdTimer = 0;
      const candidates = this.player.hittable();
      const note = candidates.find((entry) => entry.direction === input.direction && this.songScript.accepts(entry));
      if (note) {
        this.hitNote(note, this.conductor.songPosition - note.time - clamp(now - input.time, 0, 100));
      } else {
        if (!Save.options.ghostTapping) this.ghostMiss(input.direction);
        this.player.receptors[input.direction].play('press');
      }
    }
  }

  hitNote(note, difference) {
    const rating = judgeNote(difference);
    Haptics.note();
    const breaks = rating === 'bad' || rating === 'shit';
    for (const singer of this.singers) singer.noteHit(note);
    this.broadcast('hit', note, rating);
    this.player.hit(note, !breaks);
    if (rating === 'sick') this.player.splash(note.direction);
    if (note.hold) this.player.cover(note.hold);
    this.setPlayerVolume(1);
    if (note.kind === 'non_scoreable') return;
    this.tallies.hit++;
    this.tallies[rating]++;
    this.applyScore(scoreNote(difference), HEALTH[rating], breaks);
    this.popups.rating(rating);
    if (this.tallies.combo >= 10) this.popups.combo(this.tallies.combo);
    if (this.gf && !breaks) this.gf.comboReached(this.tallies.combo);
  }

  applyScore(score, health, breaks) {
    this.health += health;
    this.score += score;
    if (breaks) {
      if (this.tallies.combo >= 10) {
        this.popups.combo(0);
        this.gf?.comboDropped(this.tallies.combo);
      }
      this.tallies.combo = 0;
      return;
    }
    this.tallies.combo++;
    this.tallies.maxCombo = Math.max(this.tallies.maxCombo, this.tallies.combo);
  }

  setPlayerVolume(volume) {
    if (this.playerVoice) this.playerVoice.volume = volume;
  }

  missSound(min, max) {
    this.setPlayerVolume(0);
    this.playSound(`missnote${randomInt(1, 3)}`, randomFloat(min, max));
  }

  ghostMiss(direction) {
    this.broadcast('ghost', null, null, HEALTH.ghost);
    this.health += HEALTH.ghost;
    this.score += SCORE.ghost;
    for (const singer of this.singers) singer.sing(direction, true);
    this.missSound(0.1, 0.2);
  }

  processNotes(elapsed) {
    const position = this.conductor.songPosition;
    for (const note of this.opponent.notes) {
      if (note.hit || note.time > position) continue;
      if (!this.opponentDead) this.dad?.noteHit(note);
      this.broadcast('hit', note, 'sick');
      this.opponent.hit(note);
      if (note.hold) this.opponent.cover(note.hold);
    }
    for (const hold of this.opponent.holds) {
      if (hold.hit && !hold.missed && hold.length > 0 && this.dad?.isSinging) this.dad.holdTimer = 0;
    }
    for (const note of this.player.notes) {
      if (this.botplay && !note.hit && note.time <= position) {
        for (const singer of this.singers) singer.noteHit(note);
        this.broadcast('hit', note, 'sick');
        this.player.hit(note);
        this.setPlayerVolume(1);
        if (note.hold) this.player.cover(note.hold);
        continue;
      }
      if (!note.missed || note.handled) continue;
      note.handled = true;
      if (note.kind === 'non_scoreable') continue;
      const damage = this.songScript.missDamage(note) ?? HEALTH.miss;
      for (const singer of this.singers) singer.miss(note);
      this.broadcast('miss', note, null, damage);
      this.tallies.missed++;
      this.applyScore(SCORE.miss, damage, true);
      this.missSound(0.5, 0.6);
    }
    for (const hold of this.player.holds) {
      if (hold.hit && !hold.missed && hold.length > 0) {
        if (this.botplay) {
          for (const singer of this.singers) if (singer.isSinging) singer.holdTimer = 0;
        } else {
          this.health += HEALTH.holdPerSecond * elapsed;
          this.score += SCORE.holdPerSecond * elapsed;
        }
      }
      if (!hold.missed || hold.handled) continue;
      hold.handled = true;
      if (!hold.hit || this.botplay || hold.length <= DROP_THRESHOLD) continue;
      this.score += (SCORE.dropPerSecond * hold.length) / 1000;
      this.health += HEALTH.miss;
      if (this.tallies.combo >= 10) this.popups.combo(0);
      this.tallies.combo = 0;
      for (const singer of this.singers) singer.sing(hold.direction, true);
      this.missSound(0.5, 0.6);
    }
  }

  haltAudio() {
    for (const track of this.tracks) track.pause();
    for (const sound of this.sounds) sound.pause();
  }

  pause() {
    if (this.paused || (this.ended && !this.cutscene) || this.cutscene?.done || this.substate || Game.state !== this) return;
    this.paused = true;
    this.haltAudio();
    this.cutscene?.pause();
    Input.zones = false;
    Input.releaseAll();
    this.openSubstate(new PauseMenu(this));
  }

  resume() {
    this.closeSubstate();
    this.paused = false;
    Input.zones = !this.cutscene;
    Input.flush();
    for (const set of [...this.player.held]) set.clear();
    if (!this.starting && !this.cutscene) this.startTracks(this.instrumental.offset);
    for (const sound of this.sounds) if (sound.offset > 0) sound.play(sound.offset);
    this.cutscene?.resume();
  }

  die() {
    this.deaths++;
    this.paused = true;
    this.haltAudio();
    Input.zones = false;
    Input.releaseAll();
    this.stage.script.died();
    this.openSubstate(new GameOver(this));
  }

  restart() {
    this.closeSubstate();
    for (const track of this.tracks) {
      track.onComplete = null;
      track.stop();
    }
    for (const sound of this.sounds) sound.destroy();
    this.sounds.clear();
    this.tweens.clear();
    this.popups.clear();
    this.countdowns.clear();
    this.hudGroup.clear();
    const types = { gf: this.gf, bf: this.bf, dad: this.dad };
    for (const [type, character] of Object.entries(types)) {
      if (character) this.stage.addCharacter(character, type);
    }
    this.stage.script.reset();
    Object.assign(this.followPoint, (this.dad ?? this.bf).focus);
    this.iconPlayer.configure(this.bf.iconData);
    if (this.dad) this.iconOpponent.configure(this.dad.iconData);
    this.buildStrumlines();
    this.camera.clearCover();
    this.resetValues();
    this.paused = false;
    this.startCountdown();
    this.player.vwooshIn();
    this.opponent.vwooshIn();
    Input.flush();
    Input.zones = true;
  }

  async changeDifficulty(difficulty) {
    const { PlayLauncher } = await import('./PlayLauncher.js');
    PlayLauncher.launch({ ...this.params, difficulty });
  }

  async exit() {
    const { PlayLauncher } = await import('./PlayLauncher.js');
    PlayLauncher.leave(this.params);
  }

  endSong() {
    if (this.ended || this.paused) return;
    this.ended = true;
    Input.zones = false;
    const { outro } = this.cutscenes;
    if (outro?.ready) this.playCutscene(outro, () => this.finishSong());
    else this.finishSong();
  }

  async finishSong() {
    const { PlayLauncher } = await import('./PlayLauncher.js');
    const valid = !this.botplay && !this.practiceUsed;
    const result = { score: Math.trunc(this.score), tallies: this.tallies, completion: completionOf(this.tallies), rank: rankOf(this.tallies), valid, newHighscore: false };
    if (valid) result.newHighscore = Save.setSong(this.song.id, this.song.saveKey(this.difficulty), result);
    const story = this.params.story;
    if (!story) {
      PlayLauncher.results({ ...this.params, result, title: `${this.metadata.songName} by ${this.metadata.artist}` });
      return;
    }
    story.score += result.score;
    story.valid &&= valid;
    story.tallies = combineTallies(story.tallies, this.tallies);
    const next = story.songs[story.index + 1];
    if (next) {
      PlayLauncher.launch({ ...this.params, song: await Registry.loadSong(next), story: { ...story, index: story.index + 1 } });
      return;
    }
    const total = { score: story.score, tallies: story.tallies, completion: completionOf(story.tallies), rank: rankOf(story.tallies), valid: story.valid, newHighscore: false };
    if (story.valid) total.newHighscore = Save.setLevel(story.level, this.difficulty, story.score);
    PlayLauncher.results({ ...this.params, result: total, title: story.name });
  }

  draw(renderer) {
    this.stage.draw(renderer, this.camera);
    if (!this.hudHidden) this.drawFadedHud(renderer);
    this.camera.drawCover(renderer);
    this.songScript.draw(renderer);
    if (!this.cutscene) return;
    this.cutscene.draw(renderer);
    if (!this.paused && !this.cutscene.done) this.drawPauseButton(renderer);
  }

  drawFadedHud(renderer) {
    if (this.hudAlpha >= 1) {
      this.drawHud(renderer, this.hud);
      return;
    }
    if (this.hudAlpha <= 0) return;
    renderer.pushLayer();
    this.drawHud(renderer, this.hud);
    renderer.popLayer('source-over', this.hudAlpha);
  }

  drawPauseButton(renderer) {
    if (Input.touch && !Save.options.invisiblePause) this.pauseButton.draw(renderer, this.hud);
  }

  drawHud(renderer, hud) {
    if (!this.arrows && !this.paused && !this.cutscene && !Save.options.invisibleHitbox) drawTouchZones(renderer, hud.matrix);
    this.countdowns.draw(renderer, hud);
    this.bar.draw(renderer, hud);
    const { x, y, width, height } = this.fill;
    const split = width * (1 - this.healthLerp / HEALTH_MAX);
    renderer.rect(multiply(hud.matrix, [1, 0, 0, 1, x, y]), width, height, 0xff0000);
    renderer.rect(multiply(hud.matrix, [1, 0, 0, 1, x + split, y]), width - split, height, 0x66ff33);
    this.scoreText.draw(renderer, hud);
    this.iconPlayer.draw(renderer, hud);
    this.iconOpponent?.draw(renderer, hud);
    this.popups.draw(renderer, hud);
    this.opponent.draw(renderer, hud);
    this.player.draw(renderer, hud);
    if (!this.paused && !this.cutscene) this.drawPauseButton(renderer);
  }

  destroy() {
    super.destroy();
    for (const cutscene of Object.values(this.cutscenes)) cutscene?.destroy();
    removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibility);
    Input.zones = false;
    Input.zoneFilter = null;
    Input.zoneAreas = null;
    for (const track of this.tracks) track.destroy();
    for (const sound of this.sounds) sound.destroy();
    this.sounds.clear();
    this.stage?.script.destroy();
  }
}
