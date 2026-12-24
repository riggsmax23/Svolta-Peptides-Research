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
              <h2>
                {name} · {report.strengthMg} mg
              </h2>
            </div>
            <button autoFocus className="button outline" onClick={close}>
              Close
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
            Results describe the sample and batch in this report. We have not
            independently confirmed the report or that it applies to every
            Svolta vial.
          </p>
          <div className="coa-actions">
            <a
              className="button"
              href={coaAsset(report.id, "pdf")}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open original PDF
            </a>
            <a
              className="button outline"
              href={coaAsset(report.id, "pdf", true)}
              download
            >
              Download PDF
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
    <div className="strength-reports" id="documentation">
      <h2>{strength} mg lab report</h2>
      {matching.length ? (
        <>
          {matching.map((report) => (
            <div className="coa-batch" key={report.id}>
              <p>
                {report.purity && <strong>{report.purity}%</strong>}
                <span>
                  {report.purity && "Purity reported by "}{report.lab}
                  <br />
                  {report.batch} · {report.reportNumber}
                  {report.current ? " · Current batch" : ""}
                </span>
              </p>
              <ReportButton report={report} name={name} />
            </div>
          ))}
          <p className="coa-caveat">
            Covers the batch it names. We have not independently confirmed that
            it applies to every Svolta vial.
          </p>
        </>
      ) : (
        <p role="status">Coming soon.</p>
      )}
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
            placeholder="Compound, size or batch number"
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
      <div className="coa-table-wrap">
        <table className="coa-table">
          <caption>Lab reports by compound, vial size and batch</caption>
          <thead>
            <tr>
              <th scope="col">Compound</th>
              <th scope="col">Batch and report</th>
              <th scope="col">Measured content</th>
              <th scope="col">Purity</th>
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
                  {product.identity !== product.name && <small>{product.identity}</small>}
                </td>
                <td>
                  {report ? (
                    <>
                      {report.batch}
                      <span>{report.reportNumber}</span>
                      {report.current && (
                        <small>Current batch</small>
                      )}
                    </>
                  ) : (
                    "Coming soon"
                  )}
                </td>
                <td>
                  {report?.netContentMg
                    ? `${report.netContentMg} mg`
                    : "–"}
                </td>
                <td>{report?.purity ? `${report.purity}%` : "–"}</td>
                <td>
                  {report ? (
                    <ReportButton report={report} name={product.name} />
                  ) : (
                    <span className="coa-soon">Coming soon</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && (
        <p role="status" className="empty">No reports match. Try another compound or batch number.</p>
      )}
    </>
  );
}
