import type { KeychainConfiguration } from "./name-keychain";
import type { LetterConfiguration } from "./custom-letter-settings";

export type Category =
  "veilleuses" | "vases" | "bureau" | "rangement" | "salle-de-bain" | "deco" | "porte-boisson" | "porte-cles" | "mignonerie" | "lunette" | "noel" | "personnalisation" | "gta-6";

export const CATEGORIES: { value: Category; label: string }[] = [
  { value: "veilleuses", label: "Veilleuses & Lampes" },
  { value: "vases", label: "Vases" },
  { value: "bureau", label: "Bureau" },
  { value: "rangement", label: "Rangement" },
  { value: "salle-de-bain", label: "Salle de bain" },
  { value: "deco", label: "Décoration" },
  { value: "porte-boisson", label: "Porte-boisson" },
  { value: "porte-cles", label: "Porte-clés" },
  { value: "mignonerie", label: "Fidgets & objets sensoriels" },
  { value: "lunette", label: "Lunette" },
  { value: "noel", label: "Noël" },
  { value: "personnalisation", label: "Personnalisation" },
  { value: "gta-6", label: "GTA 6 · Exclusivité" },
];

export interface ProductColor {
  name: string;
  hex: string;
  image?: string;
  swatchImage?: string;
}

export interface ProductVariant {
  id: string;
  name: string;
  priceCents: number;
  stock: number;
  weightGrams: number;
  image: string;
  active: boolean;
  colors?: ProductColor[];
}

export type ClickerModel = "classic" | "articulated" | "game-switch" | "heart" | "star";

export interface ClickerConfiguration {
  text: string;
  characterCount: number;
  symbol?: string;
  symbolNote?: string;
  baseColor: string;
  capColor: string;
  letterColor: string;
  model?: ClickerModel;
  leftColor?: string;
  rightColor?: string;
}

export interface QuantityDiscount {
  minQuantity: number;
  percent: number;
}

