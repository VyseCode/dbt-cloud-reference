import { NextResponse } from "next/server";
import { apiError } from "@/lib/http";
import { getRun } from "@/lib/services";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const { id } = await params;
    return NextResponse.json({ run: await getRun(id) });
  } catch (error) {
    return apiError(error);
  }
}
