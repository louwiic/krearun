"use server";

import { announcementSpeed } from "@/lib/announcement";
import { parseHomeHighlight, highlightMediaUrl } from "@/lib/home-highlight";
import { setAdminNotice } from "@/lib/admin-notice";
import { parseMetropolitanShipping } from "@/lib/metropolitan-shipping";
import { parseCartFlashOffer, parseReunionOfferDate } from "@/lib/cart-flash-offer";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  createAdminSession,
  destroyAdminSession,
  isAdmin,
  verifyAdminCredentials,
} from "@/lib/auth";
import {
  createProduct,
  deleteReview,
  createInventoryColor,
  deleteProduct,
  getInventoryColors,
  getOrderById,
  getProductById,
  getProductBySlug,
  getNewsletterRecords,
  getOrders,
  setMailingContactIgnored,
  removeNewsletterContact,
  updateReviewApproval,
  saveSettings,
  updateInventoryColor,
  updateOrderStatus,
  updateProduct,
  uploadProductPhotos,
  uploadProductVideo,
} from "@/lib/store";
import {
  sendAdminOrderStatus,
  sendCustomOrderEmail,
  sendNewsletterBroadcast,
  sendNewsletterEmail,
  sendOrderDelivered,
  sendOrderShipped,
} from "@/lib/email";
import { slugify } from "@/lib/format";
import { privateSaleSlug, parsePrivateSale } from "@/lib/private-sales";
import { newsletterPublicUrl } from "@/lib/newsletter-urls";
import { mailingContacts, newsletterCampaignContacts, newsletterRecipients, type RecipientMode } from "@/lib/newsletter-targeting";
import { uploadSiteImageToR2, uploadSiteMediaToR2 } from "@/lib/r2";
import { DEFAULT_PICKUP_POINTS } from "@/lib/pickup";
import { DEFAULT_STORE_CATEGORIES } from "@/lib/categories";
import { normalizeQuantityDiscounts } from "@/lib/quantity-discounts";
import { isProductionStatus } from "@/lib/order-management";
import type { Category, OrderStatus, Product, ProductColor, ProductVariant, QuantityDiscount } from "@/lib/types";

// ─── Auth ───────────────────────────────────────────────────

export async function loginAction(
  _prev: { error?: string } | undefined,
  formData: FormData
): Promise<{ error?: string }> {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");

  if (!(await verifyAdminCredentials(email, password))) {
    return { error: "Identifiants incorrects." };
  }

  await createAdminSession();
  redirect(String(formData.get("suivant") || "/admin"));
}

export async function logoutAction() {
  await destroyAdminSession();
  redirect("/admin/login");
}

async function requireAdmin() {
  if (!(await isAdmin())) redirect("/admin/login");
}

// ─── Produits ───────────────────────────────────────────────

function parseColors(raw: string): ProductColor[] {
  // Format : "Crème:#f3ead9, Sauge:#b8c8a8"
  return raw
    .split(",")
    .map((part) => {
      const [name, hex] = part.split(":").map((s) => s.trim());
      return name && hex ? { name, hex } : null;
    })
    .filter((c): c is ProductColor => c !== null);
}

function slugPart(value: string): string {
  return slugify(value || "point-retrait").slice(0, 80);
}

function parseVariants(raw: string): ProductVariant[] {
  try {
    const parsed = JSON.parse(raw) as Partial<ProductVariant>[];
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 30).flatMap((variant) => {
      const name = String(variant.name ?? "").trim().slice(0, 100);
      if (!name) return [];
      const rawId = String(variant.id ?? "");
      return [{
        id: /^[a-zA-Z0-9-]{8,80}$/.test(rawId) ? rawId : `variant-${crypto.randomUUID()}`,
        name,
        priceCents: Math.max(0, Math.round(Number(variant.priceCents) || 0)),
        stock: Math.max(0, Math.floor(Number(variant.stock) || 0)),
        weightGrams: Math.max(0, Math.floor(Number(variant.weightGrams) || 0)),
        image: String(variant.image ?? "").trim().slice(0, 1000),
        active: variant.active !== false,
      }];
    });
  } catch {
    return [];
  }
}

