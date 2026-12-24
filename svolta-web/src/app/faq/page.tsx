import { ChevronDown } from "lucide-react";
import { PageHead } from "@/components/page-head";
import { marketingContent, faqAnswer } from "@/lib/marketing-content";
import { contactEmail, inquiryHref } from "@/lib/site-content";

export default function FaqPage() {
  const faq = marketingContent.faq;
  return (
    <div className="page">
      <PageHead title={faq.title} />
      <div className="page-body">
        {faq.categories
          .filter((category) => category.enabled && category.items.length > 0)
          .map((category) => (
            <section className="faq-group" key={category.id} aria-labelledby={`faq-${category.id}`}>
              <div>
                <h2 id={`faq-${category.id}`}>{category.title}</h2>
                {"link" in category && category.link && (
                  <a className="page-link" href={category.link.href}>{category.link.label}</a>
                )}
              </div>
              <div>
                {category.items.map((item) => (
                  <details key={item.id} name="faq">
                    <summary>
                      {item.question}
                      <ChevronDown size={20} strokeWidth={1.75} aria-hidden="true" />
                    </summary>
                    <p>{faqAnswer(item)}</p>
                  </details>
                ))}
              </div>
            </section>
          ))}
        <section className="faq-group" aria-labelledby="faq-contact">
          <h2 id="faq-contact">{faq.contact.title}</h2>
          <div>
            <p className="page-lead">{faq.contact.intro}</p>
            {contactEmail && <a className="button" href={inquiryHref()}>Email Svolta</a>}
          </div>
        </section>
      </div>
    </div>
  );
}
