import { pageMetadata } from '@/lib/site-content';
export const metadata = pageMetadata("/research", "Research Library", "Published studies on the compounds in the Svolta catalog, with links to the original papers. For laboratory research only.", false);
import { ArrowRight } from "lucide-react";
import { products, researchArticles } from "@/lib/db";
import { visibleArticles } from "@/lib/research";
import { PageHead } from "@/components/page-head";

export default function Research() {
  const catalog = products();
  return (
    <div className="page">
      <PageHead title="Research library" intro="Published studies on the compounds we carry, with links to the original papers." />
      <section className="page-body">
        <ul className="research-list" role="list">
          {visibleArticles(researchArticles()).map((article) => (
            <li key={article.productId}>
              <a href={`/research/${article.productId}/`}>
                <h2>{catalog.find((p) => p.id === article.productId)!.name}</h2>
                <p>{article.summary}</p>
                <span>{article.evidenceLabel}</span>
                <ArrowRight size={20} aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
        <p className="page-note">
          These papers describe the materials their authors tested. They do not
          verify Svolta products. Not for human or veterinary use.
        </p>
      </section>
    </div>
  );
}
