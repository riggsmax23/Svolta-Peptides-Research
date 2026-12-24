import { pageMetadata } from '@/lib/site-content';
export const metadata = pageMetadata("/compounds", "Research Compounds", "Shop Svolta’s research compounds and blends by vial size, with lab reports by batch. For laboratory research only.", false);
import { products } from "@/lib/db";
import { Collection } from "@/components/collection";
import { PageHead } from "@/components/page-head";

export default function Compounds() {
  return (
    <div className="page">
      <PageHead title="Research compounds" intro="Single compounds and blends, priced by vial size. Every order over $150 ships free." />
      <section className="section collection-page">
        <Collection products={products()} />
        <p className="catalog-caption">Illustrations shown. Payment by invoice.</p>
      </section>
    </div>
  );
}
