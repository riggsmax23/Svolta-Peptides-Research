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
            <a className="hero-vial-link hero-bpc" href="/compounds/bpc-157/" aria-label="BPC-157, 10 mg research vial" style={{ clipPath: "polygon(32.8% 20.8%, 21.9% 22.2%, 11.1% 25.4%, 10.2% 26.2%, 10.7% 30.4%, 12.0% 31.2%, 12.8% 35.8%, 13.8% 36.6%, 15.7% 36.8%, 16.3% 41.1%, 13.6% 44.7%, 13.2% 48.0%, 19.5% 82.8%, 20.4% 85.7%, 21.9% 86.7%, 26.0% 86.7%, 31.4% 85.8%, 41.6% 82.8%, 43.3% 75.5%, 42.5% 75.2%, 43.3% 69.8%, 39.6% 49.2%, 37.0% 45.2%, 33.0% 35.5%, 33.7% 22.1%)" }}>
              <img src="/brand/hero-bpc.webp" alt="Svolta BPC-157 10 mg research vial" width={1320} height={1200} decoding="async" />
            </a>
            <a className="hero-vial-link hero-reta" href="/compounds/glp-3-rt/" aria-label="Retatrutide, 10 mg research vial" style={{ clipPath: "polygon(57.0% 9.8%, 55.5% 11.2%, 54.7% 15.7%, 55.8% 16.3%, 55.3% 19.3%, 56.9% 21.6%, 56.9% 25.8%, 50.9% 30.8%, 49.5% 35.3%, 43.6% 69.8%, 44.5% 75.1%, 42.4% 75.2%, 40.7% 83.1%, 41.7% 82.8%, 44.6% 85.2%, 53.5% 88.1%, 64.7% 90.3%, 69.7% 90.4%, 71.1% 89.9%, 72.0% 88.9%, 72.8% 86.4%, 80.4% 46.8%, 80.8% 39.9%, 79.7% 37.7%, 77.2% 34.9%, 77.5% 30.5%, 77.9% 29.2%, 79.8% 29.2%, 81.3% 28.5%, 82.5% 22.5%, 84.2% 21.5%, 84.9% 16.8%, 84.2% 15.8%, 75.1% 12.6%, 64.8% 10.5%)" }}>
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
