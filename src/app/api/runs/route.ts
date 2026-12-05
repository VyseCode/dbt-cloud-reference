import { NextResponse } from "next/server";
import { apiError, readJson } from "@/lib/http";
import { createRun, getRuns } from "@/lib/services";
import { runCreateSchema } from "@/lib/validation";

export async function GET() {
  try {
    return NextResponse.json({ runs: await getRuns() });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = runCreateSchema.parse(await readJson(request));
    return NextResponse.json({ run: await createRun(body) }, { status: 202 });
  } catch (error) {
    return apiError(error);
  }
}
