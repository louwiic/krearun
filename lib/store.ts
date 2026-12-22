import { KEYCHAIN_PRODUCT, KEYCHAIN_ID, KEYCHAIN_SLUG } from "./name-keychain";
import { DEFAULT_METROPOLITAN_SHIPPING } from "./metropolitan-shipping";
// Couche de persistance branchée sur PocketBase (collections : products,
// orders, newsletter, settings — règles null, accès superuser uniquement).
// Tout le site passe par ces fonctions, exécutées côté serveur seulement.
import crypto from "node:crypto";
import type { HolderRequest, HolderDecision } from "./custom-holder";
import type { ShipmentSummary } from "./colissimo";
import type { ColissimoDocuments } from "./colissimo-response";
import type { LetterEvent } from "./letter-events";
import type {
  CheckoutCustomer,
  Customer,
  CreateOrderInput,
  InventoryColor,
  Order,
  OrderStatus,
  OrderManagementFields,
  Product,
  Review,
  NewsletterContact,
  Settings,
} from "./types";
import { uploadProductImageToR2, uploadProductMediaToR2 } from "./r2";
import { DEFAULT_REUNION_SHIPPING_RATES } from "./shipping";
import { DEFAULT_PICKUP_POINTS } from "./pickup";
import { DEFAULT_STORE_CATEGORIES } from "./categories";
import { normalizeQuantityDiscounts } from "./quantity-discounts";
import { validatePrintFile, type ProductPrintFile } from "./print-files";
import { isPaymentStatus, publicHttpUrl } from "./order-management";

const PB_URL = (process.env.POCKETBASE_URL ?? "").replace(/\/$/, "");
const PB_EMAIL = process.env.POCKETBASE_ADMIN_EMAIL ?? "";
const PB_PASSWORD = process.env.POCKETBASE_ADMIN_PASSWORD ?? "";

// ─── Client HTTP avec cache de token ────────────────────────

let cachedToken: { value: string; expiresAt: number } | null = null;

async function getToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expiresAt) return cachedToken.value;

  const res = await fetch(`${PB_URL}/api/collections/_superusers/auth-with-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identity: PB_EMAIL, password: PB_PASSWORD }),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`PocketBase : échec d'authentification (${res.status})`);
  }
  const data = await res.json();
  // Le token superuser vit bien plus longtemps ; on le renouvelle toutes les 6 h.
  cachedToken = { value: data.token, expiresAt: Date.now() + 6 * 60 * 60 * 1000 };
  return data.token;
}

async function pb<T = unknown>(
  path: string,
  init?: { method?: string; body?: unknown }
): Promise<T> {
  const doFetch = async (token: string) =>
    fetch(`${PB_URL}/api${path}`, {
      method: init?.method ?? "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: token,
      },
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
    });

  let res = await doFetch(await getToken());
  if (res.status === 401) {
    cachedToken = null; // token expiré → on se ré-authentifie une fois
    res = await doFetch(await getToken());
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`PocketBase ${init?.method ?? "GET"} ${path} → ${res.status} ${detail}`);
  }
  return res.status === 204 ? (null as T) : ((await res.json()) as T);
}

