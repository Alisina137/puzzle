import {readBoundedJson,BodyLimitError} from "@/lib/bounded-body";
import {canManageSharedLibrary} from "@/lib/shared-library-access";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { ThemeService } from "@/modules/theme";
import { z } from "zod";

const duplicateThemeSchema = z.object({
  newName: z.string().min(1).max(100),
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

    const validationResult = duplicateThemeSchema.safeParse(body);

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

    const theme = await ThemeService.duplicateTheme(
      params.id,
      validationResult.data.newName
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
      message: "Theme duplicated successfully",
    });
  } catch (error) {
    if(error instanceof BodyLimitError)return NextResponse.json({success:false,error:error.message},{status:413});
    console.error("[API] Error duplicating theme:", error);

    return NextResponse.json(
      {
        message: "Failed to duplicate theme",
      },
      { status: 500 }
    );
  }
}