// Convertit les photos en WebP (max 1600 px, qualité 82) avant envoi
// vers R2. Les SVG restent tels quels (déjà légers, vectoriels).
async function toWebp(files: File[]): Promise<File[]> {
  const sharp = (await import("sharp")).default;
  const out: File[] = [];
  for (const file of files) {
    if (file.type === "image/svg+xml") {
      out.push(file);
      continue;
    }
    try {
      const buffer = await sharp(Buffer.from(await file.arrayBuffer()))
        .rotate() // respecte l'orientation EXIF
        .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();
      const name = file.name.replace(/\.[^.]+$/, "") + ".webp";
      out.push(new File([new Uint8Array(buffer)], name, { type: "image/webp" }));
    } catch {
      out.push(file); // format non géré par sharp → on envoie l'original
    }
  }
  return out;
}

function runFfmpeg(args: string[]) {
  return new Promise<void>((resolve, reject) => {
    // Dynamic import keeps Turbopack from tracing Node internals across the app.
    import("node:child_process").then(({ spawn }) => {
      const child = spawn("ffmpeg", args, { stdio: "ignore" });
      child.on("error", reject);
      child.on("close", (code) => {
        if (code === 0) resolve();
        else reject(new Error(`ffmpeg exited with ${code}`));
      });
    }, reject);
  });
}