function escapeFilter(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

// Server-only assistant persistence, restricted to its three private collections.
type AssistantCollection = "assistant_runs" | "assistant_actions" | "assistant_locks";
export async function assistantList<T>(collection: AssistantCollection, filter = "", perPage = 50, sort = "-created", page = 1): Promise<ListResult<T>> {
  return pb(`/collections/${collection}/records?perPage=${perPage}&page=${page}&sort=${encodeURIComponent(sort)}&filter=${encodeURIComponent(filter)}`);
}
export async function assistantInsert<T>(collection: AssistantCollection, body: unknown): Promise<T> {
  return pb(`/collections/${collection}/records`, { method: "POST", body });
}
export async function assistantPatch<T>(collection: AssistantCollection, id: string, body: unknown): Promise<T> {
  if (!/^[a-z0-9]{15}$/.test(id)) throw new Error("Identifiant invalide.");
  return pb(`/collections/${collection}/records/${id}`, { method: "PATCH", body });
}
export async function assistantDelete(collection: AssistantCollection, id: string) {
  if (!/^[a-z0-9]{15}$/.test(id)) throw new Error("Identifiant invalide.");
  await pb(`/collections/${collection}/records/${id}`, { method: "DELETE" });
}
export async function assistantFindOrders(query: string): Promise<Order[]> {
  const q = escapeFilter(query.trim().slice(0, 100));
  const filter = /^#?\d+$/.test(query.trim()) ? `number=${Number(query.replace("#", ""))}` : q ? `(name~'${q}' || email~'${q}' || trackingNumber~'${q}')` : "";
  const list = await pb<ListResult<PbOrder>>(`/collections/orders/records?perPage=12&sort=-created&filter=${encodeURIComponent(filter)}`);
  return list.items.map(mapOrder);
}

// Manufacturing originals are protected PocketBase files, never public media.
export async function getProductPrintFiles(productId: string): Promise<ProductPrintFile[]> {
  if (!/^[a-z0-9]{15}$/.test(productId)) return [];
  const result = await pb<ListResult<ProductPrintFile>>(`/collections/product_print_files/records?perPage=500&sort=originalName&expand=picturedProduct&fields=id,productId,file,originalName,sha256,sizeBytes,notes,sourceUrl,previewWebp,expand.picturedProduct.name,expand.picturedProduct.images&filter=${encodeURIComponent(`productId='${productId}'`)}`);
  return result.items;
}

export async function addProductPrintFile(productId: string, name: string, bytes: Buffer, notes: string) {
  if (!await getProductById(productId)) throw new Error("Produit introuvable.");
  validatePrintFile(name, bytes);
  const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
  const existing = (await getProductPrintFiles(productId)).find(file => file.sha256 === sha256);
  if (existing) return existing;
  const form = new FormData();
  form.set("productId", productId);
  form.set("originalName", name.slice(0, 240));
  form.set("sha256", sha256);
  form.set("sizeBytes", String(bytes.length));
  form.set("notes", notes.slice(0, 10000));
  form.set("file", new Blob([new Uint8Array(bytes)], { type: "application/octet-stream" }), name);
  const send = async () => fetch(`${PB_URL}/api/collections/product_print_files/records`, { method: "POST", headers: { Authorization: await getToken() }, body: form, cache: "no-store" });
  let response = await send();
  if (response.status === 401) { cachedToken = null; response = await send(); }
  if (!response.ok) {
    const duplicate = (await getProductPrintFiles(productId)).find(file => file.sha256 === sha256);
    if (duplicate) return duplicate;
    throw new Error("L’enregistrement du 3MF a échoué. Réessaie.");
  }
  return await response.json() as ProductPrintFile;
}

export async function downloadProductPrintFile(id: string): Promise<{ record: ProductPrintFile; response: Response } | null> {
  if (!/^[a-z0-9]{15}$/.test(id)) return null;
  const list = await pb<ListResult<ProductPrintFile>>(`/collections/product_print_files/records?perPage=1&filter=${encodeURIComponent(`id='${id}'`)}`);
  const record = list.items[0];
  if (!record) return null;
  const { token } = await pb<{ token: string }>("/files/token", { method: "POST" });
  const response = await fetch(`${PB_URL}/api/files/product_print_files/${record.id}/${encodeURIComponent(record.file)}?token=${encodeURIComponent(token)}`, { cache: "no-store" });
  if (!response.ok || !response.body) throw new Error("Téléchargement du 3MF indisponible.");
  return { record, response };
}

// Custom holder assets stay protected in PocketBase, never on public R2.
type PbHolderRequest = HolderRequest & { expand?: { holder_decisions_via_requestId?: HolderDecision | HolderDecision[] } };
const HOLDER_EXPAND = "expand=holder_decisions_via_requestId";
function mapHolderRequest(record: PbHolderRequest): HolderRequest {
  const { expand, ...request } = record;
  const decision = expand?.holder_decisions_via_requestId;
  return { ...request, decision: Array.isArray(decision) ? decision[0] : decision };
}
export async function getHolderRequest(id: string): Promise<HolderRequest | null> {
  if (!/^[a-z0-9]{15}$/.test(id)) return null;
  const list = await pb<ListResult<PbHolderRequest>>(`/collections/holder_requests/records?perPage=1&${HOLDER_EXPAND}&filter=${encodeURIComponent(`id='${id}'`)}`);
  return list.items[0] ? mapHolderRequest(list.items[0]) : null;
}
export async function getHolderRequests(customerId?: string): Promise<HolderRequest[]> {
  if (customerId && !/^[a-z0-9]{15}$/.test(customerId)) return [];
  const requests: HolderRequest[]=[];
  for (let page=1;;page++) {
    const list=await pb<ListResult<PbHolderRequest>>(`/collections/holder_requests/records?perPage=100&page=${page}&sort=-created&${HOLDER_EXPAND}${customerId?`&filter=${encodeURIComponent(`customerId='${customerId}'`)}`:''}`);
    requests.push(...list.items.map(mapHolderRequest));
    if (page>=list.totalPages) break;
  }
  return requests;
}
export async function createHolderRequest(input: Pick<HolderRequest, "customerId" | "customerEmail" | "customerName" | "quantity" | "note" | "configuration" | "palette" | "submissionKey">, logo: Buffer, original: Buffer, sourceSvg?: Buffer): Promise<HolderRequest> {
  const filter=encodeURIComponent(`submissionKey='${escapeFilter(input.submissionKey)}'`);
  const existing=await pb<ListResult<PbHolderRequest>>(`/collections/holder_requests/records?perPage=1&${HOLDER_EXPAND}&filter=${filter}`);
  if (existing.items[0]) return mapHolderRequest(existing.items[0]);
  const form=new FormData();
  for (const [key,value] of Object.entries(input)) form.set(key,typeof value==='object'?JSON.stringify(value):String(value));
  form.set("logo",new Blob([new Uint8Array(logo)],{type:"image/png"}),"logo-4-couleurs.png");
  form.set("originalLogo",new Blob([new Uint8Array(original)],{type:"image/png"}),"logo-original.png");
  if(sourceSvg)form.set("sourceSvg",new Blob([new Uint8Array(sourceSvg)],{type:"image/svg+xml"}),"logo-vectoriel.svg");
  const send=async()=>fetch(`${PB_URL}/api/collections/holder_requests/records`,{method:"POST",headers:{Authorization:await getToken()},body:form,cache:"no-store"});
  let response=await send();
  if(response.status===401){cachedToken=null;response=await send();}
  if(!response.ok) {
    const duplicate=await pb<ListResult<PbHolderRequest>>(`/collections/holder_requests/records?perPage=1&${HOLDER_EXPAND}&filter=${filter}`);
    if(duplicate.items[0])return mapHolderRequest(duplicate.items[0]);
    throw new Error("Impossible d'enregistrer la demande.");
  }
  return mapHolderRequest(await response.json() as PbHolderRequest);
}
export async function createHolderDecision(requestId: string, input: Omit<HolderDecision,"id"|"requestId"|"created">) {
  if(!/^[a-z0-9]{15}$/.test(requestId))throw new Error("Demande invalide.");
  // Unique requestId index makes the first decision final, including concurrent reviews.
  return pb<HolderDecision>("/collections/holder_decisions/records",{method:"POST",body:{requestId,...input}});
}
export async function saveHolderCheckout(id: string, stripeSessionId: string) {
  if(!/^[a-z0-9]{15}$/.test(id))throw new Error("Demande invalide.");
  await pb(`/collections/holder_requests/records/${id}`,{method:"PATCH",body:{stripeSessionId}});
}
export async function acquireHolderCheckoutLock(requestId: string): Promise<string> {
  if (!/^[a-z0-9]{15}$/.test(requestId)) throw new Error("Demande invalide.");
  const endpoint = "/collections/holder_checkout_locks/records";
  const staleBefore = new Date(Date.now() - 15 * 60_000).toISOString().replace("T", " ");
  const filter = encodeURIComponent(`requestId='${requestId}' && created<'${staleBefore}'`);
  const stale = await pb<ListResult<{ id: string }>>(`${endpoint}?perPage=1&filter=${filter}`);
  if (stale.items[0]) await releaseHolderCheckoutLock(stale.items[0].id).catch(() => undefined);
  return (await pb<{ id: string }>(endpoint, { method: "POST", body: { requestId } })).id;
}

export async function releaseHolderCheckoutLock(id: string) {
  if (!/^[a-z0-9]{15}$/.test(id)) throw new Error("Verrou invalide.");
  await pb(`/collections/holder_checkout_locks/records/${id}`, { method: "DELETE" });
}
export async function markHolderPaid(id: string, orderId: string) {
  if(!/^[a-z0-9]{15}$/.test(id) || !/^[a-z0-9]{15}$/.test(orderId))throw new Error("Demande invalide.");
  await pb(`/collections/holder_requests/records/${id}`,{method:"PATCH",body:{orderId}});
}
export async function getHolderLogo(request: HolderRequest, original=false, sourceSvg=false): Promise<Buffer> {
  const {token}=await pb<{token:string}>("/files/token",{method:"POST"});
  const filename=sourceSvg?request.sourceSvg:original?request.originalLogo:request.logo;
  if(!filename)throw new Error("Logo indisponible.");
  const response=await fetch(`${PB_URL}/api/files/holder_requests/${request.id}/${encodeURIComponent(filename)}?token=${encodeURIComponent(token)}`,{cache:"no-store"});
  if(!response.ok)throw new Error("Logo indisponible.");
  return Buffer.from(await response.arrayBuffer());
}
export async function registerCustomizationCustomer(email: string, name: string) {
  const recent=await pb<ListResult<PbCustomerActivation>>(`/collections/customer_activation_tokens/records?perPage=1&sort=-created&filter=${encodeURIComponent(`email='${escapeFilter(normalizeEmail(email))}'`)}`);
  if(recent.items[0]&&Date.parse(recent.items[0].expiresAt)>Date.now()+7*86400000-60000)throw new Error("Un lien vient d’être envoyé. Patientez une minute avant de réessayer.");
  const existing=await pb<ListResult<PbCustomer>>(`/collections/customers/records?perPage=1&filter=${encodeURIComponent(`email='${escapeFilter(normalizeEmail(email))}'`)}`);
  if(existing.items.length)return;
  const password=randomPassword();
  try {
    await pb("/collections/customers/records",{method:"POST",body:{email:normalizeEmail(email),name,password,passwordConfirm:password,verified:false,country:"RE"}});
  } catch(error) {
    const duplicate=await pb<ListResult<PbCustomer>>(`/collections/customers/records?perPage=1&filter=${encodeURIComponent(`email='${escapeFilter(normalizeEmail(email))}'`)}`);
    if(!duplicate.items.length)throw error;
  }
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function toIso(pbDate: string): string {
  return pbDate ? new Date(pbDate).toISOString() : new Date(0).toISOString();
}

interface ListResult<T> {
  items: T[];
  totalItems: number;
  totalPages: number;
}

export async function recordLetterEvent(event: LetterEvent) {
  const path = `/collections/letter_events/records?perPage=1&filter=${encodeURIComponent(`eventId='${event.eventId}'`)}`;
  const existing = await pb<ListResult<{ id: string }>>(path);
  if (existing.items.length) return;
  try {
    await pb("/collections/letter_events/records", { method: "POST", body: event });
  } catch (error) {
    // A unique index also protects concurrent requests carrying the same event ID.
    if ((await pb<ListResult<{ id: string }>>(path)).items.length) return;
    throw error;
  }
}

export type LetterStats = {
  visitors: number; clicks: number; clickVisitors: number; interactions: number;
  downloads: number; downloadVisitors: number; stl: number; threeMf: number;
};

export async function getLetterStats(): Promise<LetterStats | null> {
  try {
    const result = await pb<ListResult<LetterStats>>("/collections/letter_stats/records?perPage=1");
    return result.items[0] ?? null;
  } catch {
    console.error("[Letter stats] Dashboard statistics unavailable");
    return null;
  }
}

// ─── Produits ───────────────────────────────────────────────

interface PbProduct {
  shippingPolicy?: string;
  id: string;
  name: string;
  slug: string;
  tagline: string;
  description: string;
  priceCents: number;
  compareAtCents: number;
  category: Product["category"];
  images: string[] | null;
  videoUrl: string;
  weightGrams: number;
  colors: Product["colors"] | null;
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
  variants: Product["variants"] | null;
  quantityDiscounts: Product["quantityDiscounts"] | null;
  created: string;
  updated: string;
}

function mapProduct(r: PbProduct): Product {
  return {
    id: r.id,
    name: r.name,
    slug: r.slug,
    tagline: r.tagline ?? "",
    description: r.description ?? "",
    priceCents: r.priceCents ?? 0,
    compareAtCents: r.compareAtCents > 0 ? r.compareAtCents : null,
    category: r.category,
    images: r.images ?? [],
    videoUrl: r.videoUrl ?? "",
    shippingPolicy: r.shippingPolicy === "free" || r.shippingPolicy === "standard" ? r.shippingPolicy : undefined,
    weightGrams: r.weightGrams ?? 0,
    colors: r.colors ?? [],
    stock: r.stock ?? 0,
    featured: Boolean(r.featured),
    active: Boolean(r.active),
    isNew: Boolean(r.isNew),
    preorder: Boolean(r.preorder),
    deliveryPriority: r.deliveryPriority ?? "",
    deliveryDays: r.deliveryDays ?? 0,
    partnerShared: Boolean(r.partnerShared),
    privateSale: Boolean(r.privateSale),
    namePersonalizationEnabled: Boolean(r.namePersonalizationEnabled),
    namePersonalizationPriceCents: Math.max(0, r.namePersonalizationPriceCents ?? 0),
    variants: Array.isArray(r.variants) ? r.variants : [],
    quantityDiscounts: normalizeQuantityDiscounts(r.quantityDiscounts),
    createdAt: toIso(r.created),
    updatedAt: toIso(r.updated),
  };
}

function productPayload(p: Partial<Omit<Product, "id" | "createdAt" | "updatedAt">>) {
  const { compareAtCents, ...rest } = p;
  return compareAtCents !== undefined
    ? { ...rest, compareAtCents: compareAtCents ?? 0 }
    : rest;
}

export async function getProducts(opts?: {
  includeInactive?: boolean;
  partnerSharedOnly?: boolean;
}): Promise<Product[]> {
  const conditions = [
    ...(opts?.includeInactive ? [] : ["active=true"]),
    ...(opts?.partnerSharedOnly ? ["partnerShared=true"] : []),
    ...(!opts?.includeInactive || opts?.partnerSharedOnly ? ["privateSale=false"] : []),
  ];
  const filter = conditions.length
    ? `&filter=${encodeURIComponent(conditions.join(" && "))}`
    : "";
  const products: Product[] = [];
  for (let page = 1; ; page++) {
    const res = await pb<ListResult<PbProduct>>(
      `/collections/products/records?perPage=500&page=${page}&sort=-created,id${filter}`
    );
    products.push(...res.items.map(mapProduct));
    if (page >= res.totalPages || res.items.length < 500) break;
  }
  return !opts?.includeInactive && !opts?.partnerSharedOnly ? [...products, KEYCHAIN_PRODUCT] : products;
}

export async function getProductBySlug(slug: string): Promise<Product | null> {
  if (slug === KEYCHAIN_SLUG) return KEYCHAIN_PRODUCT;
  const res = await pb<ListResult<PbProduct>>(
    `/collections/products/records?perPage=1&filter=${encodeURIComponent(
      `slug='${escapeFilter(slug)}'`
    )}`
  );
  return res.items[0] ? mapProduct(res.items[0]) : null;
}

export async function getProductById(id: string): Promise<Product | null> {
  if (id === KEYCHAIN_ID) return KEYCHAIN_PRODUCT;
  try {
    return mapProduct(await pb<PbProduct>(`/collections/products/records/${id}`));
  } catch {
    return null;
  }
}

export async function createProduct(
  input: Omit<Product, "id" | "createdAt" | "updatedAt">
): Promise<Product> {
  const record = await pb<PbProduct>(`/collections/products/records`, {
    method: "POST",
    body: productPayload(input),
  });
  return mapProduct(record);
}

export async function updateProduct(
  id: string,
  patch: Partial<Omit<Product, "id" | "createdAt">>
): Promise<Product | null> {
  try {
    const record = await pb<PbProduct>(`/collections/products/records/${id}`, {
      method: "PATCH",
      body: productPayload(patch),
    });
    return mapProduct(record);
  } catch {
    return null;
  }
}

export async function deleteProduct(id: string): Promise<void> {
  await pb(`/collections/products/records/${id}`, { method: "DELETE" });
}

// Téléverse les photos produit dans Cloudflare R2 et renvoie leurs URLs publiques.
export async function uploadProductPhotos(
  productId: string,
  files: File[]
): Promise<string[]> {
  if (files.length === 0) return [];
  return Promise.all(files.map((file) => uploadProductImageToR2(productId, file)));
}

export async function uploadProductVideo(productId: string, file: File): Promise<string> {
  return uploadProductMediaToR2(productId, file);
}

export async function decrementStock(items: { productId: string; quantity: number; variantId?: string }[]) {
  for (const item of items) {
    const product = await getProductById(item.productId);
    if (!product) continue;
    if (product.preorder || product.id === KEYCHAIN_ID) continue;
    const variant = product.variants.find((candidate) => candidate.id === item.variantId);
    if (variant) {
      const variants = product.variants.map((candidate) =>
        candidate.id === variant.id
          ? { ...candidate, stock: Math.max(0, candidate.stock - item.quantity) }
          : candidate
      );
      await updateProduct(item.productId, {
        variants,
        stock: variants.filter((candidate) => candidate.active).reduce((sum, candidate) => sum + candidate.stock, 0),
      });
      continue;
    }
    await pb(`/collections/products/records/${item.productId}`, {
      method: "PATCH",
      body: { stock: Math.max(0, product.stock - item.quantity) },
    });
  }
}

// ─── Avis clients ───────────────────────────────────────────

interface PbReview {
  id: string;
  productId: string;
  productName: string;
  authorName: string;
  email: string;
  rating: number;
  message: string;
  imageUrl?: string;
  approved: boolean;
  created: string;
  updated: string;
}

function mapReview(r: PbReview): Review {
  return {
    id: r.id,
    productId: r.productId ?? "",
    productName: r.productName ?? "",
    authorName: r.authorName ?? "",
    email: r.email ?? "",
    rating: r.rating ?? 5,
    message: r.message ?? "",
    imageUrl: r.imageUrl ?? "",
    approved: Boolean(r.approved),
    createdAt: toIso(r.created),
    updatedAt: toIso(r.updated),
  };
}

export async function getApprovedReviews(productId?: string): Promise<Review[]> {
  const filters = ["approved=true"];
  if (productId) filters.push(`productId='${escapeFilter(productId)}'`);
  try {
    const reviews: Review[] = [];
    for (let page = 1; ; page++) {
      const res = await pb<ListResult<PbReview>>(
        `/collections/reviews/records?perPage=100&page=${page}&sort=-created,id&filter=${encodeURIComponent(filters.join(" && "))}`,
      );
      reviews.push(...res.items.map(mapReview));
      if (page >= res.totalPages) break;
    }
    return reviews;
  } catch {
    return [];
  }
}

export async function getReviews(): Promise<Review[]> {
  try {
    const res = await pb<ListResult<PbReview>>(
      `/collections/reviews/records?perPage=500&sort=-created`
    );
    return res.items.map(mapReview);
  } catch {
    return [];
  }
}

export async function createReview(input: {
  productId: string;
  productName: string;
  authorName: string;
  email: string;
  rating: number;
  message: string;
  imageUrl: string;
}): Promise<Review> {
  const record = await pb<PbReview>(`/collections/reviews/records`, {
    method: "POST",
    body: {
      ...input,
      email: normalizeEmail(input.email),
      approved: false,
    },
  });
  return mapReview(record);
}

export async function updateReviewApproval(
  id: string,
  approved: boolean
): Promise<Review | null> {
  try {
    const record = await pb<PbReview>(`/collections/reviews/records/${id}`, {
      method: "PATCH",
      body: { approved },
    });
    return mapReview(record);
  } catch {
    return null;
  }
}

export async function deleteReview(id: string): Promise<void> {
  await pb(`/collections/reviews/records/${id}`, { method: "DELETE" });
}

// ─── Inventaire matière ────────────────────────────────────

interface PbInventoryColor {
  swatchImage?: string;
  id: string;
  name: string;
  hex: string;
  stockGrams: number;
  active: boolean;
  note: string;
  sortOrder: number;
  created: string;
  updated: string;
}

function mapInventoryColor(r: PbInventoryColor): InventoryColor {
  return {
    id: r.id,
    name: r.name ?? "",
    hex: r.hex ?? "#000000",
    ...(r.swatchImage ? { swatchImage: r.swatchImage } : {}),
    stockGrams: r.stockGrams ?? 0,
    active: Boolean(r.active),
    note: r.note ?? "",
    sortOrder: r.sortOrder ?? 0,
    createdAt: toIso(r.created),
    updatedAt: toIso(r.updated),
  };
}

export async function getInventoryColors(opts?: {
  includeInactive?: boolean;
}): Promise<InventoryColor[]> {
  const filter = opts?.includeInactive ? "" : `&filter=${encodeURIComponent("active=true")}`;
  const res = await pb<ListResult<PbInventoryColor>>(
    `/collections/inventory_colors/records?perPage=500&sort=sortOrder,name${filter}`
  );
  return res.items.map(mapInventoryColor);
}

export async function getInventoryColorById(id: string): Promise<InventoryColor | null> {
  try {
    return mapInventoryColor(await pb<PbInventoryColor>(`/collections/inventory_colors/records/${id}`));
  } catch {
    return null;
  }
}

export async function createInventoryColor(
  input: Omit<InventoryColor, "id" | "createdAt" | "updatedAt">
): Promise<InventoryColor> {
  const record = await pb<PbInventoryColor>(`/collections/inventory_colors/records`, {
    method: "POST",
    body: input,
  });
  return mapInventoryColor(record);
}

export async function updateInventoryColor(
  id: string,
  patch: Partial<Omit<InventoryColor, "id" | "createdAt" | "updatedAt">>
): Promise<InventoryColor | null> {
  try {
    const record = await pb<PbInventoryColor>(`/collections/inventory_colors/records/${id}`, {
      method: "PATCH",
      body: patch,
    });
    return mapInventoryColor(record);
  } catch {
    return null;
  }
}

// ─── Commandes ──────────────────────────────────────────────

export type ColissimoShipment = Omit<ShipmentSummary, "documents"> & {
  orderId: string; documents: ColissimoDocuments; rawResponse?: string; contentType?: string;
};
export async function getColissimoShipment(orderId: string): Promise<ColissimoShipment | null> {
  if (!/^[a-z0-9]{15}$/.test(orderId)) throw new Error("Commande invalide.");
  const result = await pb<ListResult<ColissimoShipment>>(`/collections/colissimo_shipments/records?perPage=1&filter=${encodeURIComponent(`orderId='${orderId}'`)}`);
  return result.items[0] || null;
}
export async function reserveColissimoShipment(orderId: string, productCode: string) {
  // Database unique index prevents concurrent purchases across processes/instances.
  return pb<ColissimoShipment>("/collections/colissimo_shipments/records", {
    method: "POST", body: { orderId, productCode, state: "generating", documents: {} },
  });
}
export async function saveColissimoShipment(id: string, patch: Partial<ColissimoShipment>) {
  if (!/^[a-z0-9]{15}$/.test(id)) throw new Error("Expédition invalide.");
  return pb<ColissimoShipment>(`/collections/colissimo_shipments/records/${id}`, { method: "PATCH", body: patch });
}
export async function releaseRejectedColissimoShipment(id: string) {
  if (!/^[a-z0-9]{15}$/.test(id)) throw new Error("Expédition invalide.");
  await pb(`/collections/colissimo_shipments/records/${id}`, { method: "DELETE" });
}

interface PbOrder extends Partial<OrderManagementFields> {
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
  shippingQuote?: Order["shippingQuote"];
  totalCents: number;
  status: OrderStatus;
  stripeSessionId: string;
  trackingNumber: string;
  note: string;
  items: Order["items"] | null;
  created: string;
  updated: string;
}

function mapOrder(r: PbOrder): Order {
  const paymentStatus = r.paymentStatus && isPaymentStatus(r.paymentStatus)
    ? r.paymentStatus : ["paid", "preparing", "ready", "shipped", "delivered"].includes(r.status) ? "paid" : "unpaid";
  return {
    id: r.id,
    number: r.number,
    email: r.email ?? "",
    name: r.name ?? "",
    phone: r.phone ?? "",
    addressLine1: r.addressLine1 ?? "",
    addressLine2: r.addressLine2 ?? "",
    city: r.city ?? "",
    postalCode: r.postalCode ?? "",
    country: r.country ?? "FR",
    subtotalCents: r.subtotalCents ?? 0,
    shippingCents: r.shippingCents ?? 0,
    shippingQuote: r.shippingQuote,
    totalCents: r.totalCents ?? 0,
    status: r.status ?? "pending",
    stripeSessionId: r.stripeSessionId || null,
    trackingNumber: r.trackingNumber ?? "",
    note: r.note ?? "",
    items: r.items ?? [],
    source: r.source || "web",
    sourceId: r.sourceId || "",
    paymentStatus,
    amountPaidCents: paymentStatus === "paid" ? r.totalCents : paymentStatus === "deposit" ? r.amountPaidCents ?? 0 : 0,
    description: r.description || "",
    quantityText: r.quantityText || "",
    internalNote: r.internalNote || "",
    tags: Array.isArray(r.tags) ? r.tags : [],
    customerProfileUrl: publicHttpUrl(r.customerProfileUrl),
    productUrl: publicHttpUrl(r.productUrl),
    productImage: r.productImage || "",
    orderedAt: r.orderedAt ? toIso(r.orderedAt) : toIso(r.created),
    dueDate: r.dueDate ? toIso(r.dueDate) : "",
    urgent: r.urgent || false,
    needsFollowUp: r.needsFollowUp === true,
    createdAt: toIso(r.created),
    updatedAt: toIso(r.updated),
  };
}

export async function getOrders(): Promise<Order[]> {
  const orders: Order[] = [];
  for (let page = 1; ; page++) {
    const res = await pb<ListResult<PbOrder>>(`/collections/orders/records?perPage=500&page=${page}&sort=-created,id`);
    orders.push(...res.items.map(mapOrder));
    if (page >= res.totalPages) break;
  }
  return orders.sort((a, b) => b.orderedAt.localeCompare(a.orderedAt) || b.number - a.number);
}

// Commandes « en cours » (payées ou en préparation) pour la boutique en
// temps réel : simple comptage, aucun détail client exposé.
export async function countOrdersInProduction(): Promise<number> {
  const filter = encodeURIComponent("status='paid' || status='preparing'");
  const res = await pb<ListResult<{ id: string }>>(`/collections/orders/records?perPage=1&fields=id&filter=${filter}`);
  return res.totalItems;
}

export async function getOrderById(id: string): Promise<Order | null> {
  if (!/^[a-z0-9]{15}$/.test(id)) return null;
  try {
    return mapOrder(await pb<PbOrder>(`/collections/orders/records/${id}`));
  } catch {
    return null;
  }
}

export async function getOrderByStripeSession(sessionId: string): Promise<Order | null> {
  const res = await pb<ListResult<PbOrder>>(
    `/collections/orders/records?perPage=1&filter=${encodeURIComponent(
      `stripeSessionId='${escapeFilter(sessionId)}'`
    )}`
  );
  return res.items[0] ? mapOrder(res.items[0]) : null;
}

export async function createOrder(
  input: CreateOrderInput & { legacyData?: Record<string, unknown> }
): Promise<Order> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const last = await pb<ListResult<PbOrder>>("/collections/orders/records?perPage=1&sort=-number");
    const number = (last.items[0]?.number ?? 1000) + 1;
    const paymentStatus = input.paymentStatus ?? (input.status === "pending" || input.status === "cancelled" ? "unpaid" : "paid");
    try {
      return mapOrder(await pb<PbOrder>("/collections/orders/records", {
        method: "POST", body: {
          ...input, number, stripeSessionId: input.stripeSessionId ?? "", source: input.source || "web",
          paymentStatus, amountPaidCents: paymentStatus === "paid" ? input.totalCents : input.amountPaidCents ?? 0,
          orderedAt: input.orderedAt || new Date().toISOString(),
        },
      }));
    } catch (error) {
      // A concurrent checkout/import may have reserved this order number.
      if (attempt === 4 || !(error instanceof Error) || !/"number":\{[^}]*"code":"validation_not_unique"/.test(error.message)) throw error;
    }
  }
  throw new Error("Impossible de réserver un numéro de commande.");
}

