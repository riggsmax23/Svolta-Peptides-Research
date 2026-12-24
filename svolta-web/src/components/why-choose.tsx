import {
  ArrowRight,
  FileCheck,
  FlaskConical,
  Layers3,
  MessageCircle,
  Shield,
  Tag,
} from "lucide-react";
import { products, reports } from "@/lib/db";
import { marketingContent, supplierCopy } from "@/lib/marketing-content";
const icons = {
  tag: Tag,
  flask: FlaskConical,
  shield: Shield,
  document: FileCheck,
  message: MessageCircle,
  layers: Layers3,
};

/** Names the compounds still waiting for a report, so the note disappears once every COA is in. */
function pendingReports() {
  const published = new Set(reports().map((r) => `${r.productId}/${r.strengthMg}`));
  const pending = products()
    .filter((p) => p.variants.some((v) => !published.has(`${p.id}/${v.massMg}`)))
    .map((p) => p.name);
  return pending.length ? ` Coming soon: ${pending.join(", ")}.` : "";
}

export function WhyChoose() {
  const content = marketingContent.whyChoose;
  return (
    <section className="home-why" id="why-svolta" aria-labelledby="why-svolta-title">
      <img className="home-why-range" src="/brand/mountains-night.webp" alt="" width={2400} height={549} loading="lazy" decoding="async" />
      <div className="home-why-heading">
        <div>
          <h2 id="why-svolta-title">{content.title} Svolta?</h2>
          <p>{content.intro}</p>
        </div>
        <a className="button light" href="/compounds/">Shop compounds</a>
      </div>
      <ul role="list">
        {content.cards.map((card) => {
          const copy =
            "supplierKey" in card && card.supplierKey
              ? supplierCopy(card.supplierKey)
              : card;
          if (!("title" in copy) || !("summary" in copy))
            throw new Error(`Missing card copy: ${card.id}`);
          const Icon = icons[card.icon as keyof typeof icons];
          return (
            <li key={card.id}>
              <Icon size={28} strokeWidth={1.5} aria-hidden="true" />
              <h3>{copy.title}</h3>
              <p>{copy.summary}{card.id === "purity" && pendingReports()}</p>
              {"href" in card && card.href && (
                <a className="text-link" href={card.href}>
                  {card.id === "documentation" ? "View documentation" : "Contact Svolta"}{" "}
                  <ArrowRight size={17} aria-hidden="true" />
                </a>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