async function toWebMp4(file: File): Promise<File> {
  if (!file.type.startsWith("video/")) return file;
  const [{ mkdtemp, readFile, rm, writeFile }, { tmpdir }, { join }] = await Promise.all([
    import("node:fs/promises"),
    import("node:os"),
    import("node:path"),
  ]);
  const dir = await mkdtemp(join(tmpdir(), "krearun-video-"));
  const input = join(dir, file.name || "input-video");
  const output = join(dir, "video-web.mp4");

  try {
    await writeFile(input, Buffer.from(await file.arrayBuffer()));
    await runFfmpeg([
      "-y",
      "-i",
      input,
      "-vf",
      "scale='min(720,iw)':-2",
      "-an",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "28",
      "-movflags",
      "+faststart",
      output,
    ]);
    const buffer = await readFile(output);
    const name = file.name.replace(/\.[^.]+$/, "") + ".mp4";
    return new File([new Uint8Array(buffer)], name, { type: "video/mp4" });
  } catch {
    return file;
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

export async function saveProductAction(formData: FormData) {
  await requireAdmin();

  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!name) redirect("/admin/produits");

  const privateSale = formData.get("privateSale") === "on";
  const existingProduct = id ? await getProductById(id) : null;
  const validatedOffer = privateSale ? parsePrivateSale(formData, true) : null;

  const existingImages = String(formData.get("images") ?? "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 8);
  const newFiles = formData
    .getAll("nouvelles_images")
    .filter((f): f is File => f instanceof File && f.size > 0);
  const videoFile = formData.get("nouvelle_video");
  let videoUrl = String(formData.get("videoUrl") ?? "").trim();

  const compareAtRaw = String(formData.get("compareAt") ?? "").replace(",", ".");
  const priceRaw = String(formData.get("price") ?? "0").replace(",", ".");
  const inventoryColorIds = formData.getAll("inventoryColorIds").map(String);
  let variants = parseVariants(String(formData.get("variantsJson") ?? "[]"));
  let quantityDiscounts: QuantityDiscount[] = [];
  try {
    quantityDiscounts = normalizeQuantityDiscounts(
      JSON.parse(String(formData.get("quantityDiscountsJson") ?? "[]"))
    );
  } catch {
    quantityDiscounts = [];
  }
  const inventoryColors =
    inventoryColorIds.length > 0
      ? (await getInventoryColors({ includeInactive: true }))
          .filter((color) => inventoryColorIds.includes(color.id))
          .map((color) => ({ name: color.name, hex: color.hex, ...(color.swatchImage ? {swatchImage:color.swatchImage} : {}) }))
      : [];

  const data = {
    name,
    slug: privateSale
      ? privateSaleSlug(name, existingProduct?.privateSale ? existingProduct.slug : undefined)
      : slugify(String(formData.get("slug") ?? "") || name),
    tagline: String(formData.get("tagline") ?? "").trim(),
    description: String(formData.get("description") ?? "").trim(),
    ...(formData.has("shippingPolicy") ? { shippingPolicy: formData.get("shippingPolicy") === "free" ? "free" as const : "standard" as const } : {}),
    priceCents: validatedOffer?.priceCents ?? Math.round(parseFloat(priceRaw || "0") * 100),
    compareAtCents: compareAtRaw
      ? Math.round(parseFloat(compareAtRaw) * 100)
      : null,
    category: String(formData.get("category") ?? "deco") as Category,
    images: existingImages,
    videoUrl,
    weightGrams: Math.max(0, parseInt(String(formData.get("weightGrams") ?? "0"), 10) || 0),
    colors: [
      ...inventoryColors,
      ...parseColors(String(formData.get("colors") ?? "")),
    ],
    stock: variants.length > 0
      ? variants.filter((variant) => variant.active).reduce((total, variant) => total + variant.stock, 0)
      : Math.max(0, parseInt(String(formData.get("stock") ?? "0"), 10) || 0),
    privateSale,
    featured: !privateSale && formData.get("featured") === "on",
    active: formData.get("active") === "on",
    isNew: formData.get("isNew") === "on",
    preorder: formData.get("preorder") === "on",
    partnerShared: !privateSale && formData.get("partnerShared") === "on",
    namePersonalizationEnabled: formData.get("namePersonalizationEnabled") === "on",
    namePersonalizationPriceCents: Math.max(
      0,
      Math.round(
        (parseFloat(
          String(formData.get("namePersonalizationPrice") ?? "0").replace(",", ".")
        ) || 0) * 100
      )
    ),
    variants,
    quantityDiscounts,
  };

  const product = id ? await updateProduct(id, data) : await createProduct(data);
  if (!product) { await setAdminNotice("error", "Impossible d’enregistrer le produit. Réessayez."); redirect("/admin/produits"); }

  // Les nouvelles photos sont compressées en WebP puis stockées dans R2.
  if (product && newFiles.length > 0) {
    const slots = Math.max(0, 8 - existingImages.length);
    const urls = await uploadProductPhotos(product.id, await toWebp(newFiles.slice(0, slots)));
    await updateProduct(product.id, { images: [...existingImages, ...urls].slice(0, 8) });
  }

  if (product && videoFile instanceof File && videoFile.size > 0) {
    videoUrl = await uploadProductVideo(product.id, await toWebMp4(videoFile));
    await updateProduct(product.id, { videoUrl });
  }

  if (product && variants.length > 0) {
    let changed = false;
    variants = await Promise.all(variants.map(async (variant) => {
      const imageFile = formData.get(`variant_image_${variant.id}`);
      if (!(imageFile instanceof File) || imageFile.size === 0) return variant;
      const [url] = await uploadProductPhotos(product.id, await toWebp([imageFile]));
      changed = true;
      return { ...variant, image: url };
    }));
    if (changed) await updateProduct(product.id, { variants });
  }

  revalidatePath("/", "layout");
  revalidatePath("/api/partenaires/produits");
  await setAdminNotice("success", "Produit enregistré.");
  redirect(privateSale && product ? `/admin/produits/${product.id}` : "/admin/produits");
}

export async function deleteProductAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (id && (await getProductById(id))) {
    await deleteProduct(id);
  }
  revalidatePath("/", "layout");
  await setAdminNotice("success", "Suppression du produit terminée.");
  redirect("/admin/produits");
}

export async function bulkUpdateProductsAction(formData: FormData) {
  await requireAdmin();

  const ids = [...new Set(formData.getAll("ids").map(String))]
    .filter((id) => /^[a-z0-9]{15}$/.test(id))
    .slice(0, 200);
  const action = String(formData.get("bulk_action") ?? "");

  let patch: Partial<Product> | null = null;

  switch (action) {
    case "priority_high": patch = { deliveryPriority: "high" }; break;
    case "priority_low": patch = { deliveryPriority: "low" }; break;
    case "priority_clear": patch = { deliveryPriority: "" }; break;
    case "delay_clear": patch = { deliveryDays: 0 }; break;
    case "delivery_days": {
      const days = Number(formData.get("delivery_days"));
      if (!Number.isSafeInteger(days) || days < 1) {
        await setAdminNotice("error", "Indiquez un nombre entier positif de jours ouvrés.");
        redirect("/admin/produits");
      }
      patch = { deliveryDays: days };
      break;
    }
    case "publish": patch = { active: true }; break;
    case "hide": patch = { active: false }; break;
    case "new_on": patch = { isNew: true }; break;
    case "new_off": patch = { isNew: false }; break;
    case "preorder_on": patch = { preorder: true }; break;
    case "preorder_off": patch = { preorder: false }; break;
    case "featured_on": patch = { featured: true }; break;
    case "featured_off": patch = { featured: false }; break;
    case "partner_on": patch = { partnerShared: true }; break;
    case "partner_off": patch = { partnerShared: false }; break;
  }

  if (!patch || !ids.length || formData.getAll("ids").length > 200) {
    await setAdminNotice("error", "Choisissez une action et sélectionnez entre 1 et 200 produits.");
    redirect("/admin/produits");
  }
  const changes = patch;
  const results = await Promise.all(ids.map(id => updateProduct(id, changes)));
  const failures = results.filter(result => !result).length;

  revalidatePath("/", "layout");
  revalidatePath("/admin/produits");
  revalidatePath("/api/partenaires/produits");
  if (failures) await setAdminNotice("error", `Échec de la mise à jour pour ${failures} produit(s) sur ${ids.length}. Vous pouvez réessayer.`);
  else await setAdminNotice("success", "Mise à jour des produits terminée.");
  redirect("/admin/produits");
}

// ─── Inventaire matière ────────────────────────────────────

export async function saveInventoryColorAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const hex = String(formData.get("hex") ?? "").trim();
  const stockGrams = Number(formData.get("stockGrams"));
  const sortOrder = Number(formData.get("sortOrder"));
  let swatchImage = String(formData.get("swatchImage") ?? "").trim();
  const swatchFile = formData.get("swatchFile");
  let error = "";
  try {
    if (!name || name.length > 100 || !/^#[a-f0-9]{6}$/i.test(hex) || !Number.isSafeInteger(stockGrams) || stockGrams < 0 || !Number.isSafeInteger(sortOrder)) throw new Error("Validation");
    if (swatchImage && (swatchImage.length > 1000 || !/^(?:https:\/\/|\/api\/r2\/(?:site|products)\/)/i.test(swatchImage))) throw new Error("Image invalide");
    if (swatchFile instanceof File && swatchFile.size > 0) {
      if (swatchFile.size > 5 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(swatchFile.type)) throw new Error("Image invalide");
      const sharp = (await import("sharp")).default;
      const bytes = await sharp(Buffer.from(await swatchFile.arrayBuffer())).rotate().resize({ width: 1200, height: 1200, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
      swatchImage = await uploadSiteImageToR2("inventory", new File([new Uint8Array(bytes)], "pastille.webp", {type:"image/webp"}));
    }
    const data = { name, hex, ...(formData.has("swatchImage") ? {swatchImage} : {}), stockGrams, active: formData.get("active") === "on", note: String(formData.get("note") ?? "").trim(), sortOrder };
    const saved = id ? await updateInventoryColor(id, data) : await createInventoryColor(data);
    if (!saved) throw new Error("Persistence");
  } catch { error = "Impossible d’enregistrer la couleur. Vérifiez le nom, la couleur et les quantités, puis réessayez."; }
  if (error) { await setAdminNotice("error", error); redirect("/admin/inventaire"); }
  revalidatePath("/", "layout");
  revalidatePath("/admin/inventaire");
  revalidatePath("/admin/produits", "layout");
  await setAdminNotice("success", `${name} : ${id ? "modifications enregistrées" : "couleur ajoutée"}. ${formData.get("active") === "on" ? "Disponible" : "Indisponible sur la boutique"}.`);
  redirect(`/admin/inventaire${id ? `#couleur-${id}` : ""}`);
}

export async function toggleInventoryColorAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const active = formData.get("active") === "on";
  const saved = id ? await updateInventoryColor(id, { active }) : null;
  await setAdminNotice(saved ? "success" : "error", saved ? `Couleur ${active ? "disponible" : "indisponible"} sur la boutique.` : "Impossible de modifier la disponibilité de cette couleur.");
  revalidatePath("/", "layout");
  revalidatePath("/admin/inventaire");
  revalidatePath("/admin/produits", "layout");
  redirect("/admin/inventaire");
}

// ─── Commandes ──────────────────────────────────────────────

export async function updateOrderStatusAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "") as OrderStatus;
  const trackingNumber = String(formData.get("trackingNumber") ?? "").trim();
  if (!/^[a-z0-9]{15}$/.test(id) || !isProductionStatus(status) || trackingNumber.length > 500) throw new Error("Modification de statut invalide.");

  const previous = await getOrderById(id);
  const order = await updateOrderStatus(id, status, { trackingNumber });
  if (!order) throw new Error("La commande n'a pas pu être mise à jour.");

  // Notifications only when explicitly requested from the order detail form.
  if (order.email && formData.get("notifyCustomer") === "on" && previous && previous.status !== status) {
    try {
      if (status === "shipped") await sendOrderShipped(order);
      if (status === "delivered") await sendOrderDelivered(order);
      await sendAdminOrderStatus(order, previous.status);
    } catch (e) {
      console.error("E-mail de statut :", e);
    }
  }

  revalidatePath("/admin/commandes");
  revalidatePath(`/admin/commandes/${id}`);
  revalidatePath("/admin");
  await setAdminNotice("success", "Statut de la commande enregistré.");
  redirect(`/admin/commandes/${id}`);
}

export type SendOrderEmailResult = {
  success?: string;
  error?: string;
};

export type SendNewsletterResult = {
  success?: string;
  error?: string;
  broadcastId?: string;
};

export async function uploadNewsletterImageAction(formData: FormData): Promise<{
  url?: string;
  error?: string;
}> {
  await requireAdmin();
  const image = formData.get("image");
  if (!(image instanceof File) || image.size === 0) {
    return { error: "Choisissez une image." };
  }
  if (!image.type.startsWith("image/") || image.size > 10 * 1024 * 1024) {
    return { error: "L’image doit être au format image et peser moins de 10 Mo." };
  }

  try {
    const [optimized] = await toWebp([image]);
    return { url: newsletterPublicUrl(await uploadSiteImageToR2("newsletter", optimized)) };
  } catch {
    return { error: "Le téléversement de l’image a échoué." };
  }
}

export async function sendNewsletterAction(
  _previous: SendNewsletterResult,
  formData: FormData,
): Promise<SendNewsletterResult> {
  await requireAdmin();

  const subject = String(formData.get("subject") ?? "").trim();
  const html = String(formData.get("html") ?? "").trim();
  const mode = String(formData.get("recipientMode") ?? "test");
  const testEmail = String(formData.get("testEmail") ?? "").trim().toLowerCase();
  const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

  if (subject.length < 3 || subject.length > 160 || /[\r\n]/.test(subject)) {
    return { error: "L’objet doit contenir entre 3 et 160 caractères." };
  }
  if (html.length < 20 || html.length > 100_000) {
    return { error: "Le contenu HTML doit contenir entre 20 et 100 000 caractères." };
  }

  if (mode === "test") {
    if (!isEmail(testEmail)) return { error: "Saisissez une adresse e-mail de test valide." };
    return await sendNewsletterEmail(testEmail, subject, html)
      ? { success: `E-mail de test envoyé à ${testEmail}.` }
      : { error: "Le service d’envoi a refusé l’e-mail de test." };
  }
  if (!["all", "recent", "older", "custom"].includes(mode)) return { error: "Choix de destinataires invalide." };
  if (formData.get("confirmed") !== "on") return { error: "Confirmez l’envoi aux destinataires sélectionnés." };

  const [records, orders] = await Promise.all([getNewsletterRecords(), getOrders()]);
  const contacts = newsletterCampaignContacts(mailingContacts(records, orders));
  const recipients = newsletterRecipients(contacts, mode as Exclude<RecipientMode, "test">, formData.getAll("selectedEmails").map(String));
  if (!recipients.length) return { error: "Aucun abonné dans cette sélection." };
  try {
    const broadcast = await sendNewsletterBroadcast(recipients, subject, html);
    return { success: `Campagne mise en file chez Resend pour ${broadcast.recipients} abonné${broadcast.recipients > 1 ? "s" : ""}.`, broadcastId: broadcast.id };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "L’envoi de la campagne n’a pas pu être confirmé." };
  }
}

