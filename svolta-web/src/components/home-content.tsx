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
            <a className="hero-vial-link hero-bpc" href="/compounds/bpc-157/" aria-label="BPC-157, 10 mg research vial" style={{ clipPath: "polygon(32.7% 20.7%, 24.8% 21.4%, 16.1% 23.5%, 10.8% 25.2%, 10.0% 26.4%, 10.4% 30.0%, 11.9% 32.2%, 12.7% 36.1%, 13.3% 36.7%, 15.1% 37.2%, 15.8% 38.3%, 15.9% 41.2%, 14.0% 43.3%, 13.0% 45.5%, 13.3% 51.0%, 19.6% 84.4%, 20.1% 85.7%, 20.8% 86.5%, 22.6% 87.0%, 25.0% 87.0%, 30.4% 86.2%, 40.5% 83.4%, 41.1% 82.4%, 43.3% 71.5%, 43.5% 69.5%, 39.8% 49.1%, 37.1% 44.8%, 34.3% 38.7%, 33.3% 35.3%, 34.0% 24.1%, 33.9% 21.8%)" }}>
              <img src="/brand/hero-bpc.webp" alt="Svolta BPC-157 10 mg research vial" width={1320} height={1200} decoding="async" />
            </a>
            <a className="hero-vial-link hero-reta" href="/compounds/glp-3-rt/" aria-label="Retatrutide, 10 mg research vial" style={{ clipPath: "polygon(57.2% 9.5%, 56.4% 9.8%, 55.4% 10.9%, 54.5% 14.8%, 54.5% 15.8%, 55.3% 17.2%, 55.2% 19.6%, 56.7% 22.0%, 56.7% 25.2%, 55.1% 27.3%, 50.8% 30.8%, 49.3% 35.1%, 43.7% 68.3%, 43.0% 70.1%, 40.7% 82.3%, 41.4% 83.3%, 44.5% 85.4%, 50.5% 87.5%, 61.7% 90.1%, 65.8% 90.7%, 69.6% 90.7%, 71.3% 90.1%, 72.0% 89.2%, 72.8% 87.4%, 80.5% 47.2%, 81.1% 40.3%, 79.8% 37.4%, 77.4% 34.8%, 77.3% 33.1%, 77.6% 31.5%, 78.6% 29.8%, 80.8% 29.2%, 81.5% 28.6%, 82.6% 23.6%, 84.4% 21.4%, 85.0% 16.4%, 84.5% 15.6%, 83.2% 14.9%, 74.7% 12.2%, 63.6% 10.1%)" }}>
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
