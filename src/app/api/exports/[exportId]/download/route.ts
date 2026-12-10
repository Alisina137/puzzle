import { pdfDisposition } from "@/lib/pdf-disposition";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { ExportService } from "@/modules/export/export.service";
import fs from "fs";
import path from "path";

// GET /api/exports/[exportId]/download - Download an export
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ exportId: string }> },
) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { exportId } = await context.params;

    // Get export record
    const exportRecord = await prisma.export.findUnique({
      where: { id: exportId },
      include: {
        book: true,
        user: true,
      },
    });

    if (!exportRecord) {
      return Response.json({ error: "Export not found" }, { status: 404 });
    }

    // Verify ownership
    if (exportRecord.userId !== session.user.id || exportRecord.book.userId !== session.user.id) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    if (exportRecord.status !== "completed") {
      return Response.json(
        { error: "Export is not ready yet. Status: " + exportRecord.status },
        { status: 400 },
      );
    }

    if(exportRecord.format==="cover-asset"){const {downloadCover}=await import("@/modules/export/cover.service");try{const f=await downloadCover(session.user.id,exportRecord.bookId,exportId);return new Response(new Uint8Array(f.buffer),{headers:{"Content-Type":f.name.endsWith(".png")?"image/png":f.name.endsWith(".jpg")?"image/jpeg":f.name.endsWith(".zip")?"application/zip":"application/pdf","Content-Disposition":'attachment; filename="'+f.name+'"',"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});}catch{return Response.json({error:"Cover artifact unavailable"},{status:404});}}
    if(exportRecord.format==="studio-pdf"){const {downloadStudio,StudioExportError}=await import("@/modules/export/studio-export");try{const f=await downloadStudio(session.user.id,exportId,new URL(req.url).searchParams.get("file")||"interior");return new Response(new Uint8Array(f.buffer),{headers:{"Content-Type":"application/pdf","Content-Disposition":pdfDisposition(f.title),"Cache-Control":"private, no-store","Content-Length":String(f.buffer.length)}})}catch(e){return Response.json({error:e instanceof StudioExportError?e.message:"File unavailable"},{status:e instanceof StudioExportError?e.status:503})}}
    const filepath=ExportService.getDownloadPath(exportId);
    if(!filepath)return Response.json({error:"Export file is not on this computer. Open the book and export it again."},{status:404});
    const fileBuffer=await fs.promises.readFile(filepath).catch(error=>{
      if(error?.code==="ENOENT")return null;
      throw error;
    });
    if(!fileBuffer)return Response.json({error:"Export file is missing. Export the book again."},{status:404});
    if(fileBuffer.subarray(0,5).toString()!=="%PDF-" || !fileBuffer.subarray(-1024).includes(Buffer.from("%%EOF")) || (exportRecord.filesize!==null && exportRecord.filesize!==fileBuffer.length))return Response.json({error:"Export file is incomplete or corrupt. Export the book again."},{status:409});

    // Return file
    return new Response(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": pdfDisposition(exportRecord.book.title),
        "Cache-Control": "private, no-store",
        "Content-Length": fileBuffer.length.toString(),
      },
    });
  } catch (error: any) {
    console.error("Download error:", error);
    return Response.json(
      { error: "Failed to read export file" },
      { status: 500 },
    );
  }
}
