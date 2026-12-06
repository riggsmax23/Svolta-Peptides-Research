import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { byteRange, reportResponse } from "../src/server/coa-files.mjs";
const catalog = JSON.parse(
  await readFile(new URL("../src/data/catalog.json", import.meta.url)),
);
test("all supplied originals, previews, downloads and partial responses preserve manifest bytes", async () => {
  const archive = await readFile("lib/coa-documents.zip");
  for (const report of catalog.reports)
    for (const kind of ["pdf", "preview"]) {
      const p = report[kind];
      const original = archive.subarray(p.offset, p.offset + p.length);
      assert.equal(
        createHash("sha256").update(original).digest("hex"),
        p.sha256,
      );
      const response = await reportResponse(
        new Request("http://localhost/?download=1"),
        report,
        kind,
      );
      assert.equal(response.status, 200);
      assert.match(response.headers.get("content-disposition"), /^attachment/);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), original);
      const partial = await reportResponse(
        new Request("http://localhost/", { headers: { range: "bytes=0-99" } }),
        report,
        kind,
      );
      assert.equal(partial.status, 206);
      assert.deepEqual(
        Buffer.from(await partial.arrayBuffer()),
        original.subarray(0, 100),
      );
      const head = await reportResponse(
        new Request("http://localhost/", { method: "HEAD" }),
        report,
        kind,
      );
      assert.equal(head.headers.get("content-length"), String(p.length));
      assert.equal(await head.text(), "");
    }
});
test("invalid ranges, unknown assets and corrupt bounds fail closed", async () => {
  for (const value of [
    "bytes=1-0",
    "bytes=100-",
    "bytes=-0",
    "bytes=0-1,2-3",
    "garbage",
  ])
    assert.equal(byteRange(value, 100), null);
  assert.deepEqual(byteRange("bytes=-10", 100), {
    start: 90,
    end: 99,
    partial: true,
  });
  assert.equal(
    (await reportResponse(new Request("http://localhost"), null, "pdf")).status,
    404,
  );
  const report = catalog.reports[0];
  assert.equal(
    (
      await reportResponse(
        new Request("http://localhost", {
          headers: { range: "bytes=99999999-" },
        }),
        report,
        "pdf",
      )
    ).status,
    416,
  );
  await assert.rejects(
    reportResponse(
      new Request("http://localhost"),
      { ...report, pdf: { ...report.pdf, offset: 999999999 } },
      "pdf",
    ),
  );
  await assert.rejects(
    reportResponse(
      new Request("http://localhost"),
      { ...report, pdf: { ...report.pdf, sha256: "bad" } },
      "pdf",
    ),
  );
});
test("reports match only existing compound strengths and BPC-157 strengths have distinct originals", () => {
  for (const report of catalog.reports) {
    const product = catalog.products.find((p) => p.id === report.productId);
    assert.ok(product?.variants.some((v) => v.massMg === report.strengthMg));
  }
  const bpc = catalog.reports.filter((r) => r.productId === "bpc-157");
  assert.equal(bpc.length, 2);
  assert.notEqual(bpc[0].pdf.sha256, bpc[1].pdf.sha256);
  assert.equal(
    bpc.find((r) => r.strengthMg === 20).reportNumber,
    "KVR-2026-388A9E",
  );
});
test('missing strength stays pending rather than borrowing another strength report',async()=>{
 const {reportsForStrength}=await import('../src/lib/coa.ts');
 const tenOnly=catalog.reports.filter(r=>r.productId==='bpc-157'&&r.strengthMg===10);
 assert.equal(reportsForStrength(tenOnly,20).length,0);
 assert.equal(reportsForStrength(tenOnly,10).length,1);
});
