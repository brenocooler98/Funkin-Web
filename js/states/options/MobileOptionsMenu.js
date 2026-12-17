import { PreferencesMenu } from './PreferencesMenu.js';

export class MobileOptionsMenu extends PreferencesMenu {
  createItems() {
    this.choice('hitboxMode', 'Hitbox Mode', 'Arrows: tap the big arrows at the bottom of the screen. Four Lanes: tap the four columns of the screen.', ['Arrows', 'Four Lanes']);
    this.checkbox('invisibleHitbox', 'Invisible Hitbox', 'When enabled, the colors of the Four Lanes hitbox are hidden during songs. It still works.');
    this.checkbox('invisiblePause', 'Invisible Pause Button', 'When enabled, the pause button is hidden during songs. Tap the top right corner to pause.');
  }
}
