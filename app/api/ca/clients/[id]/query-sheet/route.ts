import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { transactionWorkbook } from "@/lib/exports/workbook";
import { isUUID } from "@/lib/request-validation";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const s = await createClient();
  const {
    data: { user },
  } = await s.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: clientId } = await params;
  if (!isUUID(clientId)) return NextResponse.json({ error: "Invalid client ID" }, { status: 400 });

  const { data: client } = await s
    .from("ca_clients")
    .select("id, workspace_id, name")
    .eq("id", clientId)
    .maybeSingle();
  if (!client) return NextResponse.json({ error: "Client not found" }, { status: 404 });

  const { data: clientDocs } = await s
    .from("client_documents")
    .select("document_id")
    .eq("client_id", clientId);
  const docIds = (clientDocs || []).map((d) => d.document_id);

  let rows: any[] = [];
  if (docIds.length > 0) {
    const { data } = await s
      .from("transactions")
      .select("transaction_date, raw_narration, merchant_raw, humanized_description, description, amount, direction, currency, review_required, ca_flagged_for_query")
      .eq("workspace_id", client.workspace_id)
      .in("document_id", docIds)
      .or("ca_flagged_for_query.eq.true,review_required.eq.true")
      .order("transaction_date", { ascending: false })
      .limit(2000);
    rows = data || [];
  }

  const headers = [
    "Date",
    "Status",
    "Direction",
    "Amount",
    "Currency",
    "Bank Narration",
    "Plain-English Description",
    "Client Clarification / Remarks",
  ];

  const sheetRows = rows.map((r) => [
    String(r.transaction_date || ""),
    r.ca_flagged_for_query ? "FLAGGED" : "Needs Review",
    String(r.direction || ""),
    String(r.amount || "0"),
    String(r.currency || "INR"),
    String(r.raw_narration || r.merchant_raw || ""),
    String(r.humanized_description || r.description || ""),
    "",
  ]);

  const buffer = await transactionWorkbook(headers, sheetRows);
  const safeName = client.name.replace(/[^A-Za-z0-9_-]+/g, "_");
  return new NextResponse(Uint8Array.from(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${safeName}_Query_Sheet.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