export async function setSubscriberIgnoredAction(formData: FormData) {
  await requireAdmin();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Contact invalide.");
  await setMailingContactIgnored(email, formData.get("ignored") === "true");
  revalidatePath("/admin/newsletter");
  await setAdminNotice("success", "Préférence du contact enregistrée.");
}

export async function deleteSubscriberAction(formData: FormData) {
  await requireAdmin();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Contact invalide.");
  const orders = await getOrders();
  await removeNewsletterContact(email, orders.some((order) => order.status !== "cancelled" && order.email.trim().toLowerCase() === email));
  revalidatePath("/admin/newsletter");
  await setAdminNotice("success", "Contact retiré de la newsletter.");
}

export async function resendOrderShippedAction(
  _previous: SendOrderEmailResult,
  formData: FormData,
): Promise<SendOrderEmailResult> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!/^[a-z0-9]{15}$/.test(id)) return { error: "Commande invalide." };
  const order = await getOrderById(id);
  if (!order) return { error: "Commande introuvable." };
  if (order.status !== "shipped") {
    return { error: "Seules les commandes expédiées peuvent recevoir cet e-mail." };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(order.email)) {
    return { error: "Cette commande ne contient pas d’adresse e-mail valide." };
  }
  const sent = await sendOrderShipped(order);
  return sent
    ? { success: `E-mail d’expédition renvoyé à ${order.email}.` }
    : { error: "L’e-mail n’a pas pu être envoyé. Vérifie la configuration Resend ou SMTP." };
}

