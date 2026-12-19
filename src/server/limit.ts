let starts: number[] = [];
let active = 0;

export function tryStart() {
  const now = Date.now();
  starts = starts.filter((time) => now - time < 60_000);
  if (active >= 2 || starts.length >= 6) return false;
  starts.push(now);
  active++;
  return true;
}

export function finish() {
  active--;
}
