import { NextResponse } from "next/server";
import { apiError, readJson } from "@/lib/http";
import { getModel, updateModel } from "@/lib/services";
import { modelUpdateSchema } from "@/lib/validation";

type RouteContext = { params: Promise<{ key: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const { key } = await params;
    return NextResponse.json({ model: await getModel(key) });
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const { key } = await params;
    const body = modelUpdateSchema.parse(await readJson(request));
    return NextResponse.json({ model: await updateModel(key, body) });
  } catch (error) {
    return apiError(error);
  }
}
