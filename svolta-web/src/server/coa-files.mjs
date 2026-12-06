import { open } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
export function byteRange(header, size) {
  if (!header) return { start: 0, end: size - 1, partial: false };
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) return null;
  let start = match[1]
    ? Number(match[1])
    : Math.max(0, size - Number(match[2]));
  let end = match[1]
    ? match[2]
      ? Math.min(Number(match[2]), size - 1)
      : size - 1
    : size - 1;
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    start > end ||
    start >= size
  )
    return null;
  return { start, end, partial: true };
}
export async function reportResponse(
  request,
  report,
  kind,
  archivePath = path.join(process.cwd(), "lib/coa-documents.zip"),
) {
  if (!report || !["pdf", "preview"].includes(kind))
    return new Response("Not found", { status: 404 });
  const pointer = report[kind];
  const file = await open(archivePath, "r");
  try {
    const { size } = await file.stat();
    if (
      !Number.isSafeInteger(pointer.offset) ||
      !Number.isSafeInteger(pointer.length) ||
      pointer.offset < 0 ||
      pointer.length <= 0 ||
      pointer.length > 20_000_000 ||
      pointer.offset + pointer.length > size
    )
      throw new Error("Invalid report bounds");
    const bytes = Buffer.alloc(pointer.length);
    let read = 0;
    while (read < bytes.length) {
      const result = await file.read(
        bytes,
        read,
        bytes.length - read,
        pointer.offset + read,
      );
      if (!result.bytesRead) throw new Error("Incomplete report");
      read += result.bytesRead;
    }
    if (createHash("sha256").update(bytes).digest("hex") !== pointer.sha256)
      throw new Error("Report integrity failed");
    const range = byteRange(request.headers.get("range"), bytes.length);
    const headers = new Headers({
      "Content-Type": kind === "pdf" ? "application/pdf" : "image/jpeg",
      "X-Content-Type-Options": "nosniff",
      "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=0, must-revalidate",
      ETag: `"${pointer.sha256}"`,
    });
    if (!range) {
      headers.set("Content-Range", `bytes */${bytes.length}`);
      return new Response(null, { status: 416, headers });
    }
    const { start, end, partial } = range;
    const download = new URL(request.url).searchParams.get("download") === "1";
    headers.set(
      "Content-Disposition",
      `${download ? "attachment" : "inline"}; filename="${report.id}.${kind === "pdf" ? "pdf" : "jpg"}"`,
    );
    headers.set("Content-Length", String(end - start + 1));
    if (partial)
      headers.set("Content-Range", `bytes ${start}-${end}/${bytes.length}`);
    return new Response(
      request.method === "HEAD" ? null : bytes.subarray(start, end + 1),
      { status: partial ? 206 : 200, headers },
    );
  } finally {
    await file.close();
  }
}
