function hueMatrix(degrees) {
  const angle = (degrees * Math.PI) / 180;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const r = 0.299;
  const g = 0.587;
  const b = 0.114;
  return [
    r + (1 - r) * c - r * s,
    g - g * c - g * s,
    b - b * c + (1 - b) * s,
    r - r * c + 0.143 * s,
    g + (1 - g) * c + 0.14 * s,
    b - b * c - 0.283 * s,
    r - r * c - (1 - r) * s,
    g - g * c + g * s,
    b + (1 - b) * c + b * s
  ];
}

function saturationMatrix(value) {
  const s = 1 + (value > 0 ? value * 3 : value) / 100;
  const inverse = 1 - s;
  const r = 0.2126 * inverse;
  const g = 0.7152 * inverse;
  const b = 0.0722 * inverse;
  return [r + s, g, b, r, g + s, b, r, g, b + s];
}

function contrastValue(value) {
  const contrast = 1 + value / 100;
  if (contrast <= 1) return contrast;
  return (0.00852259 * Math.exp(4.76454 * (contrast - 1)) * 1.01 - 0.0086078159) * 10 + 1;
}

function bake(image, { hue = 0, saturation = 0, brightness = 0, contrast = 0 }) {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  const data = pixels.data;
  const h = hueMatrix(hue);
  const s = saturationMatrix(saturation);
  const c = contrastValue(contrast);
  const pivot = 0.25 * 255;
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const r = data[i] + brightness;
    const g = data[i + 1] + brightness;
    const b = data[i + 2] + brightness;
    const cr = (r * h[0] + g * h[1] + b * h[2] - pivot) * c + pivot;
    const cg = (r * h[3] + g * h[4] + b * h[5] - pivot) * c + pivot;
    const cb = (r * h[6] + g * h[7] + b * h[8] - pivot) * c + pivot;
    data[i] = cr * s[0] + cg * s[1] + cb * s[2];
    data[i + 1] = cr * s[3] + cg * s[4] + cb * s[5];
    data[i + 2] = cr * s[6] + cg * s[7] + cb * s[8];
  }
  context.putImageData(pixels, 0, 0);
  return canvas;
}

export function adjustColor(sprite, values) {
  const key = JSON.stringify(values);
  const cache = new Map();
  const convert = (image) => {
    if (!cache.has(image)) cache.set(image, bake(image, values));
    return cache.get(image);
  };
  const sources = new Set([sprite.atlas, sprite.sheet]);
  for (const animation of sprite.animation.map.values()) {
    sources.add(animation.atlas);
    sources.add(animation.sheet);
  }
  for (const source of sources) {
    if (!source || source.adjusted === key) continue;
    source.adjusted = key;
    if (source.sprites) {
      for (const entry of source.sprites.values()) entry.image = convert(entry.image);
    } else {
      source.image = convert(source.image);
    }
  }
}
