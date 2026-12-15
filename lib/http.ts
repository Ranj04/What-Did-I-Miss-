// =============================================================================
// Shared API-route response helpers.
// Upstream errors (Butterbase / gateway / messaging) can carry response bodies
// and request paths, so they are logged server-side and clients only ever see
// a generic message.
// =============================================================================

import { NextResponse } from "next/server";

export function serverError(context: string, err: unknown, status = 500): NextResponse {
  console.error(`[${context}]`, err);
  return NextResponse.json({ error: `${context} failed` }, { status });
}

export function badRequest(message: string): NextResponse {
  return NextResponse.json({ error: message }, { status: 400 });
}
