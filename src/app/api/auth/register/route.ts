import { z } from "zod";
import { safeErrorCode } from "@/lib/read-retry";
import { NextResponse } from 'next/server';
import { createUser } from '@/lib/user';

export async function POST(request: Request) {
  try {
    const input=z.object({name:z.string().trim().max(100).optional(),email:z.string().trim().email().max(254),password:z.string().min(6).refine(v=>Buffer.byteLength(v,'utf8')<=72)}).safeParse(await request.json().catch(()=>null));
    if(!input.success)return NextResponse.json({message:'Invalid registration details'},{status:400});
    const {name,email,password}=input.data;

    if (!email || !password) {
      return NextResponse.json(
        { message: 'Email and password are required' },
        { status: 400 }
      );
    }

    const user = await createUser(email, password, name);

    return NextResponse.json(
      {
        message: 'User created successfully',
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
        },
      },
      { status: 201 }
    );
  } catch (error: any) {
    return NextResponse.json(
      { message: safeErrorCode(error)==='P2002' || error?.message==='User already exists with this email' ? 'An account with this email already exists' : 'Registration unavailable; please retry' },
      { status: safeErrorCode(error)==='P2002' || error?.message==='User already exists with this email' ? 409 : 503 }
    );
  }
}