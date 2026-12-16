const bounceOut = (t) => {
  if (t < 1 / 2.75) return 7.5625 * t * t;
  if (t < 2 / 2.75) return 7.5625 * (t -= 1.5 / 2.75) * t + 0.75;
  if (t < 2.5 / 2.75) return 7.5625 * (t -= 2.25 / 2.75) * t + 0.9375;
  return 7.5625 * (t -= 2.625 / 2.75) * t + 0.984375;
};

const power = (exponent) => (t) => t ** exponent;

const base = {
  quad: power(2),
  cube: power(3),
  quart: power(4),
  quint: power(5),
  smoothStep: (t) => {
    const half = t / 2;
    return 2 * (half * half * (3 - 2 * half));
  },
  smootherStep: (t) => {
    const half = t / 2;
    return 2 * (half * half * half * (half * (half * 6 - 15) + 10));
  },
  sine: (t) => 1 - Math.cos((t * Math.PI) / 2),
  bounce: (t) => 1 - bounceOut(1 - t),
  circ: (t) => 1 - Math.sqrt(1 - t * t),
  expo: (t) => 2 ** (10 * (t - 1)),
  back: (t) => t * t * (2.70158 * t - 1.70158),
  elastic: (t) => (t <= 0 || t >= 1 ? t : -(2 ** (10 * (t - 1)) * Math.sin(((t - 1 - 0.1) * 2 * Math.PI) / 0.4)))
};

export const Ease = { linear: (t) => t };

for (const [name, ease] of Object.entries(base)) {
  Ease[`${name}In`] = ease;
  Ease[`${name}Out`] = (t) => 1 - ease(1 - t);
  Ease[`${name}InOut`] = (t) => (t < 0.5 ? ease(t * 2) / 2 : 1 - ease((1 - t) * 2) / 2);
}

export function findEase(name, direction = 'In') {
  if (name === 'linear') return Ease.linear;
  return Ease[name] ?? Ease[`${name}${direction}`] ?? null;
}

export const stepped = (steps) => (t) => Math.floor(t * steps) / steps;
