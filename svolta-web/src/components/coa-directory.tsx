"use client";
import { ArrowUpRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { coaAsset, reportsForStrength, type CoaReport } from "@/lib/coa";
import type { VialOption, Product } from "@/lib/catalog";
export function ReportButton({
  report,
  name,
}: {
  report: CoaReport;
  name: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState("");
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.showModal();
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);
  function close() {
    dialog.current?.close();
    setOpen(false);
    setCopied("");
    opener.current?.focus();
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(report.searchCode || "");
      setCopied("Code copied");
    } catch {
      setCopied("Copy unavailable. Select and copy the code below.");
    }
  }
  return (
    <>
      <button
        ref={opener}
        className="button outline coa-view"
        onClick={() => setOpen(true)}
        aria-label={`View COA: ${name} ${report.strengthMg} mg ${report.batch}`}
      >
        View COA <ArrowUpRight size={15} aria-hidden="true"/>
      </button>
      {open && (
        <dialog
          className="coa-dialog"
          ref={dialog}
          aria-label={`${name} ${report.strengthMg} mg certificate of analysis`}
          onCancel={(event) => {
            event.preventDefault();
            close();
          }}
        >
          <div className="coa-dialog-head">
            <div>
              <span className="eyebrow">SUPPLIED LABORATORY REPORT</span>
              <h2>
                {name} · {report.strengthMg} mg
              </h2>
            </div>
            <button autoFocus className="button outline" onClick={close}>
              Close ×
            </button>
          </div>
          <dl className="coa-details">
            <div>
              <dt>Batch</dt>
              <dd>{report.batch}</dd>
            </div>
            <div>
              <dt>Report</dt>
              <dd>{report.reportNumber}</dd>
            </div>
            <div>
              <dt>Laboratory</dt>
              <dd>{report.lab}</dd>
            </div>
            <div>
              <dt>Reported purity</dt>
              <dd>{report.purity ? `${report.purity}%` : "Not supplied"}</dd>
            </div>
            <div>
              <dt>Reported content</dt>
              <dd>
                {report.netContentMg
                  ? `${report.netContentMg} mg`
                  : "Not supplied"}
              </dd>
            </div>
          </dl>
          {report.searchCode && (
            <div className="coa-code">
              Verification code: <code>{report.searchCode}</code>{" "}
              <button className="button outline" onClick={copy}>
                Copy code
              </button>
              <span role="status">{copied}</span>
            </div>
          )}
          <p className="coa-caveat">
            Results describe the sample and batch in this report. Authenticity
            and applicability to Svolta inventory have not been independently
            confirmed.
          </p>
          <div className="coa-actions">
            <a
              className="button"
              href={coaAsset(report.id, "pdf")}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open original PDF ↗
            </a>
            <a
              className="button outline"
              href={coaAsset(report.id, "pdf", true)}
              download
            >
              Download PDF ↓
            </a>
          </div>
          <img
            className="coa-preview"
            src={coaAsset(report.id, "preview")}
            alt={`First page of ${name} ${report.strengthMg} mg report ${report.reportNumber}. Open original PDF for the complete document.`}
          />
        </dialog>
      )}
    </>
  );
}
export function StrengthReports({
  reports,
  name,
  strength,
}: {
  reports: CoaReport[];
  name: string;
  strength: number;
}) {
  const matching = reportsForStrength(reports, strength);
  return (
    <div className="strength-reports">
      <h3>{strength} mg · Batch documentation</h3>
      {matching.length ? (
        matching.map((report) => (
          <div className="coa-batch" key={report.id}>
            <p>
              {report.batch} · {report.reportNumber}
              {report.current ? " · Current batch (designated)" : ""}
            </p>
            <ReportButton report={report} name={name} />
          </div>
        ))
      ) : (
        <p role="status">
          Documentation pending — no supplied report for {strength} mg.
        </p>
      )}
      <p className="muted">
        Reports apply only to the identified sample, strength and batch; they do
        not establish which batch will fulfill an order.
      </p>
    </div>
  );
}
export function CoaDirectory({
  reports,
  products,
}: {
  reports: CoaReport[];
  products: Product[];
}) {
  const [query, setQuery] = useState("");
  const [compound, setCompound] = useState("all");
  const rows = products
    .flatMap((product) =>
      product.variants.flatMap<{
        product: Product;
        variant: VialOption;
        report: CoaReport | undefined;
      }>((variant) => {
        const matching = reports.filter(
          (report) =>
            report.productId === product.id &&
            report.strengthMg === variant.massMg,
        );
        return matching.length
          ? matching.map((report) => ({ product, variant, report }))
          : [{ product, variant, report: undefined }];
      }),
    )
    .filter(
      ({ product, variant, report }) =>
        (compound === "all" || product.id === compound) &&
        `${product.name} ${product.identity} ${variant.massMg} ${report?.batch || ""} ${report?.reportNumber || ""}`
          .toLowerCase()
          .includes(query.toLowerCase().trim()),
    );
  return (
    <>
      <div className="coa-filters">
        <label>
          Search reports
          <input
            type="search"
            placeholder="Compound, strength, batch or report"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <label>
          Compound
          <select
            aria-label="Compound"
            value={compound}
            onChange={(event) => setCompound(event.target.value)}
          >
            <option value="all">All compounds</option>
            {products.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p role="status">
        {rows.length} matching {rows.length === 1 ? "entry" : "entries"}
      </p>
      <div className="coa-table-wrap">
        <table className="coa-table">
          <caption>Certificates by compound, vial strength and batch</caption>
          <thead>
            <tr>
              <th scope="col">Compound / strength</th>
              <th scope="col">Batch / report</th>
              <th scope="col">Reported content</th>
              <th scope="col">Reported purity</th>
              <th scope="col">Document</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ product, variant, report }) => (
              <tr key={report?.id || variant.id}>
                <td>
                  <a href={`/compounds/${product.id}/`}>{product.name}</a>
                  <span>
                    {variant.massMg} mg
                    {product.category === "Research blend" ? " total" : ""}
                  </span>
                  <small>{report?.identity || product.identity}</small>
                </td>
                <td>
                  {report ? (
                    <>
                      {report.batch}
                      <span>{report.reportNumber}</span>
                      {report.current && (
                        <small>Current batch (designated)</small>
                      )}
                    </>
                  ) : (
                    "Pending"
                  )}
                </td>
                <td>
                  {report?.netContentMg
                    ? `${report.netContentMg} mg`
                    : "Not supplied"}
                </td>
                <td>{report?.purity ? `${report.purity}%` : "Not supplied"}</td>
                <td>
                  {report ? (
                    <ReportButton report={report} name={product.name} />
                  ) : (
                    <span>Documentation pending</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && (
        <p>No reports match. Try a different search or compound.</p>
      )}
    </>
  );
}
