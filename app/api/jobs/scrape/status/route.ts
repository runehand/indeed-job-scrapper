import { NextResponse } from "next/server";
import { getScrapeState } from "@/lib/scrape-status";

export async function GET() {
  return NextResponse.json(getScrapeState());
}