import { WIDTH, HEIGHT } from '../config.js';
import { findEase } from '../engine/Ease.js';

const read = (event, key, fallback) => (event.value && typeof event.value === 'object' ? (event.value[key] ?? fallback) : fallback);

const seconds = (play, event) => (play.conductor.stepLength * read(event, 'duration', 4)) / 1000;

export const SongEvents = {
  FocusCamera(play, event) {
    const value = typeof event.value === 'object' ? (event.value?.char ?? 0) : event.value;
    const character = [play.stage.characters.bf, play.stage.characters.dad, play.stage.characters.gf][Number(value)];
    if (Number(value) >= 0 && !character) return;
    const target = { x: Number(read(event, 'x', 0)) + (character?.focus.x ?? 0), y: Number(read(event, 'y', 0)) + (character?.focus.y ?? 0) };
    const ease = read(event, 'ease', 'CLASSIC');
    play.followTween?.cancel();
    play.followPoint.x = target.x;
    play.followPoint.y = target.y;
    if (ease === 'CLASSIC') {
      play.camera.follow(play.followPoint);
      return;
    }
    if (ease === 'INSTANT') {
      play.camera.follow(play.followPoint);
      play.camera.focusOn(play.followPoint);
      return;
    }
    const easing = findEase(ease, read(event, 'easeDir', 'In'));
    if (!easing) return;
    play.camera.target = null;
    play.followTween = play.tweens.tween(play.camera.scroll, { x: target.x - WIDTH / 2, y: target.y - HEIGHT / 2 }, seconds(play, event), {
      ease: easing,
      onComplete: () => play.camera.follow(play.followPoint)
    });
  },

  ZoomCamera(play, event) {
    const value = typeof event.value === 'number' ? event.value : read(event, 'zoom', 1);
    const zoom = value * (read(event, 'mode', 'direct') === 'direct' ? 1 : play.stage.zoom);
    const ease = read(event, 'ease', 'linear');
    play.zoomTween?.cancel();
    if (ease === 'INSTANT') {
      play.cameraZoom = zoom;
      return;
    }
    const easing = findEase(ease, read(event, 'easeDir', 'In'));
    if (easing) play.zoomTween = play.tweens.tween(play, { cameraZoom: zoom }, seconds(play, event), { ease: easing });
  },

  SetCameraBop(play, event) {
    const intensity = typeof event.value === 'number' ? event.value : read(event, 'intensity', 1);
    play.bopIntensity = 0.015 * intensity + 1;
    play.hudBopIntensity = 0.015 * intensity * 2;
    play.bopRate = read(event, 'rate', 4);
    play.bopOffset = read(event, 'offset', 0);
  },

  ScrollSpeed(play, event) {
    const factor = read(event, 'scroll', 1);
    const speed = read(event, 'absolute', false) ? factor : factor * play.chart.scrollSpeed;
    const name = read(event, 'strumline', 'both');
    const lines = name === 'both' ? [play.player, play.opponent] : [name === 'player' ? play.player : play.opponent];
    const ease = read(event, 'ease', 'linear');
    const easing = ease === 'INSTANT' ? null : findEase(ease, read(event, 'easeDir', 'In'));
    for (const line of lines) {
      if (easing) play.tweens.tween(line, { scrollSpeed: speed }, seconds(play, event), { ease: easing });
      else line.scrollSpeed = speed;
    }
  },

  PlayAnimation(play, event) {
    const name = read(event, 'target', 'boyfriend');
    const aliases = { boyfriend: 'bf', bf: 'bf', player: 'bf', dad: 'dad', opponent: 'dad', girlfriend: 'gf', gf: 'gf' };
    const force = read(event, 'force', false);
    const animation = read(event, 'anim', 'idle');
    const character = play.stage.characters[aliases[name]];
    if (character) character.playAnimation(animation, force, force);
    else play.stage.props.get(name)?.playAnimation(animation, force);
  },

  SetHealthIcon(play, event) {
    const icon = [play.iconPlayer, play.iconOpponent][read(event, 'char', 0)];
    icon?.configure({
      id: read(event, 'id', 'face'),
      scale: read(event, 'scale', 1),
      flipX: read(event, 'flipX', false),
      isPixel: read(event, 'isPixel', false),
      shouldBop: read(event, 'shouldBop', true),
      offsets: [read(event, 'offsetX', 0), read(event, 'offsetY', 0)]
    });
  }
};
