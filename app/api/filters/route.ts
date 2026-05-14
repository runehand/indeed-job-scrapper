import { NextResponse } from "next/server";
import { getFilterValues } from "@/lib/db";

export async function GET() {
  return NextResponse.json(await getFilterValues());
}