export async function sendOrderEmailAction(
  _previous: SendOrderEmailResult,
  formData: FormData,
): Promise<SendOrderEmailResult> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const subject = String(formData.get("subject") ?? "").trim();
  const message = String(formData.get("message") ?? "").trim();

  if (!/^[a-z0-9]{15}$/.test(id)) return { error: "Commande invalide." };
  if (subject.length < 3 || subject.length > 160 || /[\r\n]/.test(subject)) {
    return { error: "L’objet doit contenir entre 3 et 160 caractères." };
  }
  if (!message || message.length > 5_000) {
    return { error: "Le message est obligatoire et limité à 5 000 caractères." };
  }

  const order = await getOrderById(id);
  if (!order) return { error: "Commande introuvable." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(order.email)) {
    return { error: "Cette commande ne contient pas d’adresse e-mail valide." };
  }

  const sent = await sendCustomOrderEmail(order, subject, message);
  return sent
    ? { success: `E-mail envoyé à ${order.email}.` }
    : { error: "L’e-mail n’a pas pu être envoyé. Vérifie la configuration Resend ou SMTP." };
}

// ─── Avis clients ───────────────────────────────────────────

export async function approveReviewAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (id) await updateReviewApproval(id, true);
  revalidatePath("/", "layout");
  revalidatePath("/admin/avis");
  await setAdminNotice("success", "Avis approuvé et publié.");
  redirect("/admin/avis");
}

