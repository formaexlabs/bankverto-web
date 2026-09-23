import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { jobId, password } = await req.json();
  if (typeof jobId !== "string") return NextResponse.json({ error: "jobId is required" }, { status: 400 });

  const { data: job, error } = await supabase
    .from("processing_jobs")
    .select("id,document_id,status,workspace_id")
    .eq("id", jobId)
    .eq("workspace_id", (await supabase.from("workspaces").select("id").eq("owner_id", user.id).limit(1).single()).data?.id ?? "")
    .single();

  if (error || !job) return NextResponse.json({ error: "Job not found" }, { status: 404 });

  const processingUrl = process.env.PROCESSING_API_URL;
  const processingSecret = process.env.PROCESSING_SHARED_SECRET;

  if (!processingUrl) {
    return NextResponse.json({ job, warning: "PROCESSING_API_URL is not configured" });
  }

  const response = await fetch(`${processingUrl.replace(/\/$/, "")}/v1/process/${job.id}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(processingSecret ? { "X-Processing-Secret": processingSecret } : {}),
    },
    body: JSON.stringify(password ? { password } : {}),
    cache: "no-store",
  });

  const payload = await response.json().catch(() => ({ error: "Invalid processing response" }));
  return NextResponse.json({ jobId: job.id, processing: payload }, { status: response.ok ? 200 : 502 });
}
