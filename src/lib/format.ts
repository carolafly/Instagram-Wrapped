export const fmt = (n: number, decimals = 0) =>
  n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

export const hourLabel = (h: number) => new Date(2000, 0, 1, h).toLocaleTimeString('en-US', { hour: 'numeric' });

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function dateLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
}

/** A reply time as a number and unit, for a big animated figure. */
export function duration(minutes: number): { value: number; unit: string; decimals: number } {
  if (minutes < 1) return { value: Math.max(1, Math.round(minutes * 60)), unit: 'sec', decimals: 0 };
  if (minutes < 90) return { value: Math.round(minutes), unit: 'min', decimals: 0 };
  return { value: Math.round((minutes / 60) * 10) / 10, unit: 'hrs', decimals: 1 };
}

/** "S•••" for share images with names hidden. */
export const mask = (name: string) => `${[...name.replace(/^@/, '')][0] ?? '?'}•••`;
