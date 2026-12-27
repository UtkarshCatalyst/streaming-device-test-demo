// Works out where focus goes when a remote key is pressed.
// rows is a list of row lengths; position is { row, col }. Focus never leaves the grid.
function moveFocus(rows, position, key) {
  const { row, col } = position;
  const clamp = (value, max) => Math.max(0, Math.min(value, max));
  switch (key) {
    case 'ArrowLeft': return { row, col: clamp(col - 1, rows[row] - 1) };
    case 'ArrowRight': return { row, col: clamp(col + 1, rows[row] - 1) };
    case 'ArrowUp':
    case 'ArrowDown': {
      const next = clamp(row + (key === 'ArrowDown' ? 1 : -1), rows.length - 1);
      return { row: next, col: clamp(col, rows[next] - 1) };
    }
    default: return position;
  }
}

if (typeof module !== 'undefined') module.exports = { moveFocus };
