import { NextResponse } from "next/server";
import { resetDb } from "@/lib/store";
import { DEMO_COURSE_ID } from "@/lib/demoData";
import { isLive } from "@/lib/butterbase";
import { seedDemoLive } from "@/lib/seed";
import { serverError } from "@/lib/http";
import { requireAdmin } from "@/lib/security";

// POST /api/demo/reset — restore the seeded CSC 413 demo state.
// LIVE: wipes + reseeds the demo course in Butterbase. DEMO: resets the store.
// Admin only: needs ADMIN_TOKEN (x-admin-token header); disabled in production
// until ADMIN_TOKEN is set.
export const runtime = "edge";

export async function POST(req: Request) {
  const denied = requireAdmin(req, "demo-reset", 5);
  if (denied) return denied;

  try {
    if (isLive()) {
      const { courseId } = await seedDemoLive();
      return NextResponse.json({ ok: true, courseId, mode: "butterbase" });
    }
    resetDb();
    return NextResponse.json({ ok: true, courseId: DEMO_COURSE_ID, mode: "demo" });
  } catch (err) {
    return serverError("demo reset", err);
  }
}
