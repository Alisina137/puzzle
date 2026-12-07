/** Safe ASCII HTTP header plus UTF-8 filename for international titles. */
export function pdfDisposition(title: string): string {
  const cleaned = title.replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, "_").trim().slice(0, 180) || "puzzle_book";
  const fallback = cleaned.replace(/[^\x20-\x7e]/g, "_").replace(/[^a-zA-Z0-9._ -]/g, "_");
  let encoded: string;
  try { encoded = encodeURIComponent(cleaned + ".pdf").replace(/['()*]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase()); } catch { return 'attachment; filename="' + fallback + '.pdf"'; }
  return 'attachment; filename="' + fallback + '.pdf"; filename*=UTF-8' + "''" + encoded;
}
