import { NextResponse } from "next/server";
import { apiError, readJson } from "@/lib/http";
import { deleteModelTest, updateModelTest } from "@/lib/services";
import { testUpdateSchema } from "@/lib/validation";

type RouteContext = { params: Promise<{ key: string }> };

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const { key } = await params;
    const body = testUpdateSchema.parse(await readJson(request));
    return NextResponse.json({ test: await updateModelTest(key, body) });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    const { key } = await params;
    return NextResponse.json(await deleteModelTest(key));
  } catch (error) {
    return apiError(error);
  }
}
