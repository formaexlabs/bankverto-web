import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const jobId = body?.jobId;
  const password = body?.password;
  if (typeof jobId !== "string" || !jobId.trim()) return NextResponse.json({ error: "jobId is required" }, { status: 400 });
  if (password !== undefined && typeof password !== "string") return NextResponse.json({ error: "password must be a string" }, { status: 400 });
  if (typeof password === "string" && password.length > 512) return NextResponse.json({ error: "password is too long" }, { status: 400 });

  const { data: job, error } = await supabase
    .from("processing_jobs")
    .select("id,document_id,status,workspace_id")
    .eq("id", jobId)
    .single();

  if (error || !job) return NextResponse.json({ error: "Job not found" }, { status: 404 });

  const { data: caWorkspaces } = await supabase.rpc("get_user_ca_workspaces");
  const caWorkspace = (caWorkspaces || []).find((w: any) => w.workspace_id === job.workspace_id);
  if (caWorkspace) {
    if (caWorkspace.role !== "admin" && caWorkspace.role !== "owner") return NextResponse.json({ error: "Processing access denied" }, { status: 403 });
  } else {
    const { data: personal } = await supabase.from("workspaces").select("id").eq("id", job.workspace_id).eq("owner_id", user.id).eq("workspace_type", "personal").maybeSingle();
    if (!personal) return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  if (!["queued", "failed", "awaiting_input"].includes(job.status)) {
    return NextResponse.json({ error: "Job is not ready for processing" }, { status: 409 });
  }

  const processingUrl = process.env.PROCESSING_API_URL;
  const processingSecret = process.env.PROCESSING_SHARED_SECRET;
  if (!processingUrl || !processingSecret) return NextResponse.json({ error: "Processing service is not configured" }, { status: 503 });

  const response = await fetch(`${processingUrl.replace(/\/$/, "")}/v1/jobs/${job.id}/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Processing-Secret": processingSecret },
    body: JSON.stringify(password !== undefined ? { password } : {}),
    cache: "no-store",
  });

  const payload = await response.json().catch(() => ({ error: "Invalid processing response" }));
  if (!response.ok) return NextResponse.json({ jobId: job.id, processing: payload }, { status: 502 });

  try {
    const { send } = await import("@vercel/queue");
    await send("bankverto-processing", { jobId: job.id }, {
      idempotencyKey: job.id,
      retentionSeconds: 7 * 24 * 60 * 60,
    });
  } catch {
    return NextResponse.json({ error: "Processing queue unavailable" }, { status: 503 });
  }

  return NextResponse.json({ jobId: job.id, processing: payload, queued: true }, { status: 200 });
}
