const standalone = ['fullscreen', 'standalone', 'minimal-ui'].map((mode) => matchMedia(`(display-mode: ${mode})`));

const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

let deferred = null;

export const Install = {
  onChange: null,
  onInstalled: null,
  instructions: 'Open the Share menu and tap Add to Home Screen',

  get installed() {
    return navigator.standalone === true || (!document.fullscreenElement && standalone.some((query) => query.matches));
  },

  get manual() {
    return isApple && !deferred;
  },

  get available() {
    return !Install.installed && (Boolean(deferred) || isApple);
  },

  start() {
    addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      deferred = event;
      Install.onChange?.();
    });
    addEventListener('appinstalled', () => {
      deferred = null;
      navigator.storage?.persist?.().catch(() => {});
      Install.onInstalled?.();
      Install.onChange?.();
    });
    if (Install.installed) navigator.storage?.persist?.().catch(() => {});
    navigator.serviceWorker?.register('sw.js').catch(() => {});
  },

  async prompt() {
    if (!deferred) return false;
    const event = deferred;
    deferred = null;
    let accepted = false;
    try {
      await event.prompt();
      accepted = (await event.userChoice).outcome === 'accepted';
    } catch {
      accepted = false;
    }
    Install.onChange?.();
    return accepted;
  }
};
