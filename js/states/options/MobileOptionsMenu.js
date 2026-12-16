import { PreferencesMenu } from './PreferencesMenu.js';

export class MobileOptionsMenu extends PreferencesMenu {
  createItems() {
    this.checkbox('invisibleHitbox', 'Invisible Hitbox', 'When enabled, the colors of the touch columns are hidden during songs. They still work.');
    this.checkbox('invisiblePause', 'Invisible Pause Button', 'When enabled, the pause button is hidden during songs. Tap the top right corner to pause.');
  }
}
