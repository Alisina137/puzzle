import { describe, it, expect } from "vitest";
import { pdfDisposition } from "../../../lib/pdf-disposition";

describe("PDF attachment headers", () => {
  it.each(["Animals", "معما", "Puzzle 🧩", "a\r\nInjected: header", 'quotes " \\ /', "", "\ud800", "a".repeat(255)])("accepts title %s", title => {
    const value = pdfDisposition(title);
    expect(() => new Response(new Uint8Array([1]), { headers: { "Content-Disposition": value } })).not.toThrow();
    expect(value).not.toMatch(/[\r\n]/);
    expect(value).toContain(".pdf");
  });
  it("preserves Unicode via RFC 5987", () => {
    expect(pdfDisposition("معما")).toContain(encodeURIComponent("معما.pdf"));
  });
});
