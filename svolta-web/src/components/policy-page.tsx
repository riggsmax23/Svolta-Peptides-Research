import { PageHead } from "./page-head";
import { contactEmail, inquiryHref, website } from "@/lib/site-content";

export type PolicySection = { title: string; body: string };
const policies = [
  ["/privacy/", "Privacy policy"],
  ["/terms/", "Terms of use"],
  ["/cookies/", "Cookie policy"],
  ["/accessibility/", "Accessibility"],
];

export function PolicyPage({ title, intro, sections }: { title: string; intro?: string; sections: PolicySection[] }) {
  const updated = new Date(`${website.updatedAt}T12:00:00Z`).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });
  return (
    <div className="page">
      <PageHead title={title} intro={intro} />
      <div className="page-body policy">
        <nav className="policy-nav" aria-label="Policies">
          {policies.map(([href, label]) => (
            <a key={href} href={href} aria-current={label === title ? "page" : undefined}>{label}</a>
          ))}
        </nav>
        <div>
          {sections.map((section) => (
            <section key={section.title}>
              <h2>{section.title}</h2>
              <p>{section.body}</p>
            </section>
          ))}
          <p className="page-note">
            Questions? Email <a href={inquiryHref()}>{contactEmail}</a>. Last updated {updated}.
          </p>
        </div>
      </div>
    </div>
  );
}
