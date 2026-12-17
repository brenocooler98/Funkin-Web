import { Save } from './data/Save.js';
import { Assets } from './engine/Assets.js';
import { Display } from './engine/Display.js';
import { Game } from './engine/Game.js';
import { Input } from './engine/Input.js';
import { Install } from './engine/Install.js';
import { Offline } from './engine/Offline.js';
import { Native } from './engine/Native.js';
import { context, SoundEffects, Volume } from './engine/Sound.js';
import { AtlasText } from './engine/Text.js';
import { Toast } from './engine/Toast.js';
import { Update } from './engine/Update.js';
import { LoadingScreen } from './states/LoadingScreen.js';
import { TitleState } from './states/TitleState.js';
import { UpdateState } from './states/UpdateState.js';

const boot = document.getElementById('boot');
const status = document.getElementById('boot-status');
const retry = document.getElementById('boot-retry');

function showError(error) {
  boot.hidden = false;
  retry.hidden = false;
  retry.onclick = () => location.reload();
  status.textContent = `Could not load the game files. Check your connection and try again. (${error.message})`;
}

function unlock() {
  const events = ['pointerup', 'keydown'];
  let first = true;
  const wake = (event) => {
    if (context.state !== 'running') context.resume().catch(() => {});
    if (!first || event.key === 'Escape') return;
    first = false;
    if (event.pointerType === 'touch' || Save.options.autoFullscreen) Display.enterFullscreen();
  };
  for (const name of events) addEventListener(name, wake);
}

async function main() {
  const pending = Update.check();
  Install.start();
  Display.attach(document.getElementById('stage'));
  Input.binds = Save.binds;
  Volume.level = Save.options.volume;
  Volume.apply();
  unlock();
  await Promise.all([Assets.init(context), Native.load()]);
  await Promise.all([
    Assets.font('VCR', 'fonts/vcr.ttf'),
    Assets.font('5by7', 'fonts/5by7.ttf'),
    Assets.font('5by7', 'fonts/5by7_b.ttf', 'bold').catch(() => {}),
    AtlasText.preload(),
    SoundEffects.preload(['scrollMenu', 'confirmMenu', 'cancelMenu'], null, true)
  ]);
  const { installed } = Install;
  Game.onError = showError;
  Game.start(document.getElementById('game'));
  document.addEventListener('fullscreenchange', () => Game.resize());
  if (await pending) {
    boot.hidden = true;
    await Game.switchState(new UpdateState(), { instant: true, loader: new LoadingScreen('Updating...') });
  } else {
    await Game.switchState(new TitleState(), { instant: true });
  }
  if (Game.error) return;
  boot.hidden = true;
  Offline.onFinished = (pack) => Toast.show(`${pack.name} is ready to play offline`);
  Install.onInstalled = () => Offline.saveMenus();
  if (installed) Offline.saveMenus();
  Update.watch(() => Game.state?.canReload && !Game.switching && !Offline.active);
}

main().catch(showError);