export async function getOrderBySourceId(source: string, sourceId: string): Promise<Order | null> {
  const res = await pb<ListResult<PbOrder>>(`/collections/orders/records?perPage=1&filter=${encodeURIComponent(`source='${escapeFilter(source)}' && sourceId='${escapeFilter(sourceId)}'`)}`);
  return res.items[0] ? mapOrder(res.items[0]) : null;
}

export async function updateManagedOrder(id: string, input: Partial<CreateOrderInput>): Promise<Order> {
  if (!/^[a-z0-9]{15}$/.test(id)) throw new Error("Identifiant invalide.");
  return mapOrder(await pb<PbOrder>(`/collections/orders/records/${id}`, { method: "PATCH", body: input }));
}

export async function ensureOrderManagementSchema(): Promise<void> {
  const schema = await pb<{ fields: { name: string; values?: string[] }[] }>("/collections/orders");
  if (!["sourceId", "paymentStatus", "amountPaidCents", "legacyData", "orderedAt"].every(name => schema.fields.some(field => field.name === name))
    || !schema.fields.find(field => field.name === "status")?.values?.includes("ready")) {
    throw new Error("La migration du schéma des commandes doit être appliquée avant l'enregistrement.");
  }
  if (!schema.fields.some(field => field.name === "productImage")) await pb("/collections/orders", { method: "PATCH", body: { fields: [...schema.fields, { name: "productImage", type: "text", max: 2000 }] } });
}

