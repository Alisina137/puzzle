import {readBoundedJson,BodyLimitError} from "@/lib/bounded-body";
import {canManageSharedLibrary} from "@/lib/shared-library-access";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { ThemeService } from "@/modules/theme";
import { z } from "zod";

const addWordsSchema = z.object({
  words: z.array(z.string().min(1).max(50)).min(1).max(500),
});

const removeWordsSchema = z.object({
  wordIds: z.array(z.string().min(1)).min(1).max(500),
});

export async function POST(
  request: NextRequest,
  { params: routeParams }: { params: Promise<{ id: string }> }
) {
  const params = await routeParams;
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }
    if(!canManageSharedLibrary(session.user.email))return NextResponse.json({success:false,error:"Shared library administration is not enabled for this account"},{status:403});

    const body = await readBoundedJson(request);
    
    const validationResult = addWordsSchema.safeParse(body);
    if (!validationResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Validation failed",
          details: validationResult.error.issues,
        },
        { status: 400 }
      );
    }

    const theme = await ThemeService.addWordsToTheme(
      params.id,
      validationResult.data.words
    );
    
    if (!theme) {
      return NextResponse.json(
        { success: false, error: "Theme not found" },
        { status: 404 }
      );
    }
    
    return NextResponse.json({
      success: true,
      data: theme,
      message: `${validationResult.data.words.length} words added successfully`,
    });
  } catch (error) {
    if(error instanceof BodyLimitError)return NextResponse.json({success:false,error:error.message},{status:413});
    console.error("[API] Error adding words to theme:", error);
    return NextResponse.json(
      {
        success: false,
        error: "Failed to add words",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params: routeParams }: { params: Promise<{ id: string }> }
) {
  const params = await routeParams;
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }
    if(!canManageSharedLibrary(session.user.email))return NextResponse.json({success:false,error:"Shared library administration is not enabled for this account"},{status:403});

    const body = await readBoundedJson(request);
    
    const validationResult = removeWordsSchema.safeParse(body);
    if (!validationResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Validation failed",
          details: validationResult.error.issues,
        },
        { status: 400 }
      );
    }

    const theme = await ThemeService.removeWordsFromTheme(
      params.id,
      validationResult.data.wordIds
    );
    
    if (!theme) {
      return NextResponse.json(
        { success: false, error: "Theme not found" },
        { status: 404 }
      );
    }
    
    return NextResponse.json({
      success: true,
      data: theme,
      message: `${validationResult.data.wordIds.length} words removed successfully`,
    });
  } catch (error) {
    if(error instanceof BodyLimitError)return NextResponse.json({success:false,error:error.message},{status:413});
    console.error("[API] Error removing words from theme:", error);
    return NextResponse.json(
      {
        success: false,
        error: "Failed to remove words",
      },
      { status: 500 }
    );
  }
}
