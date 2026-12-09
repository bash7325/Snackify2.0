const DAY_MS = 24 * 60 * 60 * 1000;

// "today", "yesterday", "5 days ago"; null for dates two weeks or older,
// so the template can show the date itself instead.
// Counts calendar days, so anything from before midnight reads "yesterday".
export function timeAgo(date: string | null | undefined): string | null {
  if (!date) {
    return null;
  }
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(new Date()) - startOfDay(new Date(date))) / DAY_MS);
  if (days <= 0) {
    return 'today';
  }
  if (days === 1) {
    return 'yesterday';
  }
  return days < 14 ? `${days} days ago` : null;
}

export function toTime(date: string | null | undefined): number {
  return date ? new Date(date).getTime() : 0;
}
