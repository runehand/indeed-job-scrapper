import { NextResponse } from "next/server";
import { deleteApifyToken, setSelectedApifyToken, updateApifyToken } from "@/lib/apify-tokens-db";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json();

  if (body?.selected === true) {
    await setSelectedApifyToken(id);
    return NextResponse.json({ ok: true });
  }

  await updateApifyToken(id, {
    label: typeof body?.label === "string" ? body.label : undefined,
    active: typeof body?.active === "boolean" ? body.active : undefined
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await deleteApifyToken(id);
  return NextResponse.json({ ok: true });
}