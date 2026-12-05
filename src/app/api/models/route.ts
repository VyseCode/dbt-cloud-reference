import { NextResponse } from "next/server";
import { apiError, readJson } from "@/lib/http";
import { createModel, getModels } from "@/lib/services";
import { modelCreateSchema } from "@/lib/validation";

export async function GET() {
  try {
    return NextResponse.json({ models: await getModels() });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = modelCreateSchema.parse(await readJson(request));
    return NextResponse.json({ model: await createModel(body) }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