export async function updateOrderStatus(
  id: string,
  status: OrderStatus,
  extra?: { trackingNumber?: string }
): Promise<Order | null> {
  try {
    const previous = await getOrderById(id);
    if (!previous) return null;
    const record = await pb<PbOrder>(`/collections/orders/records/${id}`, {
      method: "PATCH",
      body: { status, paymentStatus: previous.paymentStatus, amountPaidCents: previous.amountPaidCents, ...extra },
    });
    return mapOrder(record);
  } catch {
    return null;
  }
}

export async function getOrderByNumberAndEmail(
  number: number,
  email: string
): Promise<Order | null> {
  if (!Number.isSafeInteger(number) || number <= 0 || !email.trim()) return null;
  const res = await pb<ListResult<PbOrder>>(
    `/collections/orders/records?perPage=1&filter=${encodeURIComponent(
      `number=${number} && email='${escapeFilter(email.toLowerCase())}'`
    )}`
  );
  return res.items[0] ? mapOrder(res.items[0]) : null;
}

// ─── Comptes clients ────────────────────────────────────────

interface PbCustomer {
  id: string;
  email: string;
  name: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  postalCode: string;
  country: string;
  created: string;
  updated: string;
}

function mapCustomer(r: PbCustomer): Customer {
  return {
    id: r.id,
    email: r.email,
    name: r.name ?? "",
    phone: r.phone ?? "",
    addressLine1: r.addressLine1 ?? "",
    addressLine2: r.addressLine2 ?? "",
    city: r.city ?? "",
    postalCode: r.postalCode ?? "",
    country: r.country ?? "",
    createdAt: toIso(r.created),
    updatedAt: toIso(r.updated),
  };
}

export async function getCustomers(): Promise<Customer[]> {
  const result = await pb<ListResult<PbCustomer>>(
    "/collections/customers/records?perPage=500&sort=-created"
  );
  return result.items.map(mapCustomer);
}

export async function getCustomerById(id: string): Promise<Customer | null> {
  try {
    return mapCustomer(await pb<PbCustomer>(`/collections/customers/records/${id}`));
  } catch {
    return null;
  }
}

export async function getOrdersByCustomerEmail(email: string): Promise<Order[]> {
  const result = await pb<ListResult<PbOrder>>(
    `/collections/orders/records?perPage=500&sort=-created&filter=${encodeURIComponent(
      `email='${escapeFilter(normalizeEmail(email))}'`
    )}`
  );
  return result.items.map(mapOrder);
}

interface PbCustomerActivation {
  id: string;
  email: string;
  tokenHash: string;
  expiresAt: string;
  usedAt: string;
}

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function randomPassword(): string {
  return crypto.randomBytes(24).toString("base64url");
}

export async function ensureCustomerAccount(
  customer: CheckoutCustomer
): Promise<{ email: string; created: boolean }> {
  const email = normalizeEmail(customer.email);
  const name = `${customer.firstName} ${customer.lastName}`.trim();
  const found = await pb<ListResult<PbCustomer>>(
    `/collections/customers/records?perPage=1&filter=${encodeURIComponent(
      `email='${escapeFilter(email)}'`
    )}`
  );
  const existing = found.items[0];
  const payload = {
    email,
    name,
    phone: customer.phone,
    addressLine1: customer.addressLine1,
    addressLine2: customer.addressLine2,
    city: customer.city,
    postalCode: customer.postalCode,
    country: customer.country,
    verified: true,
  };

  if (existing) {
    await pb(`/collections/customers/records/${existing.id}`, {
      method: "PATCH",
      body: payload,
    });
    return { email, created: false };
  }

  const password = randomPassword();
  await pb(`/collections/customers/records`, {
    method: "POST",
    body: {
      ...payload,
      password,
      passwordConfirm: password,
    },
  });
  return { email, created: true };
}

