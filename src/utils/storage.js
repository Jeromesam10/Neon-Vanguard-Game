const HI_KEY = 'neonvanguard.hiscore';

export function loadHiScore() {
  try {
    const v = parseInt(window.localStorage.getItem(HI_KEY) || '0', 10);
    return Number.isFinite(v) ? v : 0;
  } catch {
    return 0;
  }
}

/** Saves the score if it beats the stored one. Returns true for a new record. */
export function submitScore(score) {
  const prev = loadHiScore();
  if (score > prev) {
    try {
      window.localStorage.setItem(HI_KEY, String(score));
    } catch {
      /* storage unavailable (private mode etc.) — ignore */
    }
    return true;
  }
  return false;
}
