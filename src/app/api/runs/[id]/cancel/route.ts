import { NextResponse } from "next/server";
import { apiError } from "@/lib/http";
import { cancelRun } from "@/lib/services";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: RouteContext) {
  try {
    const { id } = await params;
    return NextResponse.json({ run: await cancelRun(id) });
  } catch (error) {
    return apiError(error);
  }
}
