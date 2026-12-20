import { pageMetadata } from '@/lib/site-content';
import { ProductDocumentation } from "@/components/report-card";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { products, researchArticle, reports } from "@/lib/db";
import { money, priceLabel, sizeLabel } from "@/lib/catalog";
import { ProductGallery } from "@/components/product-gallery";
import { ProductPurchase, VialSelectionProvider } from "@/components/cart-provider";
import { ResearchOverview } from "@/components/references";
import { Vial } from "@/components/vial";
export const dynamicParams = false;
export function generateStaticParams() { return products().map(p => ({slug:p.id})); }
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const p = products().find((p) => p.id === slug);
  return pageMetadata(`/compounds/${slug}`, p ? p.name : 'Compound not found', p ? `${p.name} laboratory research catalog. View vial sizes, pricing, and documentation status.` : 'This compound is not in the Svolta catalog.', !p);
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
  const related = all.filter((p) => p.id !== slug).slice(0, 3);
  return (
    <div className="product-page">
      <div className="breadcrumb">
        <a href="/">HOME</a> / <a href="/compounds/">COMPOUNDS</a> /{" "}
        {product.name.toUpperCase()}
      </div>
      <VialSelectionProvider key={product.id} initialId={product.variants[0]?.id} options={product.variants}>
      <div className="product-detail">
        <ProductGallery key={product.id} product={product} />
        <div className="product-information">
          <span className="eyebrow">
            {product.category.toUpperCase()} / PROVISIONAL CATALOG
          </span>
          <h1>{product.name}</h1>
          <div className="product-spec-line">
            <span>
              {sizeLabel(product)}
              {product.category === "Research blend" && product.variants.length > 0 && (
                <span className="muted"> / total blend per vial</span>
              )}
            </span>
            <span className="availability">
              <i />
              Catalog entry · Specifications pending
            </span>
          </div>
          {product.variants.length > 0 ? (
            <dl className="vial-prices" aria-label="Price by vial size">
              {product.variants.map(option => (
                <div key={option.id}>
                  <dt>{option.massMg} mg</dt>
                  <dd>{money(option.priceCents)}</dd>
                </div>
              ))}
            </dl>
          ) : <p className="detail-price">Pricing pending</p>}
          <p className="product-description">{product.description}</p>
          <ProductPurchase key={product.id} name={product.name} options={product.variants} reports={reports().filter(report => report.productId === product.id)} />
          <ResearchOverview article={article} slug={slug} overview={product.researchOverview} />
          <div className="research-disclosure">
            FOR LABORATORY RESEARCH ONLY
            <br />
            <span>Not for human or veterinary use.</span>
          </div>
          <a href="#documentation" className="documentation-jump">
            Batch documentation <span>By strength ↗</span>
          </a>
        </div>
      </div>
      </VialSelectionProvider>
      <section className="scientific-details">
        <div>
          <span className="eyebrow">COMPOUND PROFILE / 01</span>
          <h2>A closer look.</h2>
          <p>
            Separate catalog specifications, published literature and verified
            documentary evidence.
          </p>
          {article && (
            <span className="evidence-pill">{article.evidenceLabel}</span>
          )}
        </div>
        <div className="detail-accordions">
          <details open>
            <summary>
              Scientific overview <span>+</span>
            </summary>
            <p>
              {product.researchOverview || article?.overview ||
                "Research content is in editorial draft. No scientific overview is published."}
            </p>
            {article && (
              <a className="link-arrow" href={`/research/${slug}/`}>
                Full reference and sources ↗
              </a>
            )}
          </details>
          <details>
            <summary>
              Compound identity <span>+</span>
            </summary>
            <p>{article?.identityText || product.identity}</p>
          </details>
          <details>
            <summary>
              Composition &amp; physical format <span>+</span>
            </summary>
            {product.composition.length > 0 && (
              <ul className="composition-list">
                {product.composition.map(component => (
                  <li key={component.name}>
                    <span>{component.name}</span>
                    {component.massMg !== undefined && <b>{component.massMg} mg</b>}
                  </li>
                ))}
              </ul>
            )}
            <p>
              Lyophilized powder in a sealed glass vial is the provisional
              development assumption. Actual supplier format and physical
              specifications have not been verified.
            </p>
            {product.category === "Research blend" && (
              <p>
                Component amounts are pending supplier confirmation. Listed vial
                sizes refer to the total blend.
              </p>
            )}
          </details>
          <details>
            <summary>
              Molecular characteristics <span>+</span>
            </summary>
            <p>
              {article?.molecularNotes ||
                "Supplier-specific molecular specifications are pending."}
            </p>
          </details>
          <details>
            <summary>
              Research references <span>+</span>
            </summary>
            {article ? (
              <>
                <p>
                  Primary literature is provided in the product-specific
                  Research Library. It does not certify the catalog material.
                </p>
                <ul className="compact-references">
                  {article.references.map((ref) => (
                    <li key={ref.id}>
                      <a
                        href={ref.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {ref.authors} · {ref.year} · {ref.evidence} ↗
                      </a>
                    </li>
                  ))}
                </ul>
                <a
                  className="link-arrow"
                  href={`/research/${slug}#references`}
                >
                  View full citations ↗
                </a>
              </>
            ) : (
              <p>References are in editorial draft.</p>
            )}
          </details>
          <details>
            <summary>
              Storage &amp; batch information <span>+</span>
            </summary>
            <p>
              No verified storage requirements or stability study are available.
              Batch documentation, when published, appears below. Instructions
              will be added only after evidence review. No lot or expiry values
              are inferred from the reference artwork.
            </p>
          </details>
        </div>
      </section>
      <ProductDocumentation productId={product.id} />
      <section className="related-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">CONTINUE EXPLORING</span>
            <h2>Within the collection.</h2>
          </div>
          <a href="/compounds/" className="link-arrow">
            All compounds ↗
          </a>
        </div>
        <div className="related-grid">
          {related.map((p) => (
            <a href={`/compounds/${p.id}/`} key={p.id}>
              <div className="related-art">
                <Vial product={p} />
              </div>
              <div>
                <b>{p.name}</b>
                <span>
                  {sizeLabel(p)} / {priceLabel(p)} ↗
                </span>
              </div>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
