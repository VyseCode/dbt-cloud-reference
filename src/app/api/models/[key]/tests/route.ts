import { NextResponse } from "next/server";
import { apiError, readJson } from "@/lib/http";
import { createModelTest, getModelTests } from "@/lib/services";
import { testCreateSchema } from "@/lib/validation";

type RouteContext = { params: Promise<{ key: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const { key } = await params;
    return NextResponse.json({ tests: await getModelTests(key) });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const { key } = await params;
    const body = testCreateSchema.parse(await readJson(request));
    return NextResponse.json({ test: await createModelTest(key, body) }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
