import { NextResponse } from "next/server";
import { getJobs } from "@/lib/db";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const jobs = await getJobs({
    query: searchParams.get("query") || undefined,
    remote: searchParams.get("remote") || undefined,
    easyApply: searchParams.get("easyApply") || undefined,
    stack: searchParams.get("stack") || undefined,
    jobType: searchParams.get("jobType") || undefined
  });

  return NextResponse.json({ jobs });
}