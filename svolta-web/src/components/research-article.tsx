import type { ResearchArticle } from "@/lib/research";
import type { Product } from "@/lib/catalog";
import { CitationLinks, References } from "./references";
import { PageHead } from "./page-head";
export function ResearchArticleView({
  article,
  product,
}: {
  article: ResearchArticle;
  product: Product;
}) {
  return (
    <div className="page">
      <PageHead
        title={product.name}
        intro={article.summary}
        back={{ href: "/research/", label: "Research library" }}
      />
      <div className="page-body article-layout">
        <div className="article-body">
          {article.image && (
            <figure className="article-image">
              <img src={article.image.src} alt={article.image.alt} loading="lazy" decoding="async" width={1000} height={600} />
              <figcaption>{article.image.caption}</figcaption>
            </figure>
          )}
          <section id="identity">
            <h2>Identity</h2>
            <p>{article.identityText}</p>
          </section>
          {article.sections.map((section) => {
            const paragraphs = section.body.split("\n\n");
            return (
              <section key={section.id} id={section.id}>
                <h2>{section.title}</h2>
                {paragraphs.map((paragraph, index) => (
                  <p key={index}>
                    {paragraph}
                    {index === paragraphs.length - 1 && (
                      <CitationLinks
                        ids={section.citationIds}
                        references={article.references}
                      />
                    )}
                  </p>
                ))}
              </section>
            );
          })}
          <References article={article} />
          <p className="page-note">
            These papers describe the materials their authors tested. They do
            not verify the identity, purity or suitability of any Svolta vial.
            Not for human or veterinary use. No treatment, dosing or
            administration guidance is provided. Sources checked{" "}
            {article.reviewedAt}.
          </p>
        </div>
        <aside className="article-product">
          <img src={product.image} alt="" width={1200} height={1200} loading="lazy" decoding="async" />
          <a className="button" href={`/compounds/${product.id}/`}>View {product.name}</a>
        </aside>
      </div>
    </div>
  );
}
