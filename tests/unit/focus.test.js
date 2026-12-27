const { moveFocus } = require('../../apps/tv/focus');

const rows = [1, 3, 2]; // the home screen: one live tile, three films, two series

test.each([
  ['moves right inside a row', { row: 1, col: 0 }, 'ArrowRight', { row: 1, col: 1 }],
  ['stops at the right edge', { row: 1, col: 2 }, 'ArrowRight', { row: 1, col: 2 }],
  ['stops at the left edge', { row: 1, col: 0 }, 'ArrowLeft', { row: 1, col: 0 }],
  ['stops at the top', { row: 0, col: 0 }, 'ArrowUp', { row: 0, col: 0 }],
  ['stops at the bottom', { row: 2, col: 1 }, 'ArrowDown', { row: 2, col: 1 }],
  ['lands on the last tile when the next row is shorter', { row: 1, col: 2 }, 'ArrowUp', { row: 0, col: 0 }],
  ['ignores other keys', { row: 1, col: 1 }, 'MediaPlay', { row: 1, col: 1 }],
])('%s', (name, from, key, expected) => {
  expect(moveFocus(rows, from, key)).toEqual(expected);
});
