/** One path for every cell of a drawing that holds `mark`, centred in a square of `grid` cells. */
export function cellsToPath(rows: readonly string[], mark: string, grid: number): string {
  const top = Math.floor((grid - rows.length) / 2);
  const left = Math.floor((grid - (rows[0]?.length ?? 0)) / 2);
  let path = '';
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] !== mark) continue;
      const from = x;
      while (row[x + 1] === mark) x++;
      path += bar(left + from, top + y, x + 1 - from);
    }
  });
  return path;
}

/** A path for a block of cells. */
export const box = (x: number, y: number, width: number, height: number) => `M${x} ${y}h${width}v${height}h${-width}z`;

/** A path for cells side by side in one row. */
export const bar = (x: number, y: number, width: number) => box(x, y, width, 1);

export type ColorPath = { color: string; path: string };

/** One path for each colour in a grid of cells, whose first column is at `left`. Empty cells are left out. */
export function colorPaths(cells: readonly (readonly (string | null)[])[], left = 0): ColorPath[] {
  const byColor = new Map<string, string>();
  cells.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const color = row[x];
      if (!color) continue;
      const from = x;
      while (row[x + 1] === color) x++;
      byColor.set(color, (byColor.get(color) ?? '') + bar(left + from, y, x + 1 - from));
    }
  });
  return [...byColor].map(([color, path]) => ({ color, path }));
}

/** Where each row of a round shape `size` cells across starts. It ends as far from the other side. */
export function discRows(size: number): number[] {
  const r = size / 2;
  return Array.from({ length: size }, (_, y) => {
    const up = y + 0.5 - r;
    return Math.round(r - Math.sqrt(Math.max(0, r * r - up * up)));
  });
}

/** A filled round shape `size` cells across, with its top left corner at `x`, `y`. */
export function discPath(size: number, x: number, y: number): string {
  return discRows(size).map((start, row) => bar(x + start, y + row, size - 2 * start)).join('');
}

type DiscPaths = { line: string; fill: string; shade: string };
const discs = new Map<number, DiscPaths>();

/** A round button in pixels: its outline, the inside, and the darker edge at the bottom. */
export function discPaths(size: number): DiscPaths {
  const known = discs.get(size) ?? drawDisc(size);
  discs.set(size, known);
  return known;
}

function drawDisc(size: number): DiscPaths {
  const outer = discRows(size);
  const inner = discRows(size - 2);
  let line = '';
  let fill = '';
  let shade = '';
  outer.forEach((x, y) => (line += bar(x, y, size - 2 * x)));
  inner.forEach((x, y) => {
    fill += bar(x + 1, y + 1, size - 2 - 2 * x);
    // What the same shape, moved up two cells, leaves uncovered.
    const above = inner[y + 2] ?? size / 2;
    const covered = Math.max(x, above);
    if (above >= (size - 2) / 2) shade += bar(x + 1, y + 1, size - 2 - 2 * x);
    else if (covered > x) shade += bar(x + 1, y + 1, covered - x) + bar(size - 1 - covered, y + 1, covered - x);
  });
  return { line, fill, shade };
}

/** Whether a `#rgb` or `#rrggbb` colour is dark enough to need light colours around it. */
export function isDarkColor(color: string): boolean {
  const hex = color.replace('#', '');
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
  return 0.299 * r! + 0.587 * g! + 0.114 * b! < 140;
}