export async function hideReviewAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (id) await updateReviewApproval(id, false);
  revalidatePath("/", "layout");
  revalidatePath("/admin/avis");
  await setAdminNotice("success", "Avis masqué.");
  redirect("/admin/avis");
}

export async function deleteReviewAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (id) await deleteReview(id);
  revalidatePath("/", "layout");
  revalidatePath("/admin/avis");
  await setAdminNotice("success", "Avis supprimé.");
  redirect("/admin/avis");
}

// ─── Réglages ───────────────────────────────────────────────

export async function saveCartFlashOfferAction(formData: FormData) {
  await requireAdmin();
  const raw = JSON.stringify({
    id: crypto.randomUUID(),
    enabled: formData.get("enabled") === "on",
    target: formData.get("target"),
    percent: Number(formData.get("percent")),
    seconds: Number(formData.get("seconds")),
    startsAt: parseReunionOfferDate(String(formData.get("startsAt") ?? "")),
    endsAt: parseReunionOfferDate(String(formData.get("endsAt") ?? "")),
  });
  if (!parseCartFlashOffer(raw)) {
    await setAdminNotice("error", "Vérifiez la remise, la durée et les dates de l’offre flash. La fin doit suivre le début.");
    redirect("/admin/parametres#offre-flash-panier");
  }
  try {
    await saveSettings({ cart_flash_offer_json: raw });
  } catch {
    await setAdminNotice("error", "Impossible d’enregistrer l’offre flash. Réessayez.");
    redirect("/admin/parametres#offre-flash-panier");
  }
  await setAdminNotice("success", "Offre flash du panier enregistrée.");
  revalidatePath("/admin/parametres");
  redirect("/admin/parametres#offre-flash-panier");
}

