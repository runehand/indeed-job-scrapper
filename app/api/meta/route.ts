import { NextResponse } from "next/server";
import { getLastScrapedAt } from "@/lib/db";
import { formatLastUpdated, getRefreshSuggestion } from "@/lib/time";

export async function GET() {
  const lastScrapedAt = await getLastScrapedAt();
  return NextResponse.json({
    lastScrapedAt,
    lastUpdatedLabel: formatLastUpdated(lastScrapedAt),
    suggestion: getRefreshSuggestion(lastScrapedAt)
  });
}