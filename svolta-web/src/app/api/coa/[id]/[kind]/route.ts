import snapshot from "@/data/catalog.json";
import { reportResponse } from "@/server/coa-files.mjs";
export const runtime = "nodejs";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; kind: string }> },
) {
  const { id, kind } = await params;
  const report = snapshot.reports.find((report) => report.id === id);
  if (!report || !["pdf", "preview"].includes(kind))
    return new Response("Not found", { status: 404 });
  try {
    return await reportResponse(request, report, kind);
  } catch {
    return new Response("Document temporarily unavailable", { status: 503 });
  }
}
export const HEAD = GET;
