// Shipping charged at checkout and saved with each order request. Rates live in
// src/data/checkout.json → shipping. With no flat rate set, shipping is
// confirmed on the invoice instead. "Free over" means strictly more than the
// amount, because that is how the offer is advertised.
export function shippingEstimate(subtotalCents, shipping) {
  const flat = shipping?.flatRateCents;
  if (!Number.isInteger(flat) || flat < 0) return null;
  const freeOver = shipping?.freeOverCents;
  return Number.isInteger(freeOver) && subtotalCents > freeOver ? 0 : flat;
}
// What a saved order comes to: the invoice total once there is one, otherwise
// items plus the shipping shown at checkout.
export function orderTotalCents(order) {
  return order.invoice?.totalCents ?? order.estimatedSubtotalCents + (order.estimatedShippingCents ?? 0);
}
