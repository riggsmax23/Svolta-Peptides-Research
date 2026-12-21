import { z } from "zod";
export const assetPathSchema = z
  .string()
  .regex(/^\/brand\/[a-zA-Z0-9/_-]+\.(png|jpg|webp)$/);
const catalogId = z.string().regex(/^[a-z0-9-]+$/);
const vialOptionSchema = z.object({
  id: catalogId,
  massMg: z.number().positive().max(1000),
  priceCents: z.number().int().positive().max(1000000),
});
export const productSchema = z.object({
  id: catalogId,
  name: z.string().min(1).max(80),
  identity: z.string().max(200),
  variants: z.array(vialOptionSchema),
  category: z
    .string()
    .min(2)
    .max(60)
    .regex(/^[A-Za-z0-9][A-Za-z0-9 &()-]+$/),
  description: z.string().max(2000),
  researchOverview: z.string().min(1).max(1000).optional(),
  available: z.boolean(),
  composition: z.array(
    z.object({
      name: z.string().min(1).max(100),
      massMg: z.number().positive().optional(),
    }),
  ),
  gallery: z
    .array(z.object({ src: assetPathSchema, alt: z.string().min(1).max(200) }))
    .max(6)
    .default([]),
  image: z
    .string()
    .regex(/^\/brand\/[a-zA-Z0-9/_-]+\.(png|jpg|webp)$/)
    .or(z.literal("")),
  cardImage: z
    .string()
    .regex(/^\/brand\/[a-zA-Z0-9/_-]+\.(png|jpg|webp)$/)
    .or(z.literal(""))
    .default(""),
  imageFit: z.enum(["photo", "cutout"]).default("photo"),
});
export type Product = z.infer<typeof productSchema>;
export type VialOption = z.infer<typeof vialOptionSchema>;
type SeedProduct = Omit<Product, "variants" | "composition"> & {
  massMg: number;
  priceCents: number;
  composition: { name: string; massMg: number }[];
};
const entries = [
  ["glp-2-tz", "GLP-2 (TZ)", "tirzepatide", 5, 4999],
  ["bpc-157", "BPC-157", "BPC-157", 10, 4999],
  ["ghk-cu", "GHK-Cu", "GHK-Cu", 50, 3999],
  ["glp-3-rt", "GLP-3 (RT)", "retatrutide", 10, 6999],
  ["melanotan-1", "Melanotan-1", "Melanotan-1", 10, 3999],
  ["wolverine-stack", "Wolverine Stack", "BPC-157 + TB-500", 20, 8999],
  ["klow-stack", "KLOW Stack", "GHK-Cu + KPV + TB-500 + BPC-157", 80, 11999],
] as const;
export const seedProducts: SeedProduct[] = entries.map(
  ([id, name, identity, massMg, priceCents], i) => ({
    id,
    name,
    identity,
    massMg,
    priceCents,
    category: i > 4 ? "Research blend" : "Single compound",
    description:
      "Provisional laboratory research catalog entry. Supplier specifications and supporting documentation are pending review. Not for human or veterinary use.",
    available: false,
    image: "",
    cardImage: "",
    imageFit: "photo" as const,
    gallery: [],
    composition:
      i === 5
        ? [
            { name: "BPC-157", massMg: 10 },
            { name: "TB-500", massMg: 10 },
          ]
        : i === 6
          ? [
              { name: "GHK-Cu", massMg: 50 },
              { name: "KPV", massMg: 10 },
              { name: "TB-500", massMg: 10 },
              { name: "BPC-157", massMg: 10 },
            ]
          : [{ name: identity, massMg }],
  }),
);
export const settingsSchema = z.object({
  heroTitle: z.string().min(1).max(120),
  heroText: z.string().min(1).max(500),
  announcement: z.string().min(1).max(120),
  announcementEnabled: z.boolean(),
  shippingThresholdCents: z.number().int().min(0).max(1000000),
  navy: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  cyan: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});
export const defaultSettings: z.infer<typeof settingsSchema> = {
  heroTitle: "A brighter tomorrow starts with research.",
  heroText:
    "Explore a focused collection of research compounds, with a considered approach to scientific information and laboratory documentation.",
  announcement: "FREE SHIPPING ON ORDERS {threshold}+",
  announcementEnabled: true,
  shippingThresholdCents: 15000,
  navy: "#062640",
  cyan: "#00add0",
};
export const money = (cents: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    cents / 100,
  );
export function startingPrice(product: Product) {
  return product.variants.length ? Math.min(...product.variants.map(option => option.priceCents)) : null;
}
export function priceLabel(product: Product) {
  const price = startingPrice(product);
  if (price === null) return "Pricing pending";
  const highest = Math.max(...product.variants.map(option => option.priceCents));
  return highest === price ? money(price) : `${money(price)}–${money(highest)}`;
}
export function sizeLabel(product: Product) {
  return product.variants.length ? product.variants.map(option => option.massMg + " mg").join(" / ") : "Vial size pending";
}
export const VERIFICATION_KEY = "svolta-research-ack-v1";
export const ACK_DURATION = 30 * 24 * 60 * 60 * 1000;
export function validAcknowledgment(value: string | null, now = Date.now()) {
  if (!value) return false;
  const expires = Number(value);
  return (
    Number.isFinite(expires) && expires > now && expires <= now + ACK_DURATION
  );
}

export type CartItem = { productId: string; quantity: number };
export type ShopProduct = VialOption & { slug: string; name: string; available: boolean };
export function shopVariants(products: Product[]): ShopProduct[] {
  return products.flatMap(({ id: slug, name, available, variants }) =>
    variants.map(option => ({ ...option, slug, name, available })),
  );
}
export type Order = {
  id: string; createdAt: string; status: string; emailStatus: string;
  customer: { fullName: string; email: string; phone?: string; address1: string; address2: string; city: string; region: string; postalCode: string; country: string };
  items: { productId: string; name: string; massMg: number; quantity: number; unitPriceCents: number; availabilityConfirmed: boolean }[];
  estimatedSubtotalCents: number;
  estimatedShippingCents: number | null;
  customerId: string | null;
  invoice: null | { number: string; shippingCents: number; taxCents: number; totalCents: number; payment: { handle: string; recipientName: string }; senderEmail: string; supportEmail: string };
};
