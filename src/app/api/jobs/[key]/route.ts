import { NextResponse } from "next/server";
import { apiError, readJson } from "@/lib/http";
import { updateJob } from "@/lib/services";
import { jobUpdateSchema } from "@/lib/validation";

type RouteContext = { params: Promise<{ key: string }> };

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const { key } = await params;
    const body = jobUpdateSchema.parse(await readJson(request));
    return NextResponse.json({ job: await updateJob(key, body) });
  } catch (error) {
    return apiError(error);
  }
}
