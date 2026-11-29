export function tick(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}
export function clone<T>(value: T): T {
  return typeof structuredClone === 'function'
    ? structuredClone(value)
    : JSON.parse(JSON.stringify(value));
}