export async function saveSettingsAction(formData: FormData) {
  await requireAdmin();

  const flat = String(formData.get("shipping_flat") ?? "0").replace(",", ".");
  const threshold = String(formData.get("free_shipping_threshold") ?? "0").replace(",", ".");
  const shippingRatesJson = String(formData.get("shipping_rates_json") ?? "").trim();
  const metropolitanShippingRatesJson = JSON.stringify(parseMetropolitanShipping(String(formData.get("metropolitan_shipping_rates_json") ?? "")));
  const pickupPoints = DEFAULT_PICKUP_POINTS.map((fallback, index) => {
    const name = String(formData.get(`pickup_name_${index}`) ?? fallback.name).trim();
    return {
      id: String(formData.get(`pickup_id_${index}`) ?? "").trim() || slugPart(name),
      name,
      address: String(formData.get(`pickup_address_${index}`) ?? fallback.address).trim(),
      schedule: String(formData.get(`pickup_schedule_${index}`) ?? fallback.schedule).trim(),
      note: String(formData.get(`pickup_note_${index}`) ?? fallback.note).trim(),
      active: formData.get(`pickup_active_${index}`) === "on",
    };
  }).filter((point) => point.name);
  const heroFile = formData.get("hero_image_file");
  const secondaryFile = formData.get("hero_secondary_media_file");
  let heroImageUrl = String(formData.get("hero_image_url") ?? "").trim();
  let secondaryMediaUrl = String(formData.get("hero_secondary_media_url") ?? "").trim();
  let secondaryMediaType = String(formData.get("hero_secondary_media_type") ?? "image");

  if (heroFile instanceof File && heroFile.size > 0) {
    const [optimized] = await toWebp([heroFile]);
    heroImageUrl = await uploadSiteImageToR2("home", optimized);
  }

  if (secondaryFile instanceof File && secondaryFile.size > 0) {
    if (secondaryFile.type.startsWith("video/")) {
      secondaryMediaUrl = await uploadSiteMediaToR2("home", await toWebMp4(secondaryFile));
      secondaryMediaType = "video";
    } else {
      const [optimized] = await toWebp([secondaryFile]);
      secondaryMediaUrl = await uploadSiteImageToR2("home", optimized);
      secondaryMediaType = "image";
    }
  }

  let offerImage = String(formData.get("express_offer_image") ?? "").trim();
  const offerFile = formData.get("express_offer_image_file");
  if (offerFile instanceof File && offerFile.size > 0) {
    const [optimized] = await toWebp([offerFile]);
    offerImage = await uploadSiteImageToR2("offers", optimized);
  }

  await saveSettings({
    cart_email_reminder_enabled: formData.get("cart_email_reminder_enabled") === "on",
    cart_browser_reminder_enabled: formData.get("cart_browser_reminder_enabled") === "on",
    cart_name_gift_enabled: formData.get("cart_name_gift_enabled") === "on",
    express_offer_enabled: formData.get("express_offer_enabled") === "on",
    express_offer_title: String(formData.get("express_offer_title") ?? "").trim().slice(0, 100),
    express_offer_description: String(formData.get("express_offer_description") ?? "").trim().slice(0, 300),
    express_offer_image: offerImage,
    express_offer_cta: String(formData.get("express_offer_cta") ?? "").trim().slice(0, 60),
    express_offer_href: String(formData.get("express_offer_href") ?? "").trim(),
    store_name: String(formData.get("store_name") ?? "").trim(),
    ...(formData.has("announcement_speed") && { announcement_speed: announcementSpeed(formData.get("announcement_speed")) }),
    announcement: String(formData.get("announcement") ?? "").trim(),
    homepage_mode:
      formData.get("homepage_mode") === "catalog" ? "catalog" : "single_product",
    homepage_featured_product_slug: String(
      formData.get("homepage_featured_product_slug") ?? ""
    ).trim(),
    contact_email: String(formData.get("contact_email") ?? "").trim(),
    instagram: String(formData.get("instagram") ?? "").trim(),
    shipping_flat_cents: Math.round(parseFloat(flat || "0") * 100),
    free_shipping_threshold_cents: Math.round(parseFloat(threshold || "0") * 100),
    shipping_rates_json: shippingRatesJson,
    metropolitan_shipping_rates_json: metropolitanShippingRatesJson,
    pickup_points_json: JSON.stringify(pickupPoints),
    hero_image_url: heroImageUrl,
    hero_image_alt: String(formData.get("hero_image_alt") ?? "").trim(),
    hero_link_url: String(formData.get("hero_link_url") ?? "").trim(),
    hero_secondary_media_url: secondaryMediaUrl,
    hero_secondary_media_type: secondaryMediaType === "video" ? "video" : "image",
    hero_secondary_media_alt: String(formData.get("hero_secondary_media_alt") ?? "").trim(),
    hero_secondary_link_url: String(formData.get("hero_secondary_link_url") ?? "").trim(),
  });

  revalidatePath("/", "layout");
  await setAdminNotice("success", "Réglages enregistrés.");
  redirect("/admin/parametres");
}

