import { NextResponse } from "next/server";
import { apiError } from "@/lib/http";
import { getWorkspace } from "@/lib/services";

export async function GET() {
  try {
    return NextResponse.json(await getWorkspace());
  } catch (error) {
    return apiError(error);
  }
}
