import { pageMetadata } from "@/lib/site-content";
import { reports, products } from "@/lib/db";
import { CoaDirectory } from "@/components/coa-directory";
import { PageHead } from "@/components/page-head";
export const metadata = pageMetadata(
  "/coa",
  "Certificates of Analysis",
  "Browse lab reports by compound, vial size and batch, and open the original PDFs.",
  false,
);
export default function CoaPage() {
  return (
    <div className="page coa-page">
      <PageHead title="Certificates of analysis" intro="Find a compound, then open the original lab report." />
      <section className="page-body">
        <CoaDirectory reports={reports()} products={products()} />
        <p className="coa-caveat">
          Figures come from the reports as supplied. Each report covers the
          sample it names. We have not independently confirmed the results or
          that they apply to every Svolta vial.
        </p>
      </section>
    </div>
  );
}
