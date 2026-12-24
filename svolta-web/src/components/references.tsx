import type { Citation, ResearchArticle } from "@/lib/research";
export function CitationLinks({
  ids,
  references,
}: {
  ids: string[];
  references: Citation[];
}) {
  return (
    <span className="citation-links">
      {ids.map((id) => {
        const index = references.findIndex((r) => r.id === id);
        return index < 0 ? null : (
          <a key={id} href={`#ref-${id}`} aria-label={`Reference ${index + 1}`}>
            [{index + 1}]
          </a>
        );
      })}
    </span>
  );
}
export function References({ article }: { article: ResearchArticle }) {
  return (
    <section className="references" id="references">
      <h2>References</h2>
      <ol>
        {article.references.map((ref) => (
          <li id={`ref-${ref.id}`} key={ref.id}>
            <div className="source-meta">
              <span>{ref.evidence}</span>
              <span>
                {ref.year} / {ref.authors}
              </span>
            </div>
            <a href={ref.url} target="_blank" rel="noopener noreferrer">
              {ref.title}
            </a>
            {ref.doi && <small>DOI: {ref.doi}</small>}
          </li>
        ))}
      </ol>
    </section>
  );
}
