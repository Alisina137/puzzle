// Keep these routes in sync with the released engine registry. This module is
// also used by the sign-in page, so it must not import the generators.
export const releasedLabSlugs = [
  "word-search", "maze", "word-scramble", "crossword", "secret-code",
  "sudoku", "kakuro", "nonogram", "mirror-drawing", "odd-one-out",
] as const;

const labPaths = new Set<string>([
  "/generators", ...releasedLabSlugs.map((slug) => "/generators/" + slug),
]);

export function safeReturnPath(value: string | null | undefined, origin = "http://studio.local"): string {
  if (!value || value.startsWith("//") || value.includes("\\") || /[\x00-\x1f\x7f]/.test(value)) return "/dashboard";
  try {
    const url = new URL(value, origin);
    if (url.origin !== new URL(origin).origin || (!value.startsWith("/") && !value.startsWith(origin + "/"))) return "/dashboard";
    if (!/^\/(dashboard|books|settings|help|projects|jobs|generators|library|templates|exports|production)(\/|$)/.test(url.pathname)) return "/dashboard";
    if ((url.pathname === "/generators" || url.pathname.startsWith("/generators/")) && !labPaths.has(url.pathname)) return "/dashboard";
    return url.pathname + url.search + url.hash;
  } catch {
    return "/dashboard";
  }
}
