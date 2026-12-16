import { Save } from './data/Save.js';
import { Assets } from './engine/Assets.js';
import { Game } from './engine/Game.js';
import { Input } from './engine/Input.js';
import { context, SoundEffects, Volume } from './engine/Sound.js';
import { AtlasText } from './engine/Text.js';
import { TitleState } from './states/TitleState.js';

const boot = document.getElementById('boot');
const status = document.getElementById('boot-status');
const button = document.getElementById('boot-start');

function showError(error) {
  boot.hidden = false;
  button.hidden = false;
  button.textContent = 'RELOAD';
  button.onclick = () => location.reload();
  status.textContent = `Could not load the game files. Check your connection and try again. (${error.message})`;
}

async function enterFullscreen() {
  if (!Input.touch || document.fullscreenElement) return;
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await screen.orientation.lock('landscape');
  } catch {
    return;
  }
}

function waitForGesture() {
  return new Promise((resolve) => {
    const finish = () => {
      removeEventListener('keydown', onKey);
      button.removeEventListener('click', finish);
      resolve();
    };
    const onKey = (event) => {
      if (event.code === 'Enter' || event.code === 'Space') {
        event.preventDefault();
        finish();
      }
    };
    button.addEventListener('click', finish);
    addEventListener('keydown', onKey);
  });
}

async function main() {
  Input.binds = Save.binds;
  Volume.level = Save.options.volume;
  Volume.apply();
  await Assets.init(context);
  await Promise.all([
    Assets.font('VCR', 'fonts/vcr.ttf'),
    Assets.font('5by7', 'fonts/5by7.ttf'),
    AtlasText.preload(),
    SoundEffects.preload(['scrollMenu', 'confirmMenu', 'cancelMenu'], null, true)
  ]);
  const title = new TitleState();
  status.textContent = 'Friday Night Funkin\' in your browser';
  button.hidden = false;
  button.focus();
  await waitForGesture();
  await context.resume();
  await enterFullscreen();
  boot.hidden = true;
  Game.onError = showError;
  Game.start(document.getElementById('game'));
  addEventListener('pointerdown', () => context.state !== 'running' && context.resume());
  addEventListener('keydown', () => context.state !== 'running' && context.resume());
  document.addEventListener('fullscreenchange', () => Game.resize());
  await Game.switchState(title, { instant: true });
}

main().catch(showError);
