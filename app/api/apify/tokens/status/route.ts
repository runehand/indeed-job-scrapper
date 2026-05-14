import { NextResponse } from "next/server";
import { getApifyTokenStatuses } from "@/lib/apify";
import { getAllStoredApifyTokens } from "@/lib/apify-tokens-db";

export async function GET() {
  try {
    const [tokens, statuses] = await Promise.all([
      getAllStoredApifyTokens(),
      getApifyTokenStatuses()
    ]);

    const byPreview = new Map(statuses.map((s) => [s.tokenPreview, s]));
    const rows = tokens.map((t) => {
      const tokenPreview = t.token.length < 10 ? "***" : `${t.token.slice(0, 4)}...${t.token.slice(-4)}`;
      const s = byPreview.get(tokenPreview);
      return {
        id: t.id,
        label: t.label || "",
        active: t.active,
        tokenPreview,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
        isValid: s?.isValid ?? false,
        username: s?.username || "",
        monthlyUsageCreditsUsd: s?.monthlyUsageCreditsUsd ?? 0,
        monthlyUsageLimitUsd: s?.monthlyUsageLimitUsd ?? 0,
        error: s?.error || ""
      };
    });

    return NextResponse.json({ rows });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Failed to fetch token status" }, { status: 500 });
  }
}
