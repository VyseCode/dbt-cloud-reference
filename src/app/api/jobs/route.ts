import { NextResponse } from "next/server";
import { apiError, readJson } from "@/lib/http";
import { createJob, getJobs } from "@/lib/services";
import { jobCreateSchema } from "@/lib/validation";

export async function GET() {
  try {
    return NextResponse.json({ jobs: await getJobs() });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = jobCreateSchema.parse(await readJson(request));
    return NextResponse.json({ job: await createJob(body) }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
