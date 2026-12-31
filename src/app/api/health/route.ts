import { NextResponse } from "next/server";
import { isFirebaseAdminConfigured } from "@/lib/firebase-admin";

export async function GET() {
  return NextResponse.json(
    {
      ok: true,
      mode: isFirebaseAdminConfigured() ? "firebase-admin-ready" : "prototype-local",
    },
    { headers: { "Cache-Control": "no-store, private" } },
  );
}
