import { type SiteContent } from "@/lib/site-content";
import { marketingContent } from "@/lib/marketing-content";
import { reports } from "@/lib/db";
import {
  ArrowUpRight,
  ArrowRight,
  Clock,
  Droplet,
  FileText,
  Truck,
} from "lucide-react";
import { products, settings } from "@/lib/db";
import { Collection } from "@/components/collection";
import { Fragment } from "react";
import { WhyChoose } from "./why-choose";
const promiseIcons: Record<string, typeof FileText> = {
  shipping: Truck,
  "bac-water": Droplet,
  delivery: Clock,
};

export function HomeContent({ content }: { content: SiteContent }) {
  const reportCount = reports().length;
  const p = products();
  const s = settings();
  const sections = {
    hero: (
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow">
            <span className="line" /> SVOLTA PEPTIDES RESEARCH
          </div>
          <h1>{s.heroTitle}</h1>
          <p>{s.heroText}</p>
          <div className="hero-actions">
            <a className="button" href="/compounds/">
              Explore compounds <ArrowUpRight size={19} />
            </a>
            <a className="link-arrow" href="/research/">
              Our approach <ArrowRight size={17} />
            </a>
            <a className="button" href="/coa/">View COAs <ArrowUpRight size={19}/></a>
          </div>
          <div className="hero-foot">
            <span>01 / THE RESEARCH COLLECTION</span>
            <span>LABORATORY USE ONLY</span>
          </div>
        </div>
        <div className="hero-art">
          <div className="hero-stage">
            <img className="hero-bg" src="/brand/hero-bg.webp" alt="" width={1320} height={1200} fetchPriority="high" decoding="async" />
            <a className="hero-vial-link hero-bpc" href="/compounds/bpc-157/" aria-label="BPC-157, 10 mg research vial" style={{ clipPath: "polygon(10.7% 25.3%, 10.0% 26.2%, 10.0% 28.1%, 13.3% 51.2%, 18.3% 78.3%, 20.0% 85.6%, 21.6% 86.8%, 25.3% 87.0%, 32.6% 85.8%, 41.6% 83.1%, 43.3% 84.8%, 47.0% 86.2%, 48.3% 80.6%, 48.3% 77.5%, 48.9% 77.1%, 51.1% 64.8%, 51.1% 53.5%, 46.1% 53.6%, 43.5% 69.4%, 39.8% 48.8%, 33.6% 21.2%, 33.1% 20.7%, 30.0% 20.7%, 25.1% 21.3%, 14.8% 23.8%)" }}>
              <img src="/brand/hero-bpc.webp" alt="Svolta BPC-157 10 mg research vial" width={1320} height={1200} decoding="async" />
            </a>
            <a className="hero-vial-link hero-reta" href="/compounds/glp-3-rt/" aria-label="Retatrutide, 10 mg research vial" style={{ clipPath: "polygon(57.0% 9.5%, 55.2% 11.3%, 49.2% 35.2%, 40.5% 83.3%, 46.5% 86.2%, 55.4% 88.8%, 64.8% 90.6%, 69.9% 90.7%, 71.2% 90.2%, 72.1% 89.2%, 74.2% 81.3%, 80.5% 47.4%, 85.1% 16.4%, 84.4% 15.5%, 75.9% 12.5%, 64.4% 10.2%)" }}>
              <img src="/brand/hero-reta.webp" alt="Svolta Retatrutide 10 mg research vial" width={1320} height={1200} decoding="async" />
            </a>
          </div>
        </div>
      </section>
    ),
    principles: (
      <section className="svolta-promise" id="svolta-promise" aria-labelledby="svolta-promise-title">
        <div className="svolta-promise-inner">
          <h2 id="svolta-promise-title">The <span>Svolta</span> Promise</h2>
          <p className="svolta-promise-intro">{marketingContent.homePromise.intro}</p>
          <ul className="svolta-promise-grid" role="list">
            {marketingContent.homePromise.cards.map((card) => {
              const Icon = promiseIcons[card.id] ?? FileText;
              return (
                <li className="svolta-promise-card" key={card.id}>
                  <span className="svolta-promise-label"><Icon size={15} aria-hidden="true" />{card.label}</span>
                  <h3>{card.title}</h3>
                  <div className="svolta-promise-value">
                    {card.value && <s>{card.value}</s>}
                    <strong>{card.offer}</strong>
                  </div>
                  <p>{card.description}</p>
                </li>
              );
            })}
          </ul>
        </div>
      </section>
    ),
    collection: (
      <section className="section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">THE COLLECTION / 01</span>
            <h2>{content.collectionTitle}</h2>
          </div>
          <a className="link-arrow" href="/compounds/">
            View all compounds <ArrowUpRight size={18} />
          </a>
        </div>
        <Collection products={p} featured />
        <p className="catalog-caption">
          Provisional catalog · Illustrations shown · Payment by invoice
        </p>
      </section>
    ),
    story: (
      <section className="brand-story">
        <span className="eyebrow">A NEW PERSPECTIVE ON RESEARCH</span>
        <h2>{content.storyTitle}</h2>
        <p>{content.storyText}</p>
        <a href="/about/" className="link-arrow">
          Discover Svolta <ArrowUpRight size={18} />
        </a>
        <div className="story-number">S / 01</div>
      </section>
    ),
    transparency: (
      <section className="transparency">
        <div>
          <span className="eyebrow">RESEARCH TRANSPARENCY</span>
          <h2>{content.transparencyTitle}</h2>
          <p>{content.transparencyText}</p>
          <p className="status-note">
            <i />{" "}
            {reportCount
              ? `${reportCount} published report(s). Inspect original batch documentation.`
              : "Documentation pending. No verified reports available yet."}
          </p>
        </div>
        <a className="button outline" href="/coa/">
          View COA Library <ArrowUpRight size={18} />
        </a>
      </section>
    ),
  };
  return (
    <div
      className={`site-content font-${content.font} spacing-${content.spacing}`}
    >
      {content.sections.map((id) => (
        <Fragment key={id}>
          <div>{sections[id]}</div>
          {id === "collection" && <WhyChoose />}
        </Fragment>
      ))}
      <section className="home-disclaimer" id="research-disclaimer" aria-labelledby="research-disclaimer-title">
        <div className="home-disclaimer-inner">
          <h2 id="research-disclaimer-title">Research Use Disclaimer</h2>
          {marketingContent.homeDisclaimer.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
          <p className="home-disclaimer-age"><strong>{marketingContent.homeDisclaimer.ageRequirement}</strong></p>
        </div>
      </section>
    </div>
  );
}
