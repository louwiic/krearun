"use client";

import { publicProductName } from "@/lib/public-copy";
import { withClickerCartPrice } from "@/lib/clicker";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { findReward, rewardDiscount } from "@/lib/rewards";
import { MONSTER_GIFT } from "@/lib/monster-gift";
import type { CartItem } from "@/lib/types";
import { cartDiscountQuantity, cartUnitPriceCents } from "@/lib/quantity-discounts";

interface CartContextValue {
  manualPromoCode: string;
  setManualPromoCode: (code: string) => void;
  rewardCode: string;
  rewardDiscountCents: number;
  selectReward: (code: string) => void;
  items: CartItem[];
  count: number;
  subtotalCents: number;
  totalWeightGrams: number;
  isOpen: boolean;
  hydrated: boolean;
  openCart: () => void;
  closeCart: () => void;
  addItem: (item: Omit<CartItem, "quantity">, quantity?: number) => void;
  removeItem: (productId: string, color: string, customName?: string, variantId?: string, keychainChoice?: string, clickerConfiguration?: CartItem["clickerConfiguration"]) => void;
  setQuantity: (
    productId: string,
    color: string,
    customName: string | undefined,
    quantity: number,
    variantId?: string,
    keychainChoice?: string,
    clickerConfiguration?: CartItem["clickerConfiguration"]
  ) => void;
  clearCart: () => void;
  restoreCart: (items: CartItem[]) => void;
}

const CartContext = createContext<CartContextValue | null>(null);

const STORAGE_KEY = "krearun-cart-v1";

function maxQuantity(item: Pick<CartItem, "stock" | "preorder">) {
  return item.preorder ? 20 : item.stock;
}