export interface InventoryColor extends ProductColor {
  id: string;
  stockGrams: number;
  active: boolean;
  note: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export type ShippingPolicy = "free" | "standard";

export interface Product {
  shippingPolicy?: ShippingPolicy;
  id: string;
  name: string;
  slug: string;
  tagline: string;
  description: string;
  priceCents: number;
  compareAtCents?: number | null;
  category: Category;
  images: string[];
  videoUrl: string;
  weightGrams: number;
  colors: ProductColor[];
  stock: number;
  featured: boolean;
  active: boolean;
  isNew: boolean;
  preorder: boolean;
  deliveryPriority?: "high" | "low" | "";
  deliveryDays?: number;
  partnerShared: boolean;
  privateSale?: boolean;
  namePersonalizationEnabled: boolean;
  namePersonalizationPriceCents: number;
  variants: ProductVariant[];
  quantityDiscounts: QuantityDiscount[];
  createdAt: string;
  updatedAt: string;
}

export interface Review {
  id: string;
  productId: string;
  productName: string;
  authorName: string;
  email: string;
  rating: number;
  message: string;
  imageUrl: string;
  approved: boolean;
  createdAt: string;
  updatedAt: string;
}

export type NewsletterContact = { id: string; email: string; createdAt: string; ignored: boolean; source: string };

export type OrderStatus =
  | "review"
  | "pending"
  | "on_hold"
  | "paid"
  | "preparing"
  | "ready"
  | "shipped"
  | "delivered"
  | "cancelled";

export const ORDER_STATUSES: { value: OrderStatus; label: string }[] = [
  { value: "review", label: "À vérifier" },
  { value: "pending", label: "En attente" },
  { value: "on_hold", label: "En attente" },
  { value: "paid", label: "Payée" },
  { value: "preparing", label: "En préparation" },
  { value: "ready", label: "Prêt" },
  { value: "shipped", label: "Expédiée" },
  { value: "delivered", label: "Livrée" },
  { value: "cancelled", label: "Annulée" },
];

export interface OrderItem {
  ready?: boolean;
  coffretConfiguration?: import("./coffrets").CoffretConfiguration;
  holderRequestId?: string;
  letterConfiguration?: LetterConfiguration;
  clickerConfiguration?: ClickerConfiguration;
  keychainConfiguration?: KeychainConfiguration;
  productId: string;
  name: string;
  priceCents: number;
  quantity: number;
  color: string;
  customName?: string;
  variantId?: string;
  variantName?: string;
  keychainChoice?: string;
  image: string;
  weightGrams?: number;
}

export interface Order {
  id: string;
  number: number;
  email: string;
  name: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  postalCode: string;
  country: string;
  subtotalCents: number;
  shippingCents: number;
  shippingQuote?: import("./metropolitan-shipping").MetropolitanQuote;
  totalCents: number;
  status: OrderStatus;
  stripeSessionId?: string | null;
  trackingNumber: string;
  note: string;
  items: OrderItem[];
  source: "web" | "manual" | "crm_std" | "csv";
  sourceId: string;
  paymentStatus: "unpaid" | "deposit" | "paid" | "refunded";
  amountPaidCents: number;
  description: string;
  quantityText: string;
  internalNote: string;
  tags: string[];
  customerProfileUrl: string;
  productUrl: string;
  productImage?: string;
  orderedAt: string;
  dueDate: string;
  urgent: boolean;
  needsFollowUp?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type OrderManagementFields = Pick<
  Order,
  | "source"
  | "sourceId"
  | "paymentStatus"
  | "amountPaidCents"
  | "description"
  | "quantityText"
  | "internalNote"
  | "tags"
  | "customerProfileUrl"
  | "productUrl"
  | "productImage"
  | "orderedAt"
  | "dueDate"
  | "urgent"
  | "needsFollowUp"
>;

export type CreateOrderInput = Omit<
  Order,
  "id" | "number" | "createdAt" | "updatedAt" | keyof OrderManagementFields
> &
  Partial<OrderManagementFields>;

export interface Settings {
  homepage_highlight_json: string;
  site_skin: "default" | "halloween";
  site_skin_enabled: boolean;
  cart_email_reminder_enabled: boolean;
  cart_browser_reminder_enabled: boolean;
  cart_name_gift_enabled: boolean;
  express_offer_enabled: boolean;
  express_offer_title: string;
  express_offer_description: string;
  express_offer_image: string;
  express_offer_cta: string;
  express_offer_href: string;
  announcement: string;
  announcement_speed: string;
  categories_json: string;
  homepage_mode: "catalog" | "single_product";
  homepage_featured_product_slug: string;
  shipping_flat_cents: number;
  free_shipping_threshold_cents: number;
  shipping_rates_json: string;
  cart_flash_offer_json: string;
  metropolitan_shipping_rates_json?: string;
  pickup_points_json: string;
  store_name: string;
  contact_email: string;
  instagram: string;
  hero_image_url: string;
  hero_image_alt: string;
  hero_link_url: string;
  hero_secondary_media_url: string;
  hero_secondary_media_type: "image" | "video";
  hero_secondary_media_alt: string;
  hero_secondary_link_url: string;
  newsletter_popup_enabled: boolean;
  newsletter_popup_discount_pct: number;
  newsletter_popup_delay_seconds: number;
  newsletter_popup_promo_code: string;
  newsletter_popup_title: string;
  newsletter_popup_text: string;
}

export interface CartItem {
  shippingPolicy?: ShippingPolicy;
  holderShippingCents?: number;
  holderDemo?: boolean;
  coffretConfiguration?: import("./coffrets").CoffretConfiguration;
  clickerConfiguration?: ClickerConfiguration;
  keychainConfiguration?: KeychainConfiguration;
  productId: string;
  slug: string;
  name: string;
  priceCents: number;
  quantity: number;
  color: string;
  customName?: string;
  variantId?: string;
  variantName?: string;
  keychainChoice?: string;
  image: string;
  stock: number;
  weightGrams: number;
  preorder?: boolean;
  personalizationPriceCents?: number;
  quantityDiscounts?: QuantityDiscount[];
}

export interface CheckoutCustomer {
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  postalCode: string;
  city: string;
  country: string;
}

export interface Customer {
  id: string;
  email: string;
  name: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  postalCode: string;
  country: string;
  createdAt: string;
  updatedAt: string;
}

export type FulfillmentMethod = "delivery" | "pickup";
