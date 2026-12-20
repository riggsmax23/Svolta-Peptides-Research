"use client";
import { useMemo, useRef, useState } from "react";
import { ArrowUpRight, Check, Search, SlidersHorizontal } from "lucide-react";
import type { Product } from "@/lib/catalog";
import { money, priceLabel, startingPrice } from "@/lib/catalog";
import { Vial } from "./vial";
import { marketingContent } from "@/lib/marketing-content";
export function Collection({
  products,
  featured = false,
}: {
  products: Product[];
  featured?: boolean;
}) {
  const [filter, setFilter] = useState("All compounds");
  const [sort, setSort] = useState(featured ? "Featured" : "Name: A–Z");
  const [query, setQuery] = useState("");
  const [researchArea, setResearchArea] = useState("all");
  const resultSummary = useRef<HTMLDivElement>(null);
  const activeArea = marketingContent.researchCategories.find((area) => area.id === researchArea);
  function selectArea(id: string) {
    setResearchArea(id);
    setFilter("All compounds");
    setQuery("");
  }
  function showArea(id: string) {
    selectArea(id);
    // Let the updated results render before moving focus to their summary.
    requestAnimationFrame(() => {
      resultSummary.current?.focus({ preventScroll: true });
      resultSummary.current?.scrollIntoView({ block: "start" });
    });
  }
  const filtered = useMemo(() => {
    // Homepage selections retain their editorial order and have no catalog controls.
    if (featured) return products;
    const list = products.filter(
      (p) =>
        (!activeArea || activeArea.products.some((item) => item.id === p.id)) &&
        (filter === "All compounds" || p.category === filter) &&
        `${p.name} ${p.identity}`.toLowerCase().includes(query.toLowerCase().trim()),
    );
    const byName = (a: Product, b: Product) =>
      a.name.localeCompare(b.name, "en", { numeric: true });
    const byPrice = (a: Product, b: Product, direction: 1 | -1) => {
      const first = startingPrice(a);
      const second = startingPrice(b);
      if (first === null || second === null) {
        return Number(first === null) - Number(second === null) || byName(a, b);
      }
      return (first - second) * direction || byName(a, b);
    };
    switch (sort) {
      case "Price: low to high":
        return list.sort((a, b) => byPrice(a, b, 1));
      case "Price: high to low":
        return list.sort((a, b) => byPrice(a, b, -1));
      case "Name: A–Z":
        return list.sort(byName);
      case "Name: Z–A":
        return list.sort((a, b) => byName(b, a));
      default:
        return list;
    }
  }, [products, featured, activeArea, filter, sort, query]);
  return (
    <>
      {!featured && (
        <section className="research-picker" aria-labelledby="research-picker-title">
          <div className="research-picker-heading">
            <div>
              <span className="eyebrow">EXPLORE THE COLLECTION</span>
              <h2 id="research-picker-title" tabIndex={-1}>What are you researching?</h2>
            </div>
            {activeArea && <button type="button" className="research-picker-reset" onClick={() => showArea("all")}>View all compounds</button>}
          </div>
          <div className="research-picker-grid">
            {marketingContent.researchCategories.map((area, index) => {
              const members = area.products.filter((item) => products.some((p) => p.id === item.id));
              return (
                <button
                  type="button"
                  key={area.id}
                  className={`research-picker-card${researchArea === area.id ? " selected" : ""}`}
                  aria-pressed={researchArea === area.id}
                  aria-controls="compound-results"
                  onClick={() => showArea(area.id)}
                >
                  <span className="research-picker-top"><span>0{index + 1} / {members.length} compounds</span>{researchArea === area.id ? <span className="research-picker-selected"><Check size={14} aria-hidden="true" /> Selected</span> : <ArrowUpRight size={20} aria-hidden="true" />}</span>
                  <span className="research-picker-name">{area.title}</span>
                  <span className="research-picker-products">{members.map((item) => item.label).join(" · ")}</span>
                  <span className="research-picker-action">{researchArea === area.id ? "View results" : "Browse compounds"} <span aria-hidden="true">↓</span></span>
                </button>
              );
            })}
          </div>
        </section>
      )}
      {!featured && (
        <div className="collection-results" ref={resultSummary} tabIndex={-1}>
          <div role="status" aria-atomic="true">
            <h2>{activeArea?.title ?? "All compounds"}</h2>
            <p>{filtered.length === products.length
              ? `Showing all ${products.length} compounds`
              : `Showing ${filtered.length} of ${products.length} compounds`}</p>
          </div>
          {activeArea && <div className="collection-result-actions">
            <a href="#research-picker-title">Change category ↑</a>
            <button type="button" onClick={() => showArea("all")}>Clear category</button>
          </div>}
        </div>
      )}
      {!featured && (
        <div className="collection-tools">
          <div className="tabs" aria-label="Compound categories">
            {["All compounds", "Single compound", "Research blend"].map((f) => (
              <button
                key={f}
                type="button"
                className={filter === f ? "active" : ""}
                aria-pressed={filter === f}
                aria-controls="compound-results"
                onClick={() => setFilter(f)}
              >
                {f === "Single compound"
                  ? "Single compounds"
                  : f === "Research blend"
                    ? "Research blends"
                    : f}
              </button>
            ))}
          </div>
          <div className="search-sort">
            <label className="search">
              <Search size={16} />
              <input
                aria-label="Search compounds"
                placeholder="Search compounds"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <label className="sort">
              <SlidersHorizontal size={15} />
              <span>Sort by</span>
              <select
                aria-label="Sort compounds"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
              >
                <option>Featured</option>
                <option>Name: A–Z</option>
                <option>Name: Z–A</option>
                <option>Price: low to high</option>
                <option>Price: high to low</option>
              </select>
            </label>
          </div>
        </div>
      )}
      <div className="product-grid" id={featured ? undefined : "compound-results"}>
        {(featured ? filtered.slice(0, 4) : filtered).map((p, i) => (
          <article className="product-card" key={p.id}>
            <a
              className={`product-art${(p.cardImage || (p.imageFit === "cutout" && p.image)) ? " cutout-art" : ""}`}
              href={`/compounds/${p.id}/`}
              aria-label={`View ${p.name}`}
            >
              <Vial product={p} />
              <span className="art-action">
                <ArrowUpRight size={19} />
              </span>
            </a>
            <div className="card-info">
              <div className="card-info-top">
                <div className="card-id">
                  <a className="card-name" href={`/compounds/${p.id}/`}>{p.name}</a>
                  <span className="card-type">{p.category}</span>
                  <span className="card-chips">
                    {p.variants.map((v) => (
                      <a
                        className="card-chip"
                        key={v.id}
                        href={`/compounds/${p.id}/?mg=${v.massMg}`}
                        aria-label={`${p.name} ${v.massMg} mg, ${money(v.priceCents)}`}
                      >
                        {v.massMg} mg
                      </a>
                    ))}
                  </span>
                </div>
                <a className="card-price" href={`/compounds/${p.id}/`} aria-label={`${p.name} pricing ${priceLabel(p)}`}>
                  <small>{p.variants.length > 1 ? "Price range" : "Price"}</small>
                  <strong>{priceLabel(p).replace(/[–-]/g, " – ")}</strong>
                  <small>USD</small>
                </a>
              </div>
              <div className="card-buttons">
                <a className="card-btn solid" href={`/compounds/${p.id}/`} aria-label={`View details for ${p.name}`}>
                  View details <ArrowUpRight size={16} aria-hidden="true" />
                </a>
                <a className="card-btn outline" href={`/compounds/${p.id}/`} aria-label={`Select options for ${p.name}`}>
                  Select options
                </a>
              </div>
            </div>
          </article>
        ))}
      </div>
      {!filtered.length && (
        <p className="empty">
          No compounds match your search. Try another name or category.
        </p>
      )}
    </>
  );
}
