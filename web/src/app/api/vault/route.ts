import { NextResponse } from "next/server";
import { getVaultStats } from "@/lib/vault.server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await getVaultStats(), { headers: { "cache-control": "public, max-age=10" } });
  } catch (e) {
    console.error("vault", e);
    return NextResponse.json({ error: "Couldn't read Elysium right now." }, { status: 502 });
  }
}
