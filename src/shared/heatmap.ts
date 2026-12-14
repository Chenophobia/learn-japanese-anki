export const HEATMAP_WEEKS = 53;
export const HEATMAP_WINDOW_DAYS = HEATMAP_WEEKS * 7;

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export const MIN_LABEL_COLUMNS = 3;

export function monthLabelColumns(monthByColumn: number[]): boolean[] {
  const starts = monthByColumn.reduce<number[]>((acc, month, i) => {
    if (i === 0 || monthByColumn[i - 1] !== month) acc.push(i);
    return acc;
  }, []);

  const labelled: boolean[] = Array(monthByColumn.length).fill(false);
  starts.forEach((column, i) => {
    const next = starts[i + 1] ?? monthByColumn.length;
    if (next - column >= MIN_LABEL_COLUMNS) labelled[column] = true;
  });
  return labelled;
}

export function heatmapRange(now: Date): { start: string; end: string; endDate: Date } {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  end.setUTCDate(end.getUTCDate() + (6 - end.getUTCDay()));

  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - (HEATMAP_WINDOW_DAYS - 1));

  return { start: isoDay(start), end: isoDay(end), endDate: end };
}
