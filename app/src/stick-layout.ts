type Ledge = { x1: number; x2: number; y: number };
export type ActRoom = { left: number; top: number; width: number; height: number };
export type TextRow = { left: number; right: number; top: number; bottom: number };

export function peekRows(rows: TextRow[], width: number, height: number) {
  for (let i = 0; i + 4 < rows.length; i++) {
    const take = rows.slice(i, i + 5);
    const [top, eyes, side, , bottom] = take;
    const above = rows[i - 1]?.bottom ?? 0;
    const below = rows[i + 5]?.top ?? height;
    if (top.top - above < 24 || eyes.top - top.bottom < 15 || width - side.right < 27
        || below - bottom.bottom < 55) continue;
    if (take.every((row, index) => row.right - row.left >= 48
        && (!index || row.top >= take[index - 1].bottom))) return take;
  }
}

export function roomFor(width: number, height: number, ledges: Ledge[], minWidth: number, minHeight: number): ActRoom | undefined {
  if (width < minWidth || height < minHeight) return;
  const lines = [...ledges].sort((a, b) => a.y - b.y);
  let best: ActRoom | undefined;
  const check = (left: number, right: number, top: number, bottom: number) => {
    const room = { left, top, width: right - left, height: bottom - top };
    if (room.height >= minHeight && (!best || room.height * room.width > best.height * best.width)) best = room;
  };
  for (const [left, right] of [[0, width], [0, minWidth], [width - minWidth, width]]) {
    let top = 0;
    for (const line of lines) {
      if (line.x2 + 4 <= left || line.x1 - 4 >= right) continue;
      check(left, right, top, Math.max(0, line.y - 4));
      top = Math.max(top, line.y + 20);
    }
    check(left, right, top, height);
  }
  return best;
}
