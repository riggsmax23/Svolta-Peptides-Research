// Shipping shown in the cart and saved with each order request. Rates live in
// src/data/checkout.json → shipping. With no flat rate set, shipping is
// confirmed on the invoice instead.
export function shippingEstimate(subtotalCents, shipping) {
  const flat = shipping?.flatRateCents;
  if (!Number.isInteger(flat) || flat < 0) return null;
  const freeOver = shipping?.freeOverCents;
  return Number.isInteger(freeOver) && subtotalCents >= freeOver ? 0 : flat;
}
