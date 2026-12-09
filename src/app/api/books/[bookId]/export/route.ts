import {readBoundedJson,BodyLimitError} from "@/lib/bounded-body";
import { exportOptionsSchema, ExportIntegrityError } from "@/modules/pdf/export-options";
import { safeErrorCode } from "@/lib/read-retry";
import { pdfDisposition } from "@/lib/pdf-disposition";
import { NextRequest } from "next/server";
import { PDFGenerator } from "@/modules/pdf/pdf-generator";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ bookId: string }> },
) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { bookId } = await context.params;
    const parsed=exportOptionsSchema.safeParse(await readBoundedJson(req));
    if(!parsed.success)return Response.json({error:'Invalid export options'},{status:400});

    // Verify book ownership
    const book = await prisma.book.findUnique({
      where: { id: bookId },
      select: { userId: true, title: true, status: true },
    });

    if (!book) {
      return Response.json({ error: "Book not found" }, { status: 404 });
    }

    if (book.userId !== session.user.id) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    if (book.status !== "ready" && book.status !== "exported") {
      return Response.json(
        { error: "Book must be ready before exporting" },
        { status: 400 },
      );
    }

    // Generate PDF
    const result = await PDFGenerator.generateBookPDF(bookId, parsed.data, session.user.id);
    let historySaved=false;
    try {
      const {ExportService}=await import('@/modules/export/export.service');
      const record=await ExportService.createExport(bookId,session.user.id,parsed.data);
      await ExportService.generateExport(record.id,result.buffer);
      historySaved=true;
    } catch {console.warn('[Export] PDF generated; local export history not saved');}

    // Return PDF as file
    return new Response(new Uint8Array(result.buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": pdfDisposition(book.title),
        "Cache-Control": "private, no-store",
        "X-Export-History": historySaved ? "saved" : "unavailable",
        "Content-Length": result.buffer.length.toString(),
      },
    });
  } catch (error: any) {
    if(error instanceof BodyLimitError)return Response.json({error:error.message},{status:413});
    if(error instanceof ExportIntegrityError)return Response.json({error:error.message},{status:409});
    console.error("Export error:",safeErrorCode(error));
    return Response.json(
      { error: "PDF generation failed. Retry after checking the database connection." },
      { status: 500 },
    );
  }
}
