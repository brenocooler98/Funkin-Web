import { multiply } from '../../engine/Matrix.js';

export function makeWiggly(sprite, speed, frequency, amplitude) {
  let time = 0;
  const update = sprite.update.bind(sprite);
  sprite.update = (elapsed) => {
    time += elapsed;
    update(elapsed);
  };
  sprite.draw = (renderer, camera) => {
    const data = sprite.frameData;
    if (!sprite.visible || !data?.frame) return;
    const { image, frame } = data;
    const matrix = sprite.matrix(camera);
    for (let row = 0; row < frame.h; row++) {
      const v = (frame.y + row) / image.height;
      const shift = Math.sin(v * frequency + time * speed) * amplitude * image.width;
      const final = multiply(matrix, [1, 0, 0, 1.02, frame.offsetX - shift, frame.offsetY + row]);
      renderer.draw(image, frame.x, frame.y + row, frame.w, 1, final, sprite.alpha, sprite.blend, false);
    }
  };
}
