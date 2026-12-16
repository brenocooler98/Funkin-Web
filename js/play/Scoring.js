export const HIT_WINDOW = 160;

export const HEALTH_MAX = 2;

export const HEALTH = { sick: 0.03, good: 0.015, bad: 0, shit: -0.02, miss: -0.08, ghost: -0.08, holdPerSecond: 0.12 };

export const SCORE = { miss: -100, ghost: -10, holdPerSecond: 250, dropPerSecond: -125 };

export const DROP_THRESHOLD = 160;

export function scoreNote(difference) {
  const timing = Math.abs(difference);
  if (timing > HIT_WINDOW) return SCORE.miss;
  if (timing < 5) return 500;
  const factor = 1 - 1 / (1 + Math.exp(-0.08 * (timing - 54.99)));
  return Math.trunc(500 * factor + 9);
}

export function judgeNote(difference) {
  const timing = Math.abs(difference);
  if (timing <= 45) return 'sick';
  if (timing <= 90) return 'good';
  if (timing <= 135) return 'bad';
  return 'shit';
}

export const emptyTallies = () => ({ sick: 0, good: 0, bad: 0, shit: 0, missed: 0, combo: 0, maxCombo: 0, hit: 0, total: 0 });

export function combineTallies(a, b) {
  const result = emptyTallies();
  for (const key in result) result[key] = key === 'maxCombo' ? Math.max(a[key], b[key]) : a[key] + b[key];
  return result;
}

export const completionOf = (tallies) => (tallies.total ? Math.max(0, Math.min(1, (tallies.sick + tallies.good - tallies.missed) / tallies.total)) : 0);

export function rankOf(tallies) {
  if (!tallies.total) return 'shit';
  if (tallies.sick === tallies.total) return 'perfectGold';
  const completion = completionOf(tallies);
  if (completion >= 1) return 'perfect';
  if (completion >= 0.9) return 'excellent';
  if (completion >= 0.8) return 'great';
  if (completion >= 0.6) return 'good';
  return 'shit';
}
