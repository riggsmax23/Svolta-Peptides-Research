'use client';
import { createContext, useContext, useEffect, useState } from 'react';
import { ArrowUpRight, Check, Plus } from 'lucide-react';
import { money, type CartItem, type ShopProduct, type VialOption } from '@/lib/catalog';
import { StrengthReports } from './coa-directory';
import type { CoaReport } from '@/lib/coa';
const CART_KEY = 'svolta-request-cart-v1';
const MAX_CART_QUANTITY = 20;
type Cart = { items: CartItem[]; products: ShopProduct[]; ready: boolean; count: number; add: (id: string, quantity?: number) => void; setQuantity: (id: string, quantity: number) => void; clear: () => void };
const Context = createContext<Cart | null>(null);
export function CartProvider({ products, children }: { products: ShopProduct[]; children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(CART_KEY) ?? '[]');
      if (Array.isArray(saved)) setItems(saved.filter(i => products.some(p => p.id === i?.productId) && Number.isInteger(i.quantity) && i.quantity >= 1 && i.quantity <= MAX_CART_QUANTITY).slice(0, 20));
    } catch { /* Storage can be unavailable; the current tab still works. */ }
    setReady(true);
  }, [products]);
  useEffect(() => { if (ready) { try { localStorage.setItem(CART_KEY, JSON.stringify(items)); } catch {} } }, [items, ready]);
  const setQuantity = (id: string, quantity: number) => {
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > MAX_CART_QUANTITY) return;
    setItems(items => items.flatMap(i => i.productId !== id ? [i] : quantity ? [{ ...i, quantity }] : []));
  };
  const add = (id: string, quantity = 1) => {
    if (!products.some(p => p.id === id) || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_CART_QUANTITY) return;
    setItems(items => items.some(i => i.productId === id) ? items.map(i => i.productId === id ? { ...i, quantity: Math.min(MAX_CART_QUANTITY, i.quantity + quantity) } : i) : [...items, { productId: id, quantity }]);
  };
  const clear = () => {
    // Persist before the receipt navigation unloads this document.
    try { localStorage.removeItem(CART_KEY); } catch {}
    setItems([]);
  };
  return <Context.Provider value={{ items, products, ready, count: items.reduce((n, i) => n + i.quantity, 0), add, setQuantity, clear }}>{children}</Context.Provider>;
}
export function useCart() {
  const cart = useContext(Context);
  if (!cart) throw new Error('Cart provider is missing');
  return cart;
}

const VialSelection = createContext<{ id: string | undefined; select: (id: string) => void } | null>(null);

export function VialSelectionProvider({ initialId, options, children }: { initialId?: string; options?: { id: string; massMg: number }[]; children: React.ReactNode }) {
  const [id, select] = useState(initialId);
  useEffect(() => {
    const mg = Number(new URLSearchParams(window.location.search).get('mg'));
    const match = Number.isFinite(mg) && mg > 0 ? options?.find(option => option.massMg === mg) : undefined;
    if (match) select(match.id);
  }, [options]);
  return <VialSelection.Provider value={{ id, select }}>{children}</VialSelection.Provider>;
}

export function useVialSelection() {
  return useContext(VialSelection);
}

export function ProductPurchase({ name, options, reports }: { name: string; options: VialOption[]; reports?: CoaReport[] }) {
  const cart = useCart();
  const [selectedId, setSelectedId] = useState(options[0]?.id);
  const selection = useVialSelection();
  const selected = options.find(option => option.id === (selection?.id ?? selectedId)) ?? options[0];
  if (!selected) return null;
  const productId = selected.id;
  const quantity = cart.items.find(item => item.productId === productId)?.quantity ?? 0;
  const atLimit = quantity >= MAX_CART_QUANTITY;
  return <div className="purchase-preview catalog-inquiry">
    <p className="purchase-price">{money(selected.priceCents)}<span>{selected.massMg} mg vial</span></p>
    {options.length > 1 && <label className="vial-option">
      Vial size
      <select aria-label={`${name} vial size`} value={productId} onChange={event => (selection?.select ?? setSelectedId)(event.target.value)}>
        {options.map(option => <option key={option.id} value={option.id}>{option.massMg} mg · {money(option.priceCents)}</option>)}
      </select>
    </label>}
    <button type="button" className="button full" disabled={!cart.ready || atLimit} data-cart-limit={atLimit} onClick={() => cart.add(productId)}>
      {!atLimit && <Plus size={17} aria-hidden="true" />}
      {!cart.ready ? 'Loading cart…' : atLimit ? 'Cart limit reached' : quantity ? 'Add another' : 'Add to cart'}
    </button>
    <div className="cart-feedback" data-filled={quantity > 0}>
      <span role="status" aria-atomic="true">{quantity > 0 && <><Check size={17} aria-hidden="true" /> {quantity} in cart</>}</span>
      {quantity > 0 && <a href="/cart/">View cart <ArrowUpRight size={14} aria-hidden="true" /></a>}
    </div>
    <p className="purchase-note">Free shipping over $150. No hidden fees. You pay later, by invoice.</p>
    {reports && <StrengthReports reports={reports} name={name} strength={selected.massMg}/> }
  </div>;
}
