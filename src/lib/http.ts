import { NextResponse } from "next/server";
import { z } from "zod";
import { ServiceError } from "@/lib/services";

export async function readJson(request: Request) {
  try {
    return await request.json() as unknown;
  } catch {
    throw new ServiceError("Request body must be valid JSON.", 400);
  }
}

export function apiError(error: unknown) {
  if (error instanceof ServiceError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof z.ZodError) {
    return NextResponse.json({ error: error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  }
  console.error("API request failed:", error);
  return NextResponse.json({ error: "The local service encountered an error. Check MongoDB and try again." }, { status: 500 });
}
