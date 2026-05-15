import { NextResponse } from "next/server";
import { getApifyTokenStatusForToken } from "@/lib/apify";
import { getAllStoredApifyTokens } from "@/lib/apify-tokens-db";

export async function GET() {
  try {
    const tokens = await getAllStoredApifyTokens();
    const rows = await Promise.all(tokens.map(async (t) => {
      const tokenPreview = t.token.length < 10 ? "***" : `${t.token.slice(0, 4)}...${t.token.slice(-4)}`;
      const s = await getApifyTokenStatusForToken(t.token);
      return {
        id: t.id,
        label: t.label || "",
        active: t.active,
        selected: Boolean((t as any).selected),
        tokenPreview,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
        isValid: s?.isValid ?? false,
        username: s?.username || "",
        monthlyUsageCreditsUsd: s?.monthlyUsageCreditsUsd ?? null,
        monthlyUsageLimitUsd: s?.monthlyUsageLimitUsd ?? null,
        monthlyRemainingCreditsUsd: s?.monthlyRemainingCreditsUsd ?? null,
        error: s?.error || ""
      };
    }));

    return NextResponse.json({ rows });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Failed to fetch token status" }, { status: 500 });
  }
}
