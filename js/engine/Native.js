const SOURCE = 'wasm/engine.wasm';
const STRIP = 256;

export const Native = {
  api: null,
  memory: null,

  async load() {
    const response = await fetch(SOURCE);
    if (!response.ok) throw new Error(`${response.status} ${SOURCE}`);
    const { instance } = await WebAssembly.instantiate(await response.arrayBuffer(), {});
    Native.api = instance.exports;
    Native.memory = instance.exports.memory;
  },

  processPixels(image, run) {
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    for (let top = 0; top < canvas.height; top += STRIP) {
      const pixels = context.getImageData(0, top, canvas.width, Math.min(STRIP, canvas.height - top));
      const { length } = pixels.data;
      const pointer = Native.api.scratch(length);
      new Uint8Array(Native.memory.buffer, pointer, length).set(pixels.data);
      run(Native.api);
      pixels.data.set(new Uint8Array(Native.memory.buffer, pointer, length));
      context.putImageData(pixels, 0, top);
    }
    Native.api.release_scratch();
    return canvas;
  }
};
