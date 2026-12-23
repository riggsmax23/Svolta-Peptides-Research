import type { Product } from "@/lib/catalog";
export function Vial({
  product,
  large = false,
  strength = product.variants[0]?.massMg,
}: {
  product: Product;
  large?: boolean;
  strength?: number;
}) {
  const mass = strength === undefined ? undefined : `${strength} mg${product.category === "Research blend" ? " total" : ""}`;
  const photo = product.cardImage || product.image;
  const cutout = Boolean(product.cardImage) || product.imageFit === "cutout";
  if (photo)
    return (
      <img
        className={`product-photo${cutout ? " cutout" : ""}`}
        src={photo}
        alt={`${product.name} supplied catalog image`}
        loading={large ? 'eager' : 'lazy'}
        decoding="async"
        width={1200}
        height={1200}
      />
    );
  return (
    <div
      className={`vial-scene ${large ? "large" : ""}`}
      role="img"
      aria-label={`Illustrated ${product.name}${mass ? `, ${mass}` : ""} vial. Design placeholder, not manufactured inventory.`}
    >
      <div className="vial-shadow" />
      <div className="vial">
        <div className="cap" />
        <div className="neck" />
        <div className="glass">
          <div className="vial-label">
            <span className="brand-lockup" aria-hidden="true">
              <img src="/brand/wordmark.png" alt="" width={468} height={210} decoding="async" />
            </span>
            <strong>{product.name}</strong>
            {mass && <span className="vial-mass">{mass}</span>}
            <div className="mountains" aria-hidden="true" />
            <em>RESEARCH USE ONLY</em>
          </div>
        </div>
      </div>
      <span className="illustration-note">DESIGN ILLUSTRATION</span>
    </div>
  );
}
