import { ArrowRight } from "lucide-react";
import { Collection } from "@/components/collection";
import { HomeReports } from "@/components/home-reports";
import { RidgeDivider } from "@/components/ridge";
import { products, reports, settings } from "@/lib/db";
import { marketingContent } from "@/lib/marketing-content";
import type { SiteContent } from "@/lib/site-content";

export function HomeContent({ content }: { content: SiteContent }) {
  const catalog = products();
  const published = reports();
  const { offers, ordering, reports: reportCopy, heroText } = marketingContent.home;
  return (
    <div className={`home site-content font-${content.font} spacing-${content.spacing}`}>
      <section className="hero">
        <div className="hero-range" aria-hidden="true">
          <img className="hero-range-far" src="/brand/mountains-day.webp" alt="" width={2400} height={549} />
          <img className="hero-range-near" src="/brand/mountains-day.webp" alt="" width={2400} height={549} />
        </div>
        <div className="hero-copy">
          <h1>{settings().heroTitle}</h1>
          <p>{heroText}</p>
          <div className="hero-actions">
            <a className="button" href="/compounds/">Shop compounds</a>
            <a className="text-link" href="#lab-reports">
              See lab reports <ArrowRight size={17} aria-hidden="true" />
            </a>
          </div>
        </div>
        <div className="hero-art">
          <a className="hero-link" href="/compounds/" aria-label="Shop the compound catalog">
            <img
              className="hero-photo"
              src="/brand/hero-vials.webp"
              alt="Svolta BPC-157 and Retatrutide 10 mg research vials"
              width={1320}
              height={1200}
              fetchPriority="high"
              decoding="async"
            />
          </a>
        </div>
        <ul className="hero-offers" role="list">
          {offers.map((offer) => (
            <li key={offer.title}>
              <strong>{offer.title}</strong>
              <span>{offer.detail}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="section home-collection">
        <div className="section-heading">
          <h2>{content.collectionTitle}</h2>
          <a className="text-link" href="/compounds/">
            View all {catalog.length} compounds <ArrowRight size={17} aria-hidden="true" />
          </a>
        </div>
        <Collection products={catalog} featured />
        <p className="catalog-caption">Illustrations shown. Payment by invoice.</p>
      </section>

      <section className="home-reports" id="lab-reports">
        <div className="home-reports-heading">
          <h2>{reportCopy.title}</h2>
          <p>{reportCopy.intro}</p>
        </div>
        <HomeReports products={catalog} reports={published} initialId="bpc-157" />
        <p className="reports-note">
          {reportCopy.note} <a href="/coa/">Open the full library</a>
        </p>
        <RidgeDivider />
      </section>

      <section className="home-ordering">
        <img className="home-ordering-range" src="/brand/mountains-night.webp" alt="" width={2400} height={549} loading="lazy" decoding="async" />
        <div className="home-ordering-heading">
          <h2>{ordering.title}</h2>
          <a className="button light" href="/compounds/">Shop compounds</a>
        </div>
        <ol role="list">
          {ordering.steps.map((step) => (
            <li key={step.title}>
              <h3>{step.title}</h3>
              <p>{step.detail}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="home-disclaimer" id="research-disclaimer" aria-labelledby="research-disclaimer-title">
        <div className="home-disclaimer-inner">
          <h2 id="research-disclaimer-title">Research use only</h2>
          <div>
            {marketingContent.homeDisclaimer.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            <p className="home-disclaimer-age"><strong>{marketingContent.homeDisclaimer.ageRequirement}</strong></p>
          </div>
        </div>
      </section>
    </div>
  );
}