function sameLine(
  item: Pick<CartItem, "productId" | "color" | "customName" | "variantId" | "keychainChoice" | "clickerConfiguration">,
  productId: string,
  color: string,
  customName?: string,
  variantId?: string,
  keychainChoice?: string,
  clickerConfiguration?: CartItem["clickerConfiguration"]
) {
  return (
    item.productId === productId &&
    item.color === color &&
    (item.customName ?? "") === (customName ?? "") &&
    (item.variantId ?? "") === (variantId ?? "") &&
    (item.keychainChoice ?? "") === (keychainChoice ?? "") &&
    JSON.stringify(item.clickerConfiguration ?? null) === JSON.stringify(clickerConfiguration ?? null)
  );
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [manualPromoCode, setManualPromoCode] = useState("");
  const [rewardCode, setRewardCode] = useState("");
  const [items, setItems] = useState<CartItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const savedReward = localStorage.getItem("krearun-reward-v1") ?? "";
      // Restore the browser-only reward alongside the persisted cart after hydration.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (findReward(savedReward)) setRewardCode(savedReward);
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as CartItem[];
        // Le panier persistant est restauré une seule fois après l'hydratation client.
        setItems(
          saved.map(withClickerCartPrice).map((item) => ({ ...item, name: publicProductName(item.slug, item.name) })).map((item) =>
            item.slug === "porte-canette-monster"
              ? {
                  ...item,
                  keychainChoice: MONSTER_GIFT,
                  quantityDiscounts: item.quantityDiscounts ?? [
                    { minQuantity: 2, percent: 5 },
                    { minQuantity: 4, percent: 10 },
                    { minQuantity: 8, percent: 20 },
                    { minQuantity: 10, percent: 30 },
                  ],
                }
              : item
          ).reduce<CartItem[]>((restored, item) => {
            const existing = restored.find((entry) => sameLine(entry, item.productId, item.color, item.customName, item.variantId, item.keychainChoice, item.clickerConfiguration));
            if (existing) existing.quantity = Math.min(maxQuantity(existing), existing.quantity + item.quantity);
            else restored.push(item);
            return restored;
          }, [])
        );
      }
    } catch {}
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
      localStorage.setItem("krearun-reward-v1", rewardCode);
    }
  }, [items, hydrated, rewardCode]);

  const shippingIds = [...new Set(items.map(item => item.productId).filter(id => /^[a-z0-9]{15}$/.test(id)))].sort().join(",");
  useEffect(() => {
    if (!shippingIds) return;
    const controller = new AbortController();
    async function refresh() {
      const ids = shippingIds.split(",");
      try {
        for (let offset = 0; offset < ids.length; offset += 100) {
          const params = new URLSearchParams(ids.slice(offset, offset + 100).map(id => ["id", id]));
          const response = await fetch(`/api/panier/livraison?${params}`, { signal: controller.signal, cache: "no-store" });
          if (!response.ok) return;
          const rules = await response.json() as Record<string, CartItem["shippingPolicy"] | null>;
          if (!controller.signal.aborted) setItems(current => current.map(item => {
            if (!(item.productId in rules)) return item;
            const shippingPolicy = rules[item.productId] ?? undefined;
            return item.shippingPolicy === shippingPolicy ? item : { ...item, shippingPolicy };
          }));
        }
      } catch { /* The checkout always reads the current product from the catalogue. */ }
    }
    void refresh();
    window.addEventListener("focus", refresh);
    return () => { controller.abort(); window.removeEventListener("focus", refresh); };
  }, [shippingIds, isOpen]);

  const addItem = useCallback(
    (item: Omit<CartItem, "quantity">, quantity = 1) => {
      setItems((prev) => {
        const existing = prev.find(
          (i) => sameLine(i, item.productId, item.color, item.customName, item.variantId, item.keychainChoice, item.clickerConfiguration)
        );
        if (existing) {
          return prev.map((i) =>
            i === existing
              ? {
                  ...i,
                  ...item,
                  quantity: Math.min(i.quantity + quantity, maxQuantity(item)),
                }
              : i
          );
        }
        return [...prev, { ...item, quantity: Math.min(quantity, maxQuantity(item)) }];
      });
      setIsOpen(true);
    },
    []
  );

  const removeItem = useCallback((productId: string, color: string, customName?: string, variantId?: string, keychainChoice?: string, clickerConfiguration?: CartItem["clickerConfiguration"]) => {
    setItems((prev) =>
      prev.filter((i) => !sameLine(i, productId, color, customName, variantId, keychainChoice, clickerConfiguration))
    );
  }, []);

  const setQuantity = useCallback(
    (productId: string, color: string, customName: string | undefined, quantity: number, variantId?: string, keychainChoice?: string, clickerConfiguration?: CartItem["clickerConfiguration"]) => {
      setItems((prev) =>
        quantity <= 0
          ? prev.filter((i) => !sameLine(i, productId, color, customName, variantId, keychainChoice, clickerConfiguration))
          : prev.map((i) =>
              sameLine(i, productId, color, customName, variantId, keychainChoice, clickerConfiguration)
                ? { ...i, quantity: Math.min(quantity, maxQuantity(i)) }
                : i
            )
      );
    },
    []
  );

  const restoreCart = useCallback((restored: CartItem[]) => setItems(restored.map(withClickerCartPrice)), []);

  const clearCart = useCallback(() => { setItems([]); setRewardCode(""); setManualPromoCode(""); }, []);
  const selectReward = useCallback((code: string) => { setRewardCode(findReward(code)?.code ?? ""); if (findReward(code)) setManualPromoCode(""); }, []);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      rewardCode,
      manualPromoCode,
      setManualPromoCode,
      selectReward,
      rewardDiscountCents: rewardDiscount(rewardCode, items.reduce((n, i) => n + cartUnitPriceCents(i, cartDiscountQuantity(i, items)) * i.quantity, 0)),
      count: items.reduce((n, i) => n + i.quantity, 0),
      subtotalCents: items.reduce((n, i) => n + cartUnitPriceCents(i, cartDiscountQuantity(i, items)) * i.quantity, 0),
      totalWeightGrams: items.reduce((n, i) => n + (i.weightGrams ?? 0) * i.quantity, 0),
      isOpen,
      hydrated,
      openCart: () => setIsOpen(true),
      closeCart: () => setIsOpen(false),
      addItem,
      removeItem,
      setQuantity,
      clearCart,
      restoreCart,
    }),
    [items, rewardCode, manualPromoCode, selectReward, isOpen, hydrated, addItem, removeItem, setQuantity, clearCart, restoreCart]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart doit être utilisé dans <CartProvider>");
  return ctx;
}