export async function createCustomerActivationToken(email: string): Promise<string> {
  const token = crypto.randomBytes(32).toString("base64url");
  const normalized = normalizeEmail(email);
  await pb(`/collections/customer_activation_tokens/records`, {
    method: "POST",
    body: {
      email: normalized,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7).toISOString(),
    },
  });
  return token;
}

export async function activateCustomerPassword(
  token: string,
  password: string
): Promise<{ ok: boolean; reason?: string }> {
  if (password.length < 10) {
    return { ok: false, reason: "Le mot de passe doit contenir au moins 10 caractères." };
  }
  const tokenHash = hashToken(token);
  const found = await pb<ListResult<PbCustomerActivation>>(
    `/collections/customer_activation_tokens/records?perPage=1&filter=${encodeURIComponent(
      `tokenHash='${escapeFilter(tokenHash)}' && usedAt=''`
    )}`
  );
  const activation = found.items[0];
  if (!activation) return { ok: false, reason: "Ce lien n'est plus valide." };
  if (new Date(activation.expiresAt).getTime() < Date.now()) {
    return { ok: false, reason: "Ce lien a expiré." };
  }

  const email = normalizeEmail(activation.email);
  const customers = await pb<ListResult<PbCustomer>>(
    `/collections/customers/records?perPage=1&filter=${encodeURIComponent(
      `email='${escapeFilter(email)}'`
    )}`
  );
  const customer = customers.items[0];
  if (!customer) return { ok: false, reason: "Compte client introuvable." };

  await pb(`/collections/customers/records/${customer.id}`, {
    method: "PATCH",
    body: { password, passwordConfirm: password, verified: true },
  });
  await pb(`/collections/customer_activation_tokens/records/${activation.id}`, {
    method: "PATCH",
    body: { usedAt: new Date().toISOString() },
  });
  return { ok: true };
}

// ─── Newsletter ─────────────────────────────────────────────

export async function getNewsletterRecords(): Promise<NewsletterContact[]> {
  const contacts: NewsletterContact[] = [];
  for (let page = 1; ; page++) {
    const res = await pb<ListResult<{ id: string; email: string; created: string; ignored?: boolean; source?: string }>>(
      `/collections/newsletter/records?perPage=500&page=${page}&sort=created,id`
    );
    contacts.push(...res.items.map((r) => ({
      id: r.id, email: normalizeEmail(r.email), createdAt: toIso(r.created), ignored: Boolean(r.ignored), source: r.source ?? "",
    })));
    if (page >= res.totalPages) return contacts;
  }
}

export async function getSubscribers(): Promise<NewsletterContact[]> {
  return (await getNewsletterRecords()).filter((record) => record.source !== "customer");
}

async function newsletterRecordByEmail(email: string) {
  return (await getNewsletterRecords()).find((record) => record.email === normalizeEmail(email)) ?? null;
}

export async function setMailingContactIgnored(email: string, ignored: boolean): Promise<void> {
  const existing = await newsletterRecordByEmail(email);
  if (existing) {
    await pb(`/collections/newsletter/records/${existing.id}`, { method: "PATCH", body: { ignored } });
  } else if (ignored) {
    await pb(`/collections/newsletter/records`, {
      method: "POST", body: { email: normalizeEmail(email), ignored: true, source: "customer" },
    });
  }
}

export async function removeNewsletterContact(email: string, hasOrder: boolean): Promise<void> {
  const existing = await newsletterRecordByEmail(email);
  if (!existing || existing.source === "customer") return;
  if (hasOrder) {
    await pb(`/collections/newsletter/records/${existing.id}`, {
      method: "PATCH", body: { source: "customer", ignored: true },
    });
  } else {
    await pb(`/collections/newsletter/records/${existing.id}`, { method: "DELETE" });
  }
}

let newsletterConsentSchema: Promise<void> | undefined;
async function ensureNewsletterConsentSchema() {
  newsletterConsentSchema ??= (async () => {
    const schema = await pb<{fields: {name: string; [key: string]: unknown}[]}>("/collections/newsletter");
    const fields = [...schema.fields];
    for (const name of ["consentVersion", "consentAt"]) if (!fields.some(field=>field.name===name)) fields.push({name,type:"text"});
    if (fields.length !== schema.fields.length) await pb("/collections/newsletter", {method:"PATCH",body:{fields}});
  })().catch(error=>{newsletterConsentSchema=undefined;throw error;});
  return newsletterConsentSchema;
}
export async function addSubscriber(email: string, consent?: {version: string; at: string}): Promise<boolean> {
  if (consent) await ensureNewsletterConsentSchema();
  const proof = consent ? {consentVersion:consent.version,consentAt:consent.at} : {};
  const existing = await newsletterRecordByEmail(email);
  if (existing) {
    await pb(`/collections/newsletter/records/${existing.id}`, {method:"PATCH",body:{source:"newsletter",ignored:false,...proof}});
    return existing.source === "customer" || existing.ignored;
  }
  await pb("/collections/newsletter/records", {method:"POST",body:{email:normalizeEmail(email),source:"newsletter",...proof}});
  return true;
}

// ─── Réglages ───────────────────────────────────────────────

const DEFAULT_SETTINGS: Settings = {
  site_skin: "default",
  site_skin_enabled: false,
  cart_email_reminder_enabled: true,
  cart_browser_reminder_enabled: true,
  cart_name_gift_enabled: true,
  homepage_highlight_json: "",
  express_offer_enabled: false,
  express_offer_title: "",
  express_offer_description: "",
  express_offer_image: "",
  express_offer_cta: "Je choisis mon cadeau",
  express_offer_href: "/boutique",
  announcement: "",
  announcement_speed: "slow",
  categories_json: JSON.stringify(DEFAULT_STORE_CATEGORIES),
  homepage_mode: "single_product",
  homepage_featured_product_slug: "porte-canette-monster",
  shipping_flat_cents: 590,
  free_shipping_threshold_cents: 0,
  shipping_rates_json: JSON.stringify(DEFAULT_REUNION_SHIPPING_RATES),
  cart_flash_offer_json: "",
  metropolitan_shipping_rates_json: JSON.stringify(DEFAULT_METROPOLITAN_SHIPPING),
  pickup_points_json: JSON.stringify(DEFAULT_PICKUP_POINTS, null, 2),
  store_name: "Krearun Studio",
  contact_email: "stdcreativ974@gmail.com",
  instagram: "",
  hero_image_url: "/api/r2/site/home/1788581406949-238774c7-142d-4a92-8c51-d277017e4fc8-porte-canette-monster-turquoise.webp",
  hero_image_alt: "Porte-boisson Griffe noir et turquoise devant un lac de montagne",
  hero_link_url: "/boutique/porte-canette-monster",
  hero_secondary_media_url: "/api/r2/site/home/videos/1788627589225-42489653-145b-491c-8c04-273263bb79ea-demo-monster.mp4",
  hero_secondary_media_type: "video",
  hero_secondary_media_alt: "Vidéo de démonstration du porte-boisson Griffe",
  hero_secondary_link_url: "/boutique/porte-canette-monster",
  newsletter_popup_enabled: true,
  newsletter_popup_discount_pct: 10,
  newsletter_popup_delay_seconds: 4,
  newsletter_popup_promo_code: "BIENVENUE10",
  newsletter_popup_title: "Une remise pour votre première commande",
  newsletter_popup_text:
    "Recevez nos nouveautés, offres et sélections Krearun directement par email.",
};

type PbSettings = Partial<Settings> & { id: string };

async function getSettingsRecord(): Promise<PbSettings | null> {
  const res = await pb<ListResult<PbSettings>>(`/collections/settings/records?perPage=1`);
  return res.items[0] ?? null;
}

