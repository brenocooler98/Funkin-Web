export const IDENTITY = [1, 0, 0, 1, 0, 0];

export function multiply(parent, child) {
  return [
    parent[0] * child[0] + parent[2] * child[1],
    parent[1] * child[0] + parent[3] * child[1],
    parent[0] * child[2] + parent[2] * child[3],
    parent[1] * child[2] + parent[3] * child[3],
    parent[0] * child[4] + parent[2] * child[5] + parent[4],
    parent[1] * child[4] + parent[3] * child[5] + parent[5]
  ];
}

export function translate(matrix, x, y) {
  return [matrix[0], matrix[1], matrix[2], matrix[3], matrix[0] * x + matrix[2] * y + matrix[4], matrix[1] * x + matrix[3] * y + matrix[5]];
}

export function scale(matrix, x, y) {
  return [matrix[0] * x, matrix[1] * x, matrix[2] * y, matrix[3] * y, matrix[4], matrix[5]];
}

export function rotate(matrix, degrees) {
  const radians = (degrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return multiply(matrix, [cos, sin, -sin, cos, 0, 0]);
}

export function invertPoint(matrix, x, y) {
  const determinant = matrix[0] * matrix[3] - matrix[1] * matrix[2];
  const dx = x - matrix[4];
  const dy = y - matrix[5];
  return { x: (matrix[3] * dx - matrix[2] * dy) / determinant, y: (matrix[0] * dy - matrix[1] * dx) / determinant };
}

export function transformRect(rect, matrix) {
  if (rect.w === 0 || rect.h === 0) return { x: matrix[4], y: matrix[5], w: 0, h: 0 };
  const left = rect.x;
  const right = rect.x + rect.w;
  const top = rect.y;
  const bottom = rect.y + rect.h;
  const xs = [
    matrix[0] * left + matrix[2] * top,
    matrix[0] * right + matrix[2] * top,
    matrix[0] * right + matrix[2] * bottom,
    matrix[0] * left + matrix[2] * bottom
  ];
  const ys = [
    matrix[1] * left + matrix[3] * top,
    matrix[1] * right + matrix[3] * top,
    matrix[1] * right + matrix[3] * bottom,
    matrix[1] * left + matrix[3] * bottom
  ];
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x: x + matrix[4], y: y + matrix[5], w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}
