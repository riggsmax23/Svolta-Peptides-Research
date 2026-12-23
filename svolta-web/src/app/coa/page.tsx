import { pageMetadata } from "@/lib/site-content";
import { reports, products } from "@/lib/db";
import { CoaDirectory } from "@/components/coa-directory";
export const metadata = pageMetadata(
  "/coa",
  "Certificates of Analysis",
  "Browse supplied laboratory reports by compound, vial strength and batch. Read original PDFs and reported analytical results.",
  false,
);
export default function CoaPage() {
  return (
    <section className="section research-index coa-page">
      <div className="breadcrumb">
        <a href="/">HOME</a> / CERTIFICATES OF ANALYSIS
      </div>
      <div className="library-heading">
        <span className="eyebrow">DOCUMENTATION / SVOLTA</span>
        <h1>
          Original evidence.
          <br />
          Clear provenance.
        </h1>
        <p>
          Explore supplied certificates by compound, strength and batch. View
          the report behind each result.
        </p>
      </div>
      <p className="coa-caveat">
        Figures are transcribed from the supplied laboratory reports, not
        independently verified results. Reports identify tested samples;
        applicability to Svolta inventory has not been independently confirmed.
        No current fulfillment batch is designated unless explicitly shown.
      </p>
      <CoaDirectory reports={reports()} products={products()} />
    </section>
  );
}
