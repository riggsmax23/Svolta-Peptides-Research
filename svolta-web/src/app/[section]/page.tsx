import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { siteDocument, pageMetadata, contactEmail, inquiryHref } from "@/lib/site-content";
import { PageHead } from "@/components/page-head";
import { PolicyPage, type PolicySection } from "@/components/policy-page";

export const dynamicParams = false;
export function generateStaticParams() { return [...Object.keys(titles), ...Object.keys(policies)].map(section => ({section})); }

// About and Contact wording lives in src/data/catalog.json → documents.
const titles: Record<string, string> = { about: "About Svolta", contact: "Contact", "access-denied": "Research access is restricted" };
const policies: Record<string, { title: string; intro?: string; sections: PolicySection[] }> = {
  terms: {
    title: "Terms of use",
    intro: "How our research catalog, order requests and invoices work.",
    sections: [
      {title:"Research use only",body:"Our materials are for laboratory research only, not human, veterinary, therapeutic or diagnostic use. Scientific references describe published studies and do not verify Svolta material. We do not provide dosing or administration guidance."},
      {title:"Age and eligibility",body:"You must confirm that you are at least 21 and acknowledge research use. This is your own statement and does not verify identity, affiliation or eligibility. We review every request and may decline one we cannot fulfill appropriately."},
      {title:"Listings",body:"Product images are illustrations. Prices, vial sizes and availability are confirmed on your invoice. Lab reports describe the sample and batch they name, and should not be read as a claim about any other material."},
      {title:"Orders and invoices",body:"Completing checkout sends an unpaid request. It does not reserve stock, collect payment or confirm acceptance. We review availability, delivery eligibility and final charges, then email you an itemized invoice. Check it, and ask us about anything that looks wrong before you pay."},
      {title:"Payment",body:"Wait for the reviewed invoice. You pay separately through the business Venmo profile named on it, so verify the recipient and reference first. This website does not collect card or Venmo login details. Submitting a request does not mark it paid."},
      {title:"Shipping",body:"Orders with payment confirmed by 2 PM ET, Monday to Saturday, ship the same day. Later payments, and Sunday payments, ship the next shipping day. Orders over $150 ship free. Any shipping charge is itemized before you submit your request. The homepage describes what else comes with an order and the free replacement offer for late delivery."},
      {title:"Returns",body:"Returns are accepted when reported within 7 days of delivery. Email us with your order number. Contact us the same way about a delivery issue, a correction or a cancellation."},
      {title:"Accounts",body:"You need an account to submit an order request. Use your own email address and phone number, keep your password private, and tell us if you think someone else has used your account. We may close an account that is used to misuse the site."},
      {title:"Using this website",body:"Give accurate details for your own request. Do not misuse the site, submit automated spam, attempt unauthorized access or copy customer information. Tell us if a page, price or record looks incorrect."},
      {title:"Your rights and updates",body:"The Privacy and Cookie policies explain how we handle data. We update these pages when our practices change. These terms do not replace your legal rights."},
    ],
  },
  cookies: {
    title: "Cookie policy",
    intro: "Essential storage makes the site work. Analytics stays off unless you allow it.",
    sections: [
      {title:"Saved requests",body:"svolta_order_session is an HttpOnly, SameSite=Lax cookie, Secure on HTTPS, that lasts up to 30 days. It lets the same browser open its own saved request. It is not a payment credential."},
      {title:"Account sign-in",body:"svolta-auth is kept in local storage while you are signed in, and removed when you sign out."},
      {title:"Cart and research acknowledgment",body:"svolta-request-cart-v1 keeps your cart in local storage until you clear it, complete the request or clear browser storage. svolta-research-ack-v1 remembers your age and research acknowledgment for up to 30 days."},
      {title:"Privacy choice and checkout",body:"svolta-privacy-choice-v1 stores your analytics choice for 180 days. svolta-pending-request-key is session storage that prevents duplicate order requests and is removed after a successful submission."},
      {title:"Optional analytics",body:"Allow analytics turns on first-party counts of page views and actions. It sets no cookies and assigns no visitor ID, and it never includes form values, receipt references or customer records. Essential only prevents it, and so does a Global Privacy Control signal. Change your choice with Cookie preferences in the footer."},
      {title:"Hosting and browser controls",body:"Our hosting service may use its own necessary security cookies. You can block or delete storage in your browser, but your cart, sign-in and saved requests may stop working."},
    ],
  },
  accessibility: {
    title: "Accessibility",
    intro: "We want everyone to be able to use this site.",
    sections: [
      {title:"Reading and navigation",body:"Pages use landmarks, headings, a skip-to-content link, visible keyboard focus, descriptive link names and text alternatives for meaningful images."},
      {title:"Forms and dialogs",body:"Fields have visible labels, and errors and status messages are announced. Dialogs manage keyboard focus. Checkout needs JavaScript, so email us if a feature does not work for you."},
      {title:"Display",body:"Layouts adapt to small screens and browser zoom, and motion is reduced when your device asks for it."},
      {title:"Report a barrier",body:"Email us with the page, the feature and any assistive technology you use. This page describes our current features and is not a certification of full WCAG conformance."},
    ],
  },
};
export async function generateMetadata({ params }: { params: Promise<{ section: string }> }) {
 const { section } = await params;
 const title = section in policies ? policies[section].title : titles[section];
 const descriptions: Record<string, string> = {
  about: 'Svolta means turning point in Italian. We supply amino acid compounds for laboratory research with lab reports by batch.',
  contact: 'Email Svolta Peptide Research about a compound, a lab report or an order.',
  terms: 'Research-only use, order requests, invoices, payment, shipping and returns at Svolta.',
  cookies: 'Learn how Svolta uses essential browser storage and optional aggregate analytics, and how to change your privacy choices.',
  accessibility: 'Read about keyboard navigation, text alternatives, responsive layouts and how to report an accessibility barrier on the Svolta catalog.',
  'access-denied': 'Research catalog access requires an adult research-use acknowledgment. Public privacy and policy pages remain available.',
 };
 return pageMetadata(`/${section}`, title || 'Page not found', descriptions[section] || 'This page is not in the Svolta catalog.', !title || section === 'access-denied');
}
export default async function Section({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  if (section in policies) return <PolicyPage {...policies[section]} />;
  if (section === "about") {
    const { title, paragraphs: [meaning, ...rest] } = siteDocument("about").published!;
    return (
      <div className="page about">
        <PageHead night title={title} intro={meaning} />
        <section className="page-body about-body">
          {rest.map((paragraph) => <p className="page-lead" key={paragraph}>{paragraph}</p>)}
          <ul role="list">
            <li><a href="/compounds/"><b>Shop the catalog</b><span>Compounds and blends by vial size</span><ArrowRight size={20} aria-hidden="true" /></a></li>
            <li><a href="/coa/"><b>Read the lab reports</b><span>Original reports by batch</span><ArrowRight size={20} aria-hidden="true" /></a></li>
            <li><a href="/contact/"><b>Talk to us</b><span>Questions about a compound or an order</span><ArrowRight size={20} aria-hidden="true" /></a></li>
          </ul>
        </section>
      </div>
    );
  }
  if (section === "contact") {
    const { title, paragraphs: [intro, ...rest] } = siteDocument("contact").published!;
    return (
      <div className="page page-solo">
        <PageHead title={title} intro={intro}>
          {contactEmail && <a className="button" href={inquiryHref()}>Email Svolta</a>}
          {rest.map((paragraph) => <p className="page-note" key={paragraph}>{paragraph}</p>)}
        </PageHead>
      </div>
    );
  }
  if (section !== "access-denied") notFound();
  return (
    <div className="page page-solo">
      <PageHead title={titles[section]} intro="You must be at least 21 and acknowledge laboratory research use to enter.">
        <a className="button" href="/">Return to verification</a>
      </PageHead>
    </div>
  );
}