export async function getSettings(): Promise<Settings> {
  try {
    const record = await getSettingsRecord();
    return { ...DEFAULT_SETTINGS, ...(record ?? {}) };
  } catch {
    // PocketBase injoignable : le site reste debout avec les valeurs par défaut
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const textFields = (["homepage_highlight_json", "cart_flash_offer_json", "announcement_speed"] as const).filter(name => name in patch);
  if (textFields.length) {
    const schema = await pb<{fields:{name:string;[key:string]:unknown}[]}>("/collections/settings");
    const missing = textFields.filter(name => !schema.fields.some(field => field.name === name));
    if (missing.length) await pb("/collections/settings", { method: "PATCH", body: { fields: [...schema.fields, ...missing.map(name => ({ name, type: "text", max: 10000 }))] } });
  }
  if (Object.keys(patch).some(key => key.startsWith("express_offer_") || key === "cart_name_gift_enabled" || key === "cart_email_reminder_enabled" || key === "cart_browser_reminder_enabled")) {
    const schema = await pb<{ fields: { name: string; [key: string]: unknown }[] }>("/collections/settings");
    const fields = [...schema.fields];
    for (const name of ["cart_email_reminder_enabled", "cart_browser_reminder_enabled", "cart_name_gift_enabled", "express_offer_enabled", "express_offer_title", "express_offer_description", "express_offer_image", "express_offer_cta", "express_offer_href"]) {
      if (!fields.some(field => field.name === name)) fields.push({ name, type: (name === "express_offer_enabled" || name === "cart_name_gift_enabled" || name === "cart_email_reminder_enabled" || name === "cart_browser_reminder_enabled") ? "bool" : "text" });
    }
    if (fields.length !== schema.fields.length) await pb("/collections/settings", { method: "PATCH", body: { fields } });
  }
  const record = await getSettingsRecord();
  const saved = record
    ? await pb<PbSettings>(`/collections/settings/records/${record.id}`, {
        method: "PATCH",
        body: patch,
      })
    : await pb<PbSettings>(`/collections/settings/records`, {
        method: "POST",
        body: { ...DEFAULT_SETTINGS, ...patch },
      });
  return { ...DEFAULT_SETTINGS, ...saved };
}

// Private, durable register of withdrawal declarations. No anonymous PocketBase access.
let withdrawalSchema: Promise<void> | undefined;
async function ensureWithdrawalSchema(): Promise<void> {
  withdrawalSchema ??= (async () => {
    try { await pb("/collections/withdrawal_requests"); }
    catch (error) {
      if (!(error instanceof Error) || !error.message.includes("→ 404")) throw error;
      try {
        await pb("/collections", { method: "POST", body: {
          name: "withdrawal_requests", type: "base", listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
          fields: [
            { name: "submissionKey", type: "text", required: true, max: 36 },
            { name: "name", type: "text", required: true, max: 120 },
            { name: "email", type: "email", required: true },
            { name: "contract", type: "text", required: true, max: 2000 },
            { name: "address", type: "text", max: 500 },
            { name: "receivedAt", type: "text", required: true },
            { name: "receiptSent", type: "bool" }, { name: "notificationSent", type: "bool" },
          ], indexes: ["CREATE UNIQUE INDEX idx_withdrawal_submission ON withdrawal_requests (submissionKey)"],
        } });
      } catch (creationError) {
        // Another request may have created the same collection in the meantime.
        try { await pb("/collections/withdrawal_requests"); } catch { throw creationError; }
      }
    }
  })().catch(error => { withdrawalSchema = undefined; throw error; });
  return withdrawalSchema;
}
export async function createWithdrawal(input: import("./withdrawal").WithdrawalDeclaration): Promise<import("./withdrawal").WithdrawalRecord> {
  await ensureWithdrawalSchema();
  const find = () => pb<ListResult<import("./withdrawal").WithdrawalRecord>>(`/collections/withdrawal_requests/records?perPage=1&filter=${encodeURIComponent(`submissionKey='${escapeFilter(input.submissionKey)}'`)}`);
  const existing = (await find()).items[0];
  if (existing) {
    if (existing.email !== input.email || existing.name !== input.name || existing.contract !== input.contract || existing.address !== input.address) throw new Error("Submission key conflict");
    return existing;
  }
  try { return await pb("/collections/withdrawal_requests/records", { method: "POST", body: { ...input, receivedAt: new Date().toISOString(), receiptSent: false, notificationSent: false } }); }
  catch (error) { const saved = (await find()).items[0]; if (saved && saved.email === input.email && saved.name === input.name && saved.contract === input.contract && saved.address === input.address) return saved; throw error; }
}
export async function markWithdrawalMail(id: string, field: "receiptSent" | "notificationSent") {
  if (!/^[a-z0-9]{15}$/.test(id)) throw new Error("Invalid receipt reference");
  return pb(`/collections/withdrawal_requests/records/${id}`, { method: "PATCH", body: { [field]: true } });
}
export async function getWithdrawals(): Promise<import("./withdrawal").WithdrawalRecord[]> {
  await ensureWithdrawalSchema();
  const all: import("./withdrawal").WithdrawalRecord[] = [];
  for (let page = 1; ; page++) {
    const result = await pb<ListResult<import("./withdrawal").WithdrawalRecord>>(`/collections/withdrawal_requests/records?perPage=100&page=${page}&sort=-receivedAt`);
    all.push(...result.items); if (page >= result.totalPages) return all;
  }
}

// Customer NOS logos are protected PocketBase files; never published on R2.
export async function createNosLogo(image: Buffer): Promise<string> {
  const recent = await pb<ListResult<{id:string}>>(`/collections/nos_logos/records?perPage=1&filter=${encodeURIComponent(`created>'${new Date(Date.now()-86400000).toISOString()}'`)}`);
  if (recent.totalItems >= 300) throw new Error("L’envoi de logos est momentanément indisponible. Réessayez plus tard.");
  const form = new FormData();
  form.set("image", new Blob([new Uint8Array(image)], {type:"image/png"}), "logo-nos.png");
  const response = await fetch(`${PB_URL}/api/collections/nos_logos/records`, {method:"POST", headers:{Authorization:await getToken()}, body:form, cache:"no-store"});
  if (!response.ok) throw new Error("Impossible d’enregistrer le logo.");
  return (await response.json() as {id:string}).id;
}
export async function getNosLogo(id: string): Promise<{id:string;image:string} | null> {
  if (!/^[a-z0-9]{15}$/.test(id)) return null;
  try { return await pb(`/collections/nos_logos/records/${id}`); } catch { return null; }
}
export async function getNosLogoImage(id: string): Promise<Buffer | null> {
  const record = await getNosLogo(id);
  if (!record) return null;
  const {token} = await pb<{token:string}>("/files/token", {method:"POST"});
  const response = await fetch(`${PB_URL}/api/files/nos_logos/${id}/${encodeURIComponent(record.image)}?token=${encodeURIComponent(token)}`, {cache:"no-store"});
  return response.ok ? Buffer.from(await response.arrayBuffer()) : null;
}

// Product audience: no names, email addresses, IPs, URLs or visitor IDs are stored.
export async function recordProductEvent(event: import("./product-events").ProductEvent) {
  const path=`/collections/product_events/records?perPage=1&filter=${encodeURIComponent(`eventId='${event.eventId}'`)}`;
  if((await pb<ListResult<{id:string}>>(path)).items.length)return;
  try{await pb("/collections/product_events/records",{method:"POST",body:event});}
  catch(error){if((await pb<ListResult<{id:string}>>(path)).items.length)return;throw error;}
}
export async function getProductDailyStats():Promise<import("./product-events").ProductDailyStats[]|null>{
  try{
    const rows:import("./product-events").ProductDailyStats[]=[];
    for(let page=1;;page++){
      const data=await pb<ListResult<import("./product-events").ProductDailyStats>>(`/collections/product_daily_stats/records?perPage=500&page=${page}&sort=day,productId`);
      rows.push(...data.items);if(page>=data.totalPages)break;
    }
    return rows;
  }catch{console.error("[Product stats] Dashboard unavailable");return null;}
}

// Thirty-day, consent-based purchase journeys. No contact details or custom text.
let lastJourneyPrune = 0;
async function prunePurchaseJourneys() {
  if (Date.now() - lastJourneyPrune < 86400000) return;
  const cutoff = new Date(Date.now() - 30 * 86400000).toISOString();
  for (;;) {
    const old = await pb<ListResult<{id:string}>>(`/collections/purchase_events/records?perPage=100&fields=id&filter=${encodeURIComponent(`created<'${cutoff}'`)}`);
    if (!old.items.length) break;
    await Promise.all(old.items.map(row => pb(`/collections/purchase_events/records/${row.id}`, { method: "DELETE" })));
  }
  lastJourneyPrune = Date.now();
}
let purchaseDiagnosticSchema: Promise<void> | undefined;
async function ensurePurchaseDiagnosticSchema() {
  purchaseDiagnosticSchema ??= (async () => {
    const schema = await pb<{ fields: { name: string; [key: string]: unknown }[] }>("/collections/purchase_events");
    const fields = [...schema.fields];
    for (const field of [{ name: "errorCode", type: "text", max: 80 }, { name: "errorStatus", type: "number" }, { name: "errorRef", type: "text", max: 36 }]) {
      if (!fields.some(existing => existing.name === field.name)) fields.push(field);
    }
    if (fields.length !== schema.fields.length) await pb("/collections/purchase_events", { method: "PATCH", body: { fields } });
  })().catch(error => { purchaseDiagnosticSchema = undefined; throw error; });
  return purchaseDiagnosticSchema;
}
export async function recordPurchaseEvent(event: import("./purchase-journey").JourneyEvent) {
  if (event.kind === "checkout_error" && event.errorCode) await ensurePurchaseDiagnosticSchema();
  const path = `/collections/purchase_events/records?perPage=1&filter=${encodeURIComponent(`eventId='${event.eventId}'`)}`;
  if ((await pb<ListResult<{id:string}>>(path)).items.length) return;
  try { await pb("/collections/purchase_events/records", { method: "POST", body: event }); }
  catch (error) { if (!(await pb<ListResult<{id:string}>>(path)).items.length) throw error; }
  // Cleanup failures must not interrupt shopping or hide newly recorded events.
  try { await prunePurchaseJourneys(); } catch { console.error("[Purchase journeys] Retention cleanup unavailable"); }
}
export async function getPurchaseEvents(): Promise<import("./purchase-journey").JourneyEvent[]> {
  try { await prunePurchaseJourneys(); } catch { console.error("[Purchase journeys] Retention cleanup unavailable"); }
  const rows: import("./purchase-journey").JourneyEvent[] = [];
  const cutoff = new Date(Date.now() - 30 * 86400000).toISOString();
  for (let page = 1;; page++) {
    const list = await pb<ListResult<import("./purchase-journey").JourneyEvent>>(`/collections/purchase_events/records?perPage=500&page=${page}&sort=-created&filter=${encodeURIComponent(`created>='${cutoff}'`)}`);
    rows.push(...list.items); if (page >= list.totalPages) break;
  }
  return rows;
}

// Requested cart reminders are private operational records, separate from analytics.
let cartReminderSchema: Promise<void> | undefined;
async function ensureCartReminderSchema() {
  cartReminderSchema ??= (async () => {
    const fields = [
      ...["email", "emailHash", "tokenHash", "consentVersion"].map(name => ({ name, type: "text", required: true })),
      { name: "deliveryToken", type: "text", max: 64 },
      { name: "cart", type: "json", maxSize: 50000 }, { name: "checkoutIds", type: "json", maxSize: 10000 },
      { name: "status", type: "select", maxSelect: 1, values: ["unconfirmed", "pending", "sent", "cancelled", "purchased", "failed"] },
      ...["consentAt", "confirmedAt", "dueAt", "expiresAt"].map(name => ({ name, type: "date" })),
      { name: "created", type: "autodate", onCreate: true, onUpdate: false },
    ];
    for (const name of ["cart_reminders", "cart_reminder_claims"]) {
      const existing = await pb<ListResult<{ id: string }>>(`/collections?filter=${encodeURIComponent(`name='${name}'`)}`);
      if (existing.items.length) {
        const schema = await pb<Record<string, unknown>>(`/collections/${existing.items[0].id}`);
        if (["listRule", "viewRule", "createRule", "updateRule", "deleteRule"].some(rule => schema[rule] !== null)) throw new Error("Cart reminder collections must remain private");
        continue;
      }
      try {
        await pb("/collections", { method: "POST", body: {
          name, type: "base", listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
          fields: name === "cart_reminders" ? fields : [{ name: "expiresAt", type: "date" }],
          indexes: name === "cart_reminders" ? ["CREATE UNIQUE INDEX idx_cart_reminder_email ON cart_reminders (emailHash)", "CREATE UNIQUE INDEX idx_cart_reminder_token ON cart_reminders (tokenHash)"] : [],
        } });
      } catch (error) {
        if (!(await pb<ListResult<{ id: string }>>(`/collections?filter=${encodeURIComponent(`name='${name}'`)}`)).items.length) throw error;
      }
    }
  })().catch(error => { cartReminderSchema = undefined; throw error; });
  return cartReminderSchema;
}
export async function findCartReminder(field: "tokenHash" | "emailHash", hash: string) {
  if (!/^[a-f0-9]{64}$/.test(hash)) return null;
  await ensureCartReminderSchema();
  const data = await pb<ListResult<import("./cart-reminders").CartReminder>>(`/collections/cart_reminders/records?perPage=1&filter=${encodeURIComponent(`${field}='${hash}'`)}`);
  return data.items[0] ?? null;
}
export async function createCartReminder(input: Omit<import("./cart-reminders").CartReminder, "id">) {
  await ensureCartReminderSchema();
  return pb<import("./cart-reminders").CartReminder>("/collections/cart_reminders/records", { method: "POST", body: input });
}
export async function updateCartReminder(id: string, patch: Partial<import("./cart-reminders").CartReminder>) {
  if (!/^[a-z0-9]{15}$/.test(id)) throw new Error("Rappel invalide.");
  return pb<import("./cart-reminders").CartReminder>(`/collections/cart_reminders/records/${id}`, { method: "PATCH", body: patch });
}
export async function claimCartReminder(reminder: import("./cart-reminders").CartReminder) {
  try { await pb("/collections/cart_reminder_claims/records", { method: "POST", body: { id: reminder.id, expiresAt: reminder.expiresAt } }); return true; }
  catch { return false; } // Unique record IDs prevent concurrent workers from sending twice.
}
export async function dueCartReminders() {
  await ensureCartReminderSchema();
  const now = new Date().toISOString();
  const result = await pb<ListResult<import("./cart-reminders").CartReminder>>(`/collections/cart_reminders/records?perPage=10&sort=dueAt&filter=${encodeURIComponent(`status='pending' && dueAt<='${now}' && expiresAt>'${now}'`)}`);
  return result.items;
}
export async function hasPaidOrderSince(email: string, since: string) {
  const filter = `email='${escapeFilter(email)}' && (paymentStatus='paid' || paymentStatus='refunded') && created>='${escapeFilter(since)}'`;
  return (await pb<ListResult<{ id: string }>>(`/collections/orders/records?perPage=1&fields=id&filter=${encodeURIComponent(filter)}`)).items.length > 0;
}
export async function pruneCartReminders() {
  await ensureCartReminderSchema();
  const now = new Date().toISOString();
  for (const name of ["cart_reminders", "cart_reminder_claims"]) {
    for (;;) {
      const expired = await pb<ListResult<{ id: string }>>(`/collections/${name}/records?perPage=100&fields=id&filter=${encodeURIComponent(`expiresAt<'${now}'`)}`);
      if (!expired.items.length) break;
      await Promise.all(expired.items.map(row => pb(`/collections/${name}/records/${row.id}`, { method: "DELETE" })));
    }
  }
}

let keychainFileSchema: Promise<void> | undefined;
async function ensureKeychainFileSchema() {
  keychainFileSchema ??= (async () => {
    const existing = await pb<ListResult<{ id: string }>>(`/collections?filter=${encodeURIComponent("name='name_keychain_files'")}`);
    if (existing.items.length) {
      const schema = await pb<{ fields: { name: string; protected?: boolean }[]; [key: string]: unknown }>(`/collections/${existing.items[0].id}`);
      if (["listRule","viewRule","createRule","updateRule","deleteRule"].some(rule=>schema[rule]!==null) || !schema.fields.some(field=>field.name==="file"&&field.protected)) throw new Error("Les fichiers de porte-clés doivent rester privés.");
      return;
    }
    try {
      await pb("/collections", { method: "POST", body: {
        name: "name_keychain_files", type: "base", listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        fields: [
          ...["uniqueKey","orderId","originalName"].map(name=>({name,type:"text"})),
          {name:"orderNumber",type:"number"},{name:"itemIndex",type:"number"},
          {name:"source",type:"select",maxSelect:1,values:["order","admin"]}, {name:"configuration",type:"json",maxSize:5000},
          {name:"file",type:"file",maxSelect:1,maxSize:100*1024*1024,protected:true}, {name:"created",type:"autodate",onCreate:true,onUpdate:false},
        ], indexes:["CREATE UNIQUE INDEX idx_name_keychain_file ON name_keychain_files (uniqueKey)"],
      } });
    } catch(error) { if (!(await pb<ListResult<{id:string}>>(`/collections?filter=${encodeURIComponent("name='name_keychain_files'")}`)).items.length) throw error; }
  })().catch(error=>{keychainFileSchema=undefined;throw error;});
  return keychainFileSchema;
}
export async function listKeychainFiles(orderId?: string) {
  await ensureKeychainFileSchema();
  const filter = orderId ? `&filter=${encodeURIComponent(`orderId='${escapeFilter(orderId)}'`)}` : "";
  return (await pb<ListResult<import("./name-keychain").KeychainFile>>(`/collections/name_keychain_files/records?perPage=100&sort=-created${filter}`)).items;
}
export async function saveKeychainFile(input: { uniqueKey: string; orderId: string; orderNumber: number; itemIndex: number; source: "order"|"admin"; configuration: import("./name-keychain").KeychainConfiguration }, bytes: Uint8Array) {
  await ensureKeychainFileSchema();
  const path = `/collections/name_keychain_files/records?perPage=1&filter=${encodeURIComponent(`uniqueKey='${escapeFilter(input.uniqueKey)}'`)}`;
  const existing = (await pb<ListResult<import("./name-keychain").KeychainFile>>(path)).items[0];
  if(existing)return existing;
  const name = `porte-cles-${input.configuration.name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9-]/gi,"-").toLowerCase()}.3mf`;
  validatePrintFile(name,bytes);
  const form = new FormData();
  for(const [key,value] of Object.entries(input))form.set(key,typeof value==="object"?JSON.stringify(value):String(value));
  form.set("originalName",name);
  form.set("file",new Blob([new Uint8Array(bytes)],{type:"application/octet-stream"}),name);
  const send=()=>fetch(`${PB_URL}/api/collections/name_keychain_files/records`,{method:"POST",headers:{Authorization:cachedToken?.value||""},body:form,cache:"no-store"});
  await getToken();let response=await send();
  if(response.status===401){cachedToken=null;await getToken();response=await send();}
  if(!response.ok){const duplicate=(await pb<ListResult<import("./name-keychain").KeychainFile>>(path)).items[0];if(duplicate)return duplicate;throw new Error("Impossible d’enregistrer le fichier du porte-clés.");}
  return response.json() as Promise<import("./name-keychain").KeychainFile>;
}
export async function downloadKeychainFile(id: string) {
  if(!/^[a-z0-9]{15}$/.test(id))return null;
  const record=await pb<import("./name-keychain").KeychainFile>(`/collections/name_keychain_files/records/${id}`);
  if(!record.file)return null;
  const {token}=await pb<{token:string}>("/files/token",{method:"POST"});
  const response=await fetch(`${PB_URL}/api/files/name_keychain_files/${id}/${encodeURIComponent(record.file)}?token=${encodeURIComponent(token)}`,{cache:"no-store"});
  if(!response.ok)throw new Error("Fichier indisponible.");
  return {record,response};
}

export async function updateCustomerProfile(id: string, profile: Pick<Customer, "name" | "phone" | "addressLine1" | "addressLine2" | "postalCode" | "city" | "country">): Promise<void> {
  if (!/^[a-z0-9]{15}$/.test(id)) throw new Error("Compte invalide.");
  await pb(`/collections/customers/records/${id}`, { method: "PATCH", body: profile });
}

/** Private library inventory and previews, never served via the public media proxy. */
export async function downloadLibrarySnapshot(): Promise<Uint8Array> {
  const record=(await pb<{items:{id:string;bundle:string}[]}>("/collections/library_snapshots/records?perPage=1&sort=-created")).items[0];
  if(!record?.bundle)throw new Error("Aucun inventaire de bibliothèque synchronisé.");
  const {token}=await pb<{token:string}>("/files/token",{method:"POST"});
  const response=await fetch(`${PB_URL}/api/files/library_snapshots/${record.id}/${encodeURIComponent(record.bundle)}?token=${encodeURIComponent(token)}`,{cache:"no-store"});
  if(!response.ok)throw new Error("Inventaire privé indisponible.");
  return new Uint8Array(await response.arrayBuffer());
}

// Postage originals and combined address PDFs are private manufacturing documents.
let postageSchema:Promise<void>|undefined;
async function ensurePostageSchema(){
 postageSchema??=(async()=>{
  const existing=await pb<{items:{id:string}[]}>(`/collections?filter=${encodeURIComponent("name='postage_labels'")}`);
  if(existing.items[0]){
   const schema=await pb<{fields:{name:string;protected?:boolean}[];[key:string]:unknown}>(`/collections/${existing.items[0].id}`);
   if(['listRule','viewRule','createRule','updateRule','deleteRule'].some(k=>schema[k]!==null)||['source','preview','output'].some(name=>!schema.fields.some(f=>f.name===name&&f.protected)))throw Error('Le gestionnaire d’étiquettes doit rester privé.');return;
  }
  await pb('/collections',{method:'POST',body:{name:'postage_labels',type:'base',listRule:null,viewRule:null,createRule:null,updateRule:null,deleteRule:null,fields:[
   {name:'label',type:'text'},{name:'sourceName',type:'text'},{name:'settings',type:'json',maxSize:5000},{name:'address',type:'json',maxSize:5000},{name:'printed',type:'bool'},
   ...['source','preview','output'].map(name=>({name,type:'file',protected:true,maxSelect:1,maxSize:15*1024*1024})),{name:'created',type:'autodate',onCreate:true,onUpdate:false},
  ]}});
 })().catch(e=>{postageSchema=undefined;throw e;});return postageSchema;
}
export async function listPostageLabels(){await ensurePostageSchema();return (await pb<{items:import('./postage-labels').PostageLabelRecord[]}>('/collections/postage_labels/records?perPage=100&sort=-created')).items;}
export async function getPostageLabel(id:string){if(!/^[a-z0-9]{15}$/.test(id))return null;await ensurePostageSchema();return pb<import('./postage-labels').PostageLabelRecord>('/collections/postage_labels/records/'+id);}
async function postageForm(form:FormData,id?:string){
 await getToken();const send=()=>fetch(`${PB_URL}/api/collections/postage_labels/records${id?'/'+id:''}`,{method:id?'PATCH':'POST',headers:{Authorization:cachedToken?.value||''},body:form,cache:'no-store'});
 let response=await send();if(response.status===401){cachedToken=null;await getToken();response=await send();}if(!response.ok)throw Error('Impossible d’enregistrer l’étiquette privée.');return response.json() as Promise<import('./postage-labels').PostageLabelRecord>;
}
export async function savePostageSource(input:{label:string;sourceName:string;settings:import('./postage-labels').PostageSettings},source:Uint8Array,preview:Uint8Array){
 await ensurePostageSchema();const form=new FormData();for(const [key,value]of Object.entries(input))form.set(key,typeof value==='object'?JSON.stringify(value):value);
 form.set('address',JSON.stringify({}));form.set('printed','false');form.set('source',new Blob([new Uint8Array(source)],{type:'application/pdf'}),'timbre-original.pdf');form.set('preview',new Blob([new Uint8Array(preview)],{type:'image/png'}),'apercu-timbre.png');return postageForm(form);
}
export async function updatePostageLabel(id:string,input:{settings?:import('./postage-labels').PostageSettings;address?:import('./postage-labels').PostageAddress;printed?:boolean},output?:Uint8Array){
 if(!/^[a-z0-9]{15}$/.test(id))throw Error('Étiquette introuvable.');const form=new FormData();for(const [key,value]of Object.entries(input))form.set(key,typeof value==='object'?JSON.stringify(value):String(value));
 if(output)form.set('output',new Blob([new Uint8Array(output)],{type:'application/pdf'}),'timbre-et-adresse.pdf');return postageForm(form,id);
}
export async function downloadPostageDocument(record:import('./postage-labels').PostageLabelRecord,type:'source'|'preview'|'output'){
 const filename=record[type];if(!filename)return null;const {token}=await pb<{token:string}>('/files/token',{method:'POST'});
 const response=await fetch(`${PB_URL}/api/files/postage_labels/${record.id}/${encodeURIComponent(filename)}?token=${encodeURIComponent(token)}`,{cache:'no-store'});if(!response.ok)throw Error('Document privé indisponible.');return response;
}

export async function getMediationCertificate(): Promise<Uint8Array<ArrayBuffer>> {
  const record = await pb<{ pdf_base64: string }>("/collections/admin_documents/records/mediation261209?fields=pdf_base64");
  return Uint8Array.from(Buffer.from(record.pdf_base64, "base64"));
}

import type { NoticeRow, NoticeMap } from "./product-notices";
import { fidgetParts, packSlug } from "./product-notices";

export async function getNoticeRows(productKey:string) {
  const filter=encodeURIComponent(`productKey='${escapeFilter(productKey)}'`);
  return (await pb<ListResult<NoticeRow>>(`/collections/product_notices/records?perPage=500&filter=${filter}`)).items;
}
export async function saveNoticeRow(record:Omit<NoticeRow,"id">, id?:string) {
  return pb<NoticeRow>("/collections/product_notices/records"+(id?"/"+id:""),{method:id?"PATCH":"POST",body:record});
}
export async function getPublishedNotices(id:string,slug=""):Promise<NoticeMap>{
  const filter=encodeURIComponent(`productKey='${escapeFilter(id)}' && status='Validé'`);
  const {items:rows}=await pb<ListResult<Pick<NoticeRow,"variantKey"|"published">>>(
    `/collections/product_notices/records?fields=variantKey,published&perPage=500&filter=${filter}`
  );
  const notices:NoticeMap={};
  for(const r of rows) if(r.published) notices[r.variantKey]=r.published;
  if(slug===packSlug && notices.base){
    const members=await Promise.all(fidgetParts.map(getProductBySlug));
    const parts=await Promise.all(members.map(async p=>p?(await getNoticeRows(p.id)).find(r=>r.variantKey==="base")?.published:null));
    if(parts.some(n=>!n)) return {};
    notices.base.paragraphs=[...new Set([...notices.base.paragraphs,...parts.flatMap(n=>n?.paragraphs??[])])];
    notices.base.values.warning=[...new Set([notices.base.values.warning,...parts.map(n=>n?.values.warning)].filter(Boolean))].join(" ");
  }
  return notices;
}

type DogFrameRecord = {id: string; configuration: import("./dog-frame").DogFrameDesign; photos: string};
export async function saveDogFrame(configuration: DogFrameRecord["configuration"], archive: Uint8Array) {
  const form = new FormData();
  form.set("configuration", JSON.stringify(configuration));
  form.set("photos", new Blob([new Uint8Array(archive)], {type:"application/zip"}), "photos.zip");
  const response = await fetch(`${PB_URL}/api/collections/dog_frame_designs/records`, {method:"POST", headers:{Authorization:await getToken()}, body:form, cache:"no-store"});
  if (!response.ok) throw new Error("Impossible d’enregistrer le cadre.");
  return (await response.json() as DogFrameRecord).id;
}
export async function getDogFrame(id: string) {
  if (!/^[a-z0-9]{15}$/.test(id)) return null;
  return pb<DogFrameRecord>(`/collections/dog_frame_designs/records/${id}`).catch(() => null);
}
export async function downloadDogFramePhotos(id: string) {
  const design = await getDogFrame(id);
  if (!design) return null;
  const { token } = await pb<{token:string}>("/files/token", {method:"POST"});
  const response = await fetch(`${PB_URL}/api/files/dog_frame_designs/${id}/${encodeURIComponent(design.photos)}?token=${encodeURIComponent(token)}`, {cache:"no-store"});
  return response.ok ? response.body : null;
}

export async function getOrderByNumber(number: number): Promise<Order | null> {
  if (!Number.isSafeInteger(number) || number < 1) return null;
  const result = await pb<ListResult<PbOrder>>(`/collections/orders/records?perPage=1&filter=number%3D${number}`);
  return result.items[0] ? mapOrder(result.items[0]) : null;
}

export async function getCartShippingPolicies(ids: string[]) {
  const filter = ids.map(id => `id='${escapeFilter(id)}'`).join(" || ");
  const result = await pb<ListResult<Pick<PbProduct, "id" | "shippingPolicy">>>(
    `/collections/products/records?fields=id,shippingPolicy&perPage=100&filter=${encodeURIComponent(filter)}`
  );
  return Object.fromEntries(result.items.map(row => [row.id, row.shippingPolicy || null]));
}