export async function saveCategoriesAction(formData: FormData) {
  await requireAdmin();

  const categories = DEFAULT_STORE_CATEGORIES.map((category) => ({
    value: category.value,
    label:
      String(formData.get(`label_${category.value}`) ?? category.label)
        .trim()
        .slice(0, 80) || category.label,
    active: formData.get(`active_${category.value}`) === "on",
  }));

  await saveSettings({ categories_json: JSON.stringify(categories) });
  revalidatePath("/", "layout");
  revalidatePath("/sitemap.xml");
  await setAdminNotice("success", "Catégories enregistrées.");
  redirect("/admin/categories");
}


export async function saveHomeHighlightAction(_previous: {error?:string;success?:string}, formData:FormData):Promise<{error?:string;success?:string}> {
  await requireAdmin();
  try {
    const config=parseHomeHighlight(JSON.stringify(Object.fromEntries(formData.entries())));
    config.enabled=formData.get("enabled")==="on";
    if(config.enabled&&!config.productSlug)return {error:"Choisissez le produit à mettre en avant."};
    if(config.productSlug){const product=await getProductBySlug(config.productSlug);if(!product||product.privateSale)return {error:"Ce produit ne peut pas être mis en avant."};}
    const image=formData.get("image_file"),video=formData.get("video_file");
    const files=[image,video].filter((file):file is File=>file instanceof File&&file.size>0);
    if(files.reduce((sum,file)=>sum+file.size,0)>5*1024*1024)return {error:"Les fichiers dépassent 5 Mo au total. Importez-les séparément ou utilisez une URL."};
    if(config.mediaSource==="custom") {
      for(const key of ["image","video"] as const){const raw=String(formData.get(key)||"").trim();if(raw&&!highlightMediaUrl(raw))return {error:"Utilisez une URL HTTPS ou un chemin interne pour les médias."};}
      if(image instanceof File&&image.size){if(!["image/jpeg","image/png","image/webp"].includes(image.type))return {error:"Choisissez une photo JPEG, PNG ou WebP."};const [optimized]=await toWebp([image]);config.image=await uploadSiteImageToR2("home-highlight",optimized);}
      if(video instanceof File&&video.size){if(!["video/mp4","video/webm","video/quicktime"].includes(video.type))return {error:"Choisissez une vidéo MP4, WebM ou MOV."};config.video=await uploadSiteMediaToR2("home-highlight",await toWebMp4(video));}
    }
    await saveSettings({homepage_highlight_json:JSON.stringify(config)});
    revalidatePath("/");revalidatePath("/admin/parametres");
    return {success:"Bloc « À ne pas rater » enregistré."};
  }catch{return {error:"Impossible d’enregistrer ce bloc pour le moment."};}
}
