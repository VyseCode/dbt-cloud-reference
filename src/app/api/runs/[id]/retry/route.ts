import { NextResponse } from "next/server";
import { apiError } from "@/lib/http";
import { retryRun } from "@/lib/services";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: RouteContext) {
  try {
    const { id } = await params;
    return NextResponse.json({ run: await retryRun(id) }, { status: 202 });
  } catch (error) {
    return apiError(error);
  }
}
