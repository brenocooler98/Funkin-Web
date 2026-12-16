const coarse = matchMedia('(pointer: coarse)');

export const Display = {
  stage: null,
  rotated: false,
  width: 0,
  height: 0,

  attach(stage) {
    Display.stage = stage;
    Display.update();
    for (const name of ['resize', 'orientationchange']) addEventListener(name, Display.update);
    document.addEventListener('fullscreenchange', Display.fullscreenChanged);
  },

  update() {
    const portrait = innerHeight > innerWidth;
    Display.rotated = portrait && (coarse.matches || navigator.maxTouchPoints > 0);
    Display.width = Display.rotated ? innerHeight : innerWidth;
    Display.height = Display.rotated ? innerWidth : innerHeight;
    const { style } = Display.stage;
    style.width = `${Display.width}px`;
    style.height = `${Display.height}px`;
    style.transform = Display.rotated ? `translateX(${innerWidth}px) rotate(90deg)` : 'none';
  },

  locate(event) {
    if (Display.rotated) return { x: event.clientY, y: innerWidth - event.clientX };
    return { x: event.clientX, y: event.clientY };
  },

  async lockLandscape() {
    try {
      await screen.orientation.lock('landscape');
    } catch {
      return false;
    }
    return true;
  },

  fullscreenChanged() {
    if (document.fullscreenElement) Display.lockLandscape();
    Display.update();
  },

  async enterFullscreen() {
    if (document.fullscreenElement) return;
    if (matchMedia('(display-mode: fullscreen)').matches) {
      await Display.lockLandscape();
      return;
    }
    try {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    } catch {
      return;
    }
    await Display.lockLandscape();
  },

  toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else Display.enterFullscreen();
  }
};
