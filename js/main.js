import { Save } from './data/Save.js';
import { Assets } from './engine/Assets.js';
import { Display } from './engine/Display.js';
import { Game } from './engine/Game.js';
import { Input } from './engine/Input.js';
import { Install } from './engine/Install.js';
import { Offline } from './engine/Offline.js';
import { context, SoundEffects, Volume } from './engine/Sound.js';
import { AtlasText } from './engine/Text.js';
import { Toast } from './engine/Toast.js';
import { TitleState } from './states/TitleState.js';

const boot = document.getElementById('boot');
const status = document.getElementById('boot-status');
const button = document.getElementById('boot-start');
const installButton = document.getElementById('boot-install');

function showError(error) {
  boot.hidden = false;
  button.hidden = false;
  installButton.hidden = true;
  button.textContent = 'RELOAD';
  button.onclick = () => location.reload();
  status.textContent = `Could not load the game files. Check your connection and try again. (${error.message})`;
}

function refreshInstall() {
  installButton.hidden = button.hidden || !Install.available;
}

async function install() {
  if (Install.manual) {
    status.textContent = Install.instructions;
    return;
  }
  await Install.prompt();
  button.focus();
}

function waitForGesture() {
  return new Promise((resolve) => {
    const finish = () => {
      removeEventListener('keydown', onKey);
      button.removeEventListener('click', finish);
      resolve();
    };
    const onKey = (event) => {
      if (event.target === installButton) return;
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
  Install.onChange = refreshInstall;
  Install.start();
  installButton.addEventListener('click', install);
  Display.attach(document.getElementById('stage'));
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
  refreshInstall();
  button.focus();
  await waitForGesture();
  await context.resume();
  const installed = Install.installed;
  if (Input.touch || Save.options.autoFullscreen) await Display.enterFullscreen();
  boot.hidden = true;
  Install.onChange = null;
  Game.onError = showError;
  Game.start(document.getElementById('game'));
  addEventListener('pointerdown', () => context.state !== 'running' && context.resume());
  addEventListener('keydown', () => context.state !== 'running' && context.resume());
  document.addEventListener('fullscreenchange', () => Game.resize());
  await Game.switchState(title, { instant: true });
  Offline.onFinished = (pack) => Toast.show(`${pack.name} is ready to play offline`);
  Install.onInstalled = () => Offline.saveMenus();
  if (installed) Offline.saveMenus();
}

main().catch(showError);
