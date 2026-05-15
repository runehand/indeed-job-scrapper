import { NextResponse } from "next/server";
import { createApifyToken, getAllStoredApifyTokens } from "@/lib/apify-tokens-db";

function maskToken(token: string) {
  if (!token) return "";
  if (token.length < 10) return "***";
  return `${token.slice(0, 4)}...${token.slice(-4)}`;
}

export async function GET() {
  const rows = await getAllStoredApifyTokens();
  return NextResponse.json({
    tokens: rows.map((x) => ({
      id: x.id,
      label: x.label,
      active: x.active,
      selected: x.selected,
      tokenPreview: maskToken(x.token),
      createdAt: x.createdAt,
      updatedAt: x.updatedAt
    }))
  });
}

export async function POST(req: Request) {
  const body = await req.json();
  if (!body?.token || typeof body.token !== "string") {
    return NextResponse.json({ error: "token is required" }, { status: 400 });
  }
  const result = await createApifyToken({ token: body.token, label: body.label || "" });
  return NextResponse.json({ ok: true, id: result.id });
}
