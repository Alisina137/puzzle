import {readBoundedJson,BodyLimitError} from "@/lib/bounded-body";
import {canManageSharedLibrary} from "@/lib/shared-library-access";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { ThemeCategoryService, CreateCategoryInput } from "@/modules/theme";
import { z } from "zod";

const createCategorySchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  icon: z.string().max(50).optional(),
});

export async function GET() {
  try {
    const categories = await ThemeCategoryService.getCategoriesWithCounts();
    
    return NextResponse.json({
      success: true,
      data: categories,
    });
  } catch (error) {
    if(error instanceof BodyLimitError)return NextResponse.json({success:false,error:error.message},{status:413});
    console.error("[API] Error fetching categories:", error);
    return NextResponse.json(
      {
        success: false,
        error: "Failed to fetch categories",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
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
    
    const validationResult = createCategorySchema.safeParse(body);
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

    const data = validationResult.data as CreateCategoryInput;
    const category = await ThemeCategoryService.createCategory(data);
    
    return NextResponse.json({
      success: true,
      data: category,
    }, { status: 201 });
  } catch (error) {
    if(error instanceof BodyLimitError)return NextResponse.json({success:false,error:error.message},{status:413});
    console.error("[API] Error creating category:", error);
    return NextResponse.json(
      {
        success: false,
        error: "Failed to create category",
      },
      { status: 500 }
    );
  }
}
