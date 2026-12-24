"use client";
import { useMemo, useState } from "react";
import { ArrowUpRight, Search } from "lucide-react";
import type { Product } from "@/lib/catalog";
import { money, priceLabel, startingPrice } from "@/lib/catalog";
import { Vial } from "./vial";
import { marketingContent } from "@/lib/marketing-content";

type Group = { id: string; label: string; includes: (product: Product) => boolean };
const groups: Group[] = [
  { id: "all", label: "All", includes: () => true },
  { id: "single", label: "Single compounds", includes: (p) => p.category === "Single compound" },
  { id: "blend", label: "Blends", includes: (p) => p.category === "Research blend" },
  ...marketingContent.researchCategories.map((area) => ({
    id: area.id,
    label: area.title,
    includes: (p: Product) => area.products.some((item) => item.id === p.id),
  })),
];
export function Collection({
  products,
  featured = false,
}: {
  products: Product[];
  featured?: boolean;
}) {
  const [group, setGroup] = useState(groups[0]);
  const [sort, setSort] = useState(featured ? "Featured" : "Name: A–Z");
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    // Homepage selections retain their editorial order and have no catalog controls.
    if (featured) return products;
    const list = products.filter(
      (p) =>
        group.includes(p) &&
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
  }, [products, featured, group, sort, query]);
  return (
    <>
      {!featured && (
        <div className="collection-bar">
          <div className="collection-groups" role="group" aria-label="Filter compounds">
            {groups.map((g) => (
              <button
                key={g.id}
                type="button"
                aria-pressed={group.id === g.id}
                aria-controls="compound-results"
                onClick={() => setGroup(g)}
              >
                {g.label}
              </button>
            ))}
          </div>
          <label className="collection-search">
            <Search size={17} aria-hidden="true" />
            <input
              type="search"
              aria-label="Search compounds"
              placeholder="Search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <select
            className="collection-sort"
            aria-label="Sort compounds"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option>Name: A–Z</option>
            <option>Name: Z–A</option>
            <option>Price: low to high</option>
            <option>Price: high to low</option>
          </select>
          <p className="sr-only" role="status">
            Showing {filtered.length} of {products.length} compounds
          </p>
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
          Nothing matches. Try another name or filter.
        </p>
      )}
    </>
  );
}
