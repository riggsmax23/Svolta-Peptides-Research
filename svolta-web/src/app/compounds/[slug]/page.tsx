import { pageMetadata } from '@/lib/site-content';
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { products, researchArticle, reports } from "@/lib/db";
import { priceLabel, sizeLabel } from "@/lib/catalog";
import { ProductGallery } from "@/components/product-gallery";
import { ProductPurchase, VialSelectionProvider } from "@/components/cart-provider";
export const dynamicParams = false;
export function generateStaticParams() { return products().map(p => ({slug:p.id})); }
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const p = products().find((p) => p.id === slug);
  return pageMetadata(`/compounds/${slug}`, p ? p.name : 'Compound not found', p ? `${p.name} for laboratory research. Vial sizes, pricing and lab reports by batch.` : 'This compound is not in the Svolta catalog.', !p);
}
export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const all = products();
  const product = all.find((p) => p.id === slug);
  if (!product) notFound();
  const record = researchArticle(slug);
  const article =
    record?.article.status === "published" ? record.article : null;
  const overview = product.researchOverview || article?.overview;
  const productReports = reports().filter((report) => report.productId === product.id);
  const position = all.indexOf(product);
  const related = [1, 2, 3].map((step) => all[(position + step) % all.length]);
  return (
    <div className="page product-page">
      <VialSelectionProvider key={product.id} initialId={product.variants[0]?.id} options={product.variants}>
        <div className="product-top">
          <img className="page-head-range" src="/brand/mountains-day.webp" alt="" width={2400} height={549} decoding="async" />
          <a className="page-back" href="/compounds/">All compounds</a>
          <div className="product-detail">
            <ProductGallery key={product.id} product={product} />
            <div className="product-information">
              <h1>{product.name}</h1>
              {overview && <p className="product-description">{overview}</p>}
              <ProductPurchase key={product.id} name={product.name} options={product.variants} reports={productReports} />
            </div>
          </div>
        </div>
      </VialSelectionProvider>
      <section className="product-facts">
        <div>
          <h2>Details</h2>
          <dl>
            <div><dt>Identity</dt><dd>{product.identity}</dd></div>
            <div><dt>Vial sizes</dt><dd>{sizeLabel(product)}{product.category === "Research blend" && ", total blend"}</dd></div>
            {productReports.length > 0 && <div><dt>Form</dt><dd>Lyophilized powder</dd></div>}
            <div><dt>Storage</dt><dd>Sealed, protected from light. Refrigerate once reconstituted.</dd></div>
            <div><dt>Use</dt><dd>Laboratory research only. Not for human or veterinary use.</dd></div>
          </dl>
        </div>
        {article && (
          <div>
            <h2>Published research</h2>
            <ul className="product-references" role="list">
              {article.references.map((ref) => (
                <li key={ref.id}>
                  <a href={ref.url} target="_blank" rel="noopener noreferrer">{ref.authors}, {ref.year}</a>
                  <span>{ref.evidence}</span>
                </li>
              ))}
            </ul>
            <a className="text-link" href={`/research/${slug}/`}>
              Read the summary <ArrowRight size={17} aria-hidden="true" />
            </a>
          </div>
        )}
      </section>
      <section className="product-related">
        <h2>More compounds</h2>
        <ul role="list">
          {related.map((p) => (
            <li key={p.id}>
              <a href={`/compounds/${p.id}/`}>
                <img src={p.image} alt="" width={1200} height={1200} loading="lazy" decoding="async" />
                <b>{p.name}</b>
                <span>{priceLabel(p)}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
