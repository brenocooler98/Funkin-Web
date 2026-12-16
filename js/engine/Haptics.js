import { Save } from '../data/Save.js';
import { Input } from './Input.js';

function vibrate(duration) {
  if (Input.touch && navigator.vibrate) navigator.vibrate(Math.max(1, Math.round(duration * Save.options.hapticsIntensity)));
}

export const Haptics = {
  supported: 'vibrate' in navigator && matchMedia('(pointer: coarse)').matches,

  menu(duration = 10) {
    if (Save.options.haptics === 'All') vibrate(duration);
  },

  note(duration = 15) {
    if (Save.options.haptics !== 'None') vibrate(duration);
  }
};
