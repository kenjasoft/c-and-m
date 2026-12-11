// Python 2 integer arithmetic. Inputs are JS numbers holding integers.

/** Python 2 `a / b` on ints: floor division. */
export function pyDiv(a: number, b: number): number {
  if (b === 0) throw new Error('ZeroDivisionError: integer division or modulo by zero');
  return Math.floor(a / b) + 0;
}

/** Python `a % b` on ints: the result takes the sign of the divisor. */
export function pyMod(a: number, b: number): number {
  if (b === 0) throw new Error('ZeroDivisionError: integer division or modulo by zero');
  const r = a % b;
  return (r !== 0 && (r < 0) !== (b < 0) ? r + b : r) + 0;
}

/** Python `int(x)` / C `PyInt_AsLong` on a float: truncate toward zero. */
export function pyInt(x: number): number {
  return Math.trunc(x) + 0;
}

/** Python 2 `x in range(a, b)` for ints (range() builds a list; `in` compares with ==). */
export function inRange(x: number, a: number, b: number): boolean {
  return Number.isInteger(x) && x >= a && x < b;
}
