"use client";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import type { Product } from "@/lib/catalog";
import { coaAsset, reportsForStrength, type CoaReport } from "@/lib/coa";
import { ReportButton } from "./coa-directory";
import { RidgeLine } from "./ridge";

/** Reports come from the catalog manifest, so a newly added COA replaces its "coming soon" sheet by itself. */
export function HomeReports({
  products,
  reports,
  initialId,
}: {
  products: Product[];
  reports: CoaReport[];
  initialId: string;
}) {
  const [productId, setProductId] = useState(initialId);
  const product = products.find((p) => p.id === productId) ?? products[0];
  const [strength, setStrength] = useState(product.variants[0]?.massMg);
  const report = reportsForStrength(
    reports.filter((r) => r.productId === product.id),
    strength ?? 0,
  )[0];

  function choose(next: Product) {
    setProductId(next.id);
    setStrength(next.variants[0]?.massMg);
  }

  return (
    <div className="reports">
      <div className="reports-names" role="group" aria-label="Compound">
        {products.map((p) => (
          <button key={p.id} type="button" aria-pressed={p.id === product.id} onClick={() => choose(p)}>
            {p.name}
          </button>
        ))}
      </div>

      <div className="reports-detail">
        <div className="reports-sizes" role="group" aria-label={`${product.name} vial size`}>
          {product.variants.map((v) => (
            <button key={v.id} type="button" aria-pressed={v.massMg === strength} onClick={() => setStrength(v.massMg)}>
              {v.massMg} mg
            </button>
          ))}
        </div>
        <div aria-live="polite">
          {report ? (
            <>
              <p className="reports-purity">
                <strong>{report.purity}%</strong>
                <span>reported purity</span>
              </p>
              <dl>
                <div><dt>Net content</dt><dd>{report.netContentMg} mg</dd></div>
                <div><dt>Batch</dt><dd>{report.batch.replace(/^batch-/i, "")}</dd></div>
                <div><dt>Lab</dt><dd>{report.lab}</dd></div>
                <div><dt>Certified</dt><dd>{report.certifiedDate}</dd></div>
              </dl>
            </>
          ) : (
            <p className="reports-soon">
              <strong>Coming soon</strong>
              <span>The {product.name} {strength} mg report will be posted here.</span>
            </p>
          )}
        </div>
        <div className="reports-actions">
          {report && <ReportButton key={report.id} report={report} name={product.name} />}
          <a className="text-link" href={`/compounds/${product.id}/`}>
            View {product.name} <ArrowRight size={17} aria-hidden="true" />
          </a>
        </div>
      </div>

      <div className="reports-sheet">
        {report ? (
          <img
            key={report.id}
            src={coaAsset(report.id, "preview")}
            alt={`First page of the ${product.name} ${report.strengthMg} mg lab report`}
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className="reports-blank">
            <RidgeLine />
            <b>{product.name}</b>
            <span>{strength} mg</span>
            <em>Lab report coming soon</em>
          </div>
        )}
      </div>
    </div>
  );
}
