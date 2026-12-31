// Shared, bounded pagination for owner-scoped workspace lists.
export const LIST_SIZE = 20;
export function listPage(value: string | null) {
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 1 ? Math.min(n, 10000) : 1;
}
export function pageResult<T>(items: T[], total: number, page: number) {
  return {items, total, page, pageSize: LIST_SIZE, pages: Math.max(1, Math.ceil(total / LIST_SIZE))};
}
export function listSearch(value: string | null) { return (value ?? "").trim().slice(0, 100); }
