import {readBoundedJson,BodyLimitError} from "@/lib/bounded-body";
import { exportOptionsSchema, ExportIntegrityError } from "@/modules/pdf/export-options";
import {z} from "zod";
﻿import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { ExportService } from '@/modules/export/export.service';

// GET /api/exports - Get all exports for the current user
export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user?.id) {
      return Response.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const url = new URL(req.url);
    const bookId = url.searchParams.get('bookId');

    let exports;
    if (bookId) {
      // Verify book ownership
      const book = await prisma.book.findUnique({
        where: { id: bookId },
        select: { userId: true },
      });

      if (!book || book.userId !== session.user.id) {
        return Response.json(
          { error: 'Forbidden' },
          { status: 403 }
        );
      }

      exports = await ExportService.getExportHistory(bookId,session.user.id);
    } else {
      // Get all exports for the user
      exports = await prisma.export.findMany({
        where: { userId: session.user.id,book:{userId:session.user.id} },
        orderBy: { createdAt: 'desc' },
      });
    }

    return Response.json({ success: true, data: exports.map(e=>{const {options,...safe}=e as typeof e & {options?:unknown};const o=options as {studio?:number;plan?:{title:string;revision:string;layout:unknown;pages:unknown[]}}|undefined;return {...safe,...(o?.studio===1&&o.plan?{title:o.plan.title,revision:o.plan.revision,layout:o.plan.layout,pageCount:o.plan.pages.length}:{})}}) });
  } catch (error: any) {
    console.error('Error fetching exports:', error);
    return Response.json(
      { error: error.message || 'Failed to fetch exports' },
      { status: 500 }
    );
  }
}

// POST /api/exports - Create a new export
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user?.id) {
      return Response.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const parsed=exportOptionsSchema.extend({bookId:z.string().min(1)}).safeParse(await readBoundedJson(req));
    if(!parsed.success)return Response.json({error:'Invalid export options'},{status:400});
    const {bookId,pageSize,includeSolutions,solutionPlacement}=parsed.data;

    if (!bookId) {
      return Response.json(
        { error: 'Book ID is required' },
        { status: 400 }
      );
    }

    // Verify book ownership
    const book = await prisma.book.findUnique({
      where: { id: bookId },
      select: { userId: true, title: true, status: true },
    });

    if (!book) {
      return Response.json(
        { error: 'Book not found' },
        { status: 404 }
      );
    }

    if (book.userId !== session.user.id) {
      return Response.json(
        { error: 'Forbidden' },
        { status: 403 }
      );
    }

    if (book.status !== 'ready' && book.status !== 'exported') {
      return Response.json(
        { error: 'Book must be ready before exporting' },
        { status: 400 }
      );
    }

    // Create export record
    const exportRecord = await ExportService.createExport(bookId, session.user.id, {
      pageSize,
      includeSolutions,
      solutionPlacement,
    });

    const completed=await ExportService.generateExport(exportRecord.id);
    return Response.json({success:true,data:completed,message:'Export completed'},{status:201});
  } catch (error: any) {
    if(error instanceof BodyLimitError)return Response.json({error:error.message},{status:413});
    if(error instanceof ExportIntegrityError)return Response.json({error:error.message},{status:409});
    console.error('Error creating export:', error?.name);
    return Response.json(
      { error: 'Failed to create export; check connection and retry' },
      { status: 500 }
    );
  }
}
