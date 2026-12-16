const fraction = (value) => value - Math.floor(value);

export function hsvImage(image, hue, saturation, value) {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = pixels;
  const brightness = value * (hue * 0.5 + 0.5);
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] / 255;
    const g = data[i + 1] / 255;
    const b = data[i + 2] / 255;
    const max = Math.max(r, g, b);
    const delta = max - Math.min(r, g, b);
    let h = 0;
    if (delta > 0) {
      if (max === r) h = fraction((g - b) / delta / 6);
      else if (max === g) h = ((b - r) / delta + 2) / 6;
      else h = ((r - g) / delta + 4) / 6;
    }
    const s = max > 0 ? (delta / max) * saturation : 0;
    const v = max * brightness * 255;
    [1, 2 / 3, 1 / 3].forEach((shift, channel) => {
      const ramp = Math.min(1, Math.max(0, Math.abs(fraction(h * hue + shift) * 6 - 3) - 1));
      data[i + channel] = v * (1 - s + ramp * s);
    });
  }
  context.putImageData(pixels, 0, 0);
  return canvas;
}
