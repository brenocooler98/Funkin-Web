const RADIANS = Math.PI / 180;

export class Gyroscope {
  constructor() {
    this.x = 0;
    this.y = 0;
    this.listener = ({ rotationRate }) => {
      const side = screen.orientation?.angle === 270 ? -1 : 1;
      this.x = (rotationRate?.alpha ?? 0) * RADIANS * side;
      this.y = (rotationRate?.beta ?? 0) * RADIANS * side;
    };
    addEventListener('devicemotion', this.listener);
  }

  destroy() {
    removeEventListener('devicemotion', this.listener);
  }
}
