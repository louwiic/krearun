import { monsterGiftLabel } from "@/lib/monster-gift";
import { BUSINESS, BUSINESS_ADDRESS, LEGAL_VERSION, LEGAL_SECTIONS, GUARANTEE_PARAGRAPHS, WITHDRAWAL_TEMPLATE } from "./legal";
// E-mails transactionnels via Resend, avec SMTP en solution de repli.
// Tous les envois sont non-bloquants côté appelant : une erreur d'e-mail
// ne doit jamais faire échouer un paiement ou une mise à jour de commande.
import nodemailer from "nodemailer";
import type { Order, Review } from "./types";
import { holderModelLabel, holderTotal, type HolderRequest } from "./custom-holder";
import { holderSiteUrl } from "./custom-holder-http";
import { publicColorName } from "./colors";
import { formatPrice } from "./format";
import { normalizeNewsletterUrls } from "./newsletter-urls";
import { createResendSender } from "./resend-delivery";
import { sendResendBroadcast } from "./resend-broadcast";

const sendResend = createResendSender();

const SMTP_HOST = process.env.SMTP_HOST || "mail95.lwspanel.com";
const SMTP_PORT = Number(process.env.SMTP_PORT || "465");
const SMTP_USER = process.env.SMTP_USER || "contact@krearun.re";
const FROM = process.env.EMAIL_FROM || `Krearun Studio <${SMTP_USER}>`;
const ADMIN_EMAIL =
  process.env.ADMIN_NOTIFICATION_EMAIL && process.env.ADMIN_NOTIFICATION_EMAIL !== "loicbatonnet.dev@gmail.com"
    ? process.env.ADMIN_NOTIFICATION_EMAIL
    : BUSINESS.email;

let transporter: ReturnType<typeof nodemailer.createTransport> | null = null;

function getTransporter() {
  const password = process.env.SMTP_PASSWORD;
  if (!password) return null;

  transporter ??= nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: SMTP_PORT === 465,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 20_000,
    auth: {
      user: SMTP_USER,
      pass: password,
    },
  });
  return transporter;
}

async function sendEmail(to: string, subject: string, html: string, headers?: Record<string, string>, replyTo = BUSINESS.email) {
  if (!to) return false;
  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey) {
    try {
      const result = await sendResend(resendKey, {
          from: FROM,
          to: [to],
          reply_to: replyTo,
          subject,
          html,
          ...(headers ? { headers } : {}),
      });
      if (!result.accepted) console.error("Resend : envoi refusé après traitement :", result.reason);
      return result.accepted;
    } catch (e) {
      console.error("Resend : échec de l'envoi :", e);
      return false;
    }
  }
  const smtp = getTransporter();
  if (!smtp) {
    console.error(
      "SMTP : variable SMTP_PASSWORD manquante, e-mail non envoyé.",
    );
    return false;
  }
  try {
    await smtp.sendMail({
      from: FROM,
      to,
      replyTo,
      subject,
      html,
      ...(headers ? { headers } : {}),
    });
    return true;
  } catch (e) {
    console.error("SMTP : échec de l'envoi :", e);
    return false;
  }
}

function newsletterHtml(content: string, broadcast = false) {
  const footer = `<div style="max-width:600px;margin:0 auto 24px;padding:18px 22px;background:#16130f;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:#ffffff;">
Vous recevez cet e-mail car vous êtes inscrit(e) aux nouvelles de Krearun Studio.<br/>
${broadcast ? '<a href="{{{RESEND_UNSUBSCRIBE_URL}}}" style="color:#b8f13a;font-weight:700;">Se désabonner</a><br/>' : ""}
Pour ne plus les recevoir, écrivez-nous à <a href="mailto:stdcreativ974@gmail.com" style="color:#b8f13a;font-weight:700;">stdcreativ974@gmail.com</a>.
</div>`;

  if (/<\/body>/i.test(content))
    return content.replace(/<\/body>/i, `${footer}</body>`);
  return layout(`${content}${footer}`);
}

export async function sendNewsletterBroadcast(recipients: string[], subject: string, html: string) {
  const key = process.env.RESEND_NEWSLETTER_API_KEY?.trim() || process.env.RESEND_API_KEY;
  if (!key) throw new Error("La clé API Resend pour les campagnes est manquante.");
  return sendResendBroadcast(key, { recipients, from: FROM, subject, html: newsletterHtml(normalizeNewsletterUrls(html), true) });
}

export async function sendNewsletterEmail(
  email: string,
  subject: string,
  html: string,
) {
  return sendEmail(
    email,
    subject,
    newsletterHtml(normalizeNewsletterUrls(html)),
  );
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function sendProductQuestion(to: string, productName: string, productSlug: string, name: string, email: string, message: string) {
  const url = `https://krearun.re/boutique/${encodeURIComponent(productSlug)}`;
  const html = `<p><strong>Demande d’informations sur un produit</strong></p>
<p><strong>Produit :</strong> <a href="${escapeHtml(url)}">${escapeHtml(productName)}</a><br/>
<strong>Client :</strong> ${escapeHtml(name)}<br/><strong>E-mail :</strong> ${escapeHtml(email)}</p>
<p style="white-space:pre-wrap;">${escapeHtml(message)}</p>`;
  return sendEmail(to, `Question produit : ${productName}`, html, undefined, email);
}

export async function sendNewReviewNotification(review: Review): Promise<boolean> {
  const moderationUrl = "https://krearun.re/admin/avis";
  return sendEmail(
    "stdcreativ974@gmail.com",
    `Nouvel avis client · ${review.rating}/5 — Kréarun`,
    layout(`<h1 style="font-size:22px;margin:0 0 16px;">Un nouvel avis attend votre validation</h1>
${review.productName ? `<p><strong>Produit :</strong> ${escapeHtml(review.productName)}</p>` : "<p>Avis sur la boutique</p>"}
<p><strong>Client :</strong> ${escapeHtml(review.authorName)}${review.email ? `<br/><strong>E-mail :</strong> ${escapeHtml(review.email)}` : ""}</p>
<p><strong>Note :</strong> ${review.rating}/5</p>
<blockquote style="margin:20px 0;padding:16px;border-left:3px solid #e97843;background:#faf6ef;white-space:pre-wrap;">${escapeHtml(review.message)}</blockquote>
${review.imageUrl ? "<p>Une photo accompagne cet avis. Elle est consultable dans l’administration.</p>" : ""}
<p>L’avis est enregistré et reste masqué sur le site jusqu’à votre approbation.</p>
<p style="text-align:center;margin:28px 0;"><a href="${moderationUrl}" style="display:inline-block;background:#453a2f;color:#fdfaf4;text-decoration:none;padding:14px 28px;border-radius:999px;font-weight:bold;">Consulter et modérer les avis</a></p>`),
  );
}

// ─── Gabarit commun, aux couleurs du site ───────────────────

function layout(content: string): string {
  return `<!DOCTYPE html>
<html lang="fr"><body style="margin:0;padding:0;background:#faf6ef;font-family:Georgia,'Times New Roman',serif;color:#453a2f;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#faf6ef;padding:32px 16px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fdfaf4;border-radius:24px;overflow:hidden;">
<tr><td style="padding:28px 40px;border-bottom:1px solid #e8dcc9;">
  <span style="font-size:22px;font-weight:bold;">Krearun<span style="color:#c07a50;">·</span>Studio</span>
</td></tr>
<tr><td style="padding:36px 40px;font-size:15px;line-height:1.7;">
${content}
</td></tr>
<tr><td style="padding:24px 40px;border-top:1px solid #e8dcc9;font-size:12px;color:#b3a695;">
  Krearun Studio — objets fabriqués avec amour, lentement. ✿<br/>
  Une question ? Répondez simplement à cet e-mail.
</td></tr>
</table>
</td></tr>
</table>
</body></html>`;
}

function itemsTable(order: Order): string {
  const rows = order.items
    .map((i) => {
      const customName = i.customName ? escapeHtml(i.customName) : "";
      return `<tr>
<td style="padding:10px 0;border-bottom:1px solid #f2ebde;">${i.name}${i.variantName ? ` <span style="color:#b3a695;">— ${escapeHtml(i.variantName)}</span>` : ""}${i.color ? ` <span style="color:#b3a695;">— ${publicColorName(i.color)}</span>` : ""}${customName ? `<br/><span style="color:#a4623c;font-size:12px;">Personnalisation : ${customName}</span>` : ""}${i.keychainChoice ? `<br/><span style="color:#a4623c;font-size:12px;">Porte-clés offert : ${escapeHtml(monsterGiftLabel(i.keychainChoice, publicColorName(i.color || "")))}</span>` : ""}</td>
<td style="padding:10px 0;border-bottom:1px solid #f2ebde;text-align:center;color:#877867;">× ${i.quantity}</td>
<td style="padding:10px 0;border-bottom:1px solid #f2ebde;text-align:right;">${formatPrice(i.priceCents * i.quantity)}</td>
</tr>`;
    })
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;margin:20px 0;">
${rows}
<tr><td colspan="2" style="padding:10px 0;color:#877867;">Récupération</td>
<td style="text-align:right;padding:10px 0;">${order.shippingCents === 0 ? "Offerte ✿" : formatPrice(order.shippingCents)}</td></tr>
<tr><td colspan="2" style="padding:10px 0;font-weight:bold;font-size:16px;">Total</td>
<td style="text-align:right;padding:10px 0;font-weight:bold;font-size:16px;">${formatPrice(order.totalCents)}</td></tr>
</table>`;
}

function suiviButton(order: Order): string {
  const url = `${process.env.NEXT_PUBLIC_SITE_URL || ""}/suivi?commande=${order.number}&email=${encodeURIComponent(order.email)}`;
  return `<p style="text-align:center;margin:28px 0;">
<a href="${url}" style="background:#c07a50;color:#fdfaf4;text-decoration:none;padding:14px 32px;border-radius:999px;font-size:14px;font-weight:bold;">Suivre ma commande</a>
</p>`;
}

function orderNoteBlock(order: Order): string {
  if (!order.note) return "";
  return `<div style="background:#f2ebde;border-radius:16px;padding:14px 18px;margin:18px 0;font-size:13px;">
<strong>Note de commande</strong><br/>${escapeHtml(order.note).replace(/\n/g, "<br/>")}
</div>`;
}

// ─── E-mails clients ────────────────────────────────────────

export async function sendPromotionCodeEmail(
  email: string,
  code: string,
  details: { discount: string; conditions: string[] },
  message: string,
) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://krearun.re";
  return sendEmail(
    email,
    `Votre code promo ${code} — Krearun Studio`,
    layout(`
<h1 style="font-size:24px;margin:0 0 16px;">Une attention pour vous ✿</h1>
<p>Bonjour,</p>
${message ? `<div style="white-space:pre-wrap;">${escapeHtml(message)}</div>` : "<p>Profitez de cette réduction pour vous faire plaisir dans notre boutique.</p>"}
<div style="background:#f2ebde;border-radius:16px;padding:20px;text-align:center;margin:24px 0;">
<strong style="font-size:28px;letter-spacing:2px;">${escapeHtml(code)}</strong><br/>
<span style="font-size:20px;color:#c07a50;">${escapeHtml(details.discount)} de réduction</span>
</div>
<p><strong>Conditions de votre code :</strong></p>
<ul>${details.conditions.map((condition) => `<li>${escapeHtml(condition)}</li>`).join("")}</ul>
<p style="text-align:center;margin:28px 0;"><a href="${escapeHtml(`${siteUrl.replace(/\/$/, "")}/boutique`)}" style="background:#c07a50;color:#fdfaf4;text-decoration:none;padding:14px 32px;border-radius:999px;font-size:14px;font-weight:bold;">Découvrir la boutique</a></p>
<p>À bientôt au studio ✿</p>`),
  );
}

export async function sendOrderConfirmation(order: Order) {
  const prenom = order.name.split(" ")[0] || "vous";
  await sendEmail(
    order.email,
    `✿ Commande #${order.number} bien reçue — merci !`,
    layout(`
<h1 style="font-size:24px;margin:0 0 16px;">Merci ${prenom}, du fond du cœur.</h1>
<p>Votre commande <strong>#${order.number}</strong> est arrivée dans notre atelier.
Chaque pièce est préparée rien que pour vous avec soin (comptez 2 à 4 jours),
puis envoyée ou mise à disposition selon votre choix.</p>
${itemsTable(order)}
${orderNoteBlock(order)}
<p style="color:#877867;font-size:13px;">Récupération : ${order.addressLine1}${order.addressLine2 ? ", " + order.addressLine2 : ""}, ${order.postalCode} ${order.city}</p>
${suiviButton(order)}
${legalEmailHtml()}
<p>On vous écrit dès que votre colis prend la route. D'ici là, prenez soin de vous ✿</p>`),
  );
}

export async function sendCustomerActivation(
  email: string,
  name: string,
  token: string,
) {
  const prenom = escapeHtml(name.split(" ")[0] || "vous");
  const url = `${holderSiteUrl()}/compte/activer?token=${encodeURIComponent(token)}`;
  return sendEmail(
    email,
    "Activez votre espace client Krearun Studio",
    layout(`
<h1 style="font-size:24px;margin:0 0 16px;">Votre espace client est prêt, ${prenom}.</h1>
<p>Votre compte client vous permet de retrouver vos commandes, vos demandes de personnalisation et leur suivi.</p>
<p>Il ne reste qu'à définir votre mot de passe. Ce lien est valable 7 jours.</p>
<p style="text-align:center;margin:28px 0;">
<a href="${url}" style="background:#c07a50;color:#fdfaf4;text-decoration:none;padding:14px 32px;border-radius:999px;font-size:14px;font-weight:bold;">Définir mon mot de passe</a>
</p>
<p style="color:#877867;font-size:13px;">Si vous n'êtes pas à l'origine de cette demande, ignorez simplement ce message.</p>`),
  );
}

export async function sendHolderRequestNotification(request: HolderRequest) {
  const site=holderSiteUrl();
  return sendEmail(ADMIN_EMAIL,"Nouvelle demande de porte-boisson personnalisé",layout(`
    <h1>Un logo à vérifier</h1><p>${escapeHtml(request.customerName)} demande ${request.quantity} porte-boisson(s) 500 ml.</p>
    <p>Modèle : ${escapeHtml(holderModelLabel(request.configuration))} · Couleur : ${escapeHtml(request.configuration.bodyColorName)} · ${request.palette.length} couleur(s) dans le logo.</p>
    <p><a href="${site}/admin/personnalisations#${request.id}">Examiner la demande dans l’administration</a></p>`));
}
export async function sendHolderDecisionNotification(request: HolderRequest) {
  const site=holderSiteUrl();
  const approved=request.decision?.status==='approved';
  return sendEmail(request.customerEmail,approved?"Votre porte-boisson personnalisé est validé":"Votre demande de personnalisation a été examinée",layout(`
    <h1>${approved?"Votre logo est réalisable !":"Votre demande a été examinée"}</h1>
    ${approved?`<p>Votre demande a été validée. Montant total : <strong>${formatPrice(holderTotal(request))}</strong>, livraison comprise.</p><p>Vous pouvez maintenant payer depuis votre espace client.</p>`:'<p>Nous ne pouvons pas réaliser cette personnalisation dans sa forme actuelle. Aucun paiement ne vous est demandé.</p>'}
    ${request.decision?.message?`<p>${escapeHtml(request.decision.message)}</p>`:''}
    <p><a href="${site}/compte#personnalisations">Ouvrir mon espace client</a></p>`));
}

export async function sendOrderShipped(order: Order) {
  const prenom = order.name.split(" ")[0] || "vous";
  const tracking = order.trackingNumber
    ? `<p style="background:#f2ebde;border-radius:16px;padding:16px 20px;text-align:center;">
Numéro de suivi : <strong style="font-size:16px;">${order.trackingNumber}</strong><br/>
<a href="https://www.laposte.fr/outils/suivre-vos-envois?code=${encodeURIComponent(order.trackingNumber)}" style="color:#c07a50;font-size:13px;">Suivre le colis sur laposte.fr →</a>
</p>`
    : "";
  return sendEmail(
    order.email,
    `📦 Votre commande #${order.number} est en route !`,
    layout(`
<h1 style="font-size:24px;margin:0 0 16px;">Ça y est ${prenom}, votre colis voyage vers vous.</h1>
<p>Votre commande <strong>#${order.number}</strong> a été emballée avec soin
(papier de soie et petit mot doux inclus) et vient d'être confiée au transporteur.</p>
${tracking}
${suiviButton(order)}
<p>Merci encore de soutenir notre petit atelier ✿</p>`),
  );
}

export async function sendOrderDelivered(order: Order) {
  const prenom = order.name.split(" ")[0] || "vous";
  return sendEmail(
    order.email,
    `✿ Votre commande #${order.number} est arrivée — on espère qu'elle vous plaît`,
    layout(`
<h1 style="font-size:24px;margin:0 0 16px;">Bienvenue à la maison !</h1>
<p>Votre commande <strong>#${order.number}</strong> est arrivée à bon port.
On espère que vos nouveaux compagnons trouvent déjà leur place.</p>
<p>Un petit mot, une photo de l'objet installé chez ${prenom === "vous" ? "vous" : prenom},
ou quelque chose qui n'allait pas ? Répondez à cet e-mail, on lit tout,
et on répond toujours.</p>
<p>À bientôt au studio ✿</p>`),
  );
}

export async function sendCustomOrderEmail(
  order: Order,
  subject: string,
  message: string,
) {
  return sendEmail(
    order.email,
    subject,
    layout(`
<div style="white-space:pre-wrap;">${escapeHtml(message)}</div>
<p style="margin-top:28px;color:#877867;font-size:13px;">Ce message concerne votre commande <strong>#${order.number}</strong>.</p>`),
  );
}

// ─── Notification admin ─────────────────────────────────────

export async function sendAdminNewOrder(order: Order) {
  await sendEmail(
    ADMIN_EMAIL,
    `🛎 Nouvelle commande #${order.number} — ${formatPrice(order.totalCents)}`,
    layout(`
<h1 style="font-size:22px;margin:0 0 16px;">Nouvelle commande !</h1>
<p><strong>${order.name}</strong> (${order.email}${order.phone ? ", " + order.phone : ""})<br/>
${order.addressLine1}${order.addressLine2 ? ", " + order.addressLine2 : ""}, ${order.postalCode} ${order.city}, ${order.country}</p>
${itemsTable(order)}
${orderNoteBlock(order)}
<p style="text-align:center;margin:28px 0;">
<a href="${process.env.NEXT_PUBLIC_SITE_URL || ""}/admin/commandes" style="background:#453a2f;color:#fdfaf4;text-decoration:none;padding:14px 32px;border-radius:999px;font-size:14px;font-weight:bold;">Ouvrir dans l'admin</a>
</p>`),
  );
}

export async function sendAdminOrderStatus(
  order: Order,
  previousStatus: Order["status"],
) {
  const labels: Record<Order["status"], string> = {
    review: "À vérifier",
    pending: "En attente",
    on_hold: "En attente",
    paid: "Payée",
    preparing: "En préparation",
    ready: "Prêt",
    shipped: "Expédiée",
    delivered: "Livrée",
    cancelled: "Annulée",
  };
  await sendEmail(
    ADMIN_EMAIL,
    `Commande #${order.number} — ${labels[order.status]}`,
    layout(`
<h1 style="font-size:22px;margin:0 0 16px;">Statut de commande modifié</h1>
<p>La commande <strong>#${order.number}</strong> de <strong>${order.name}</strong>
est passée de « ${labels[previousStatus]} » à <strong>« ${labels[order.status]} »</strong>.</p>
<p>Client : ${order.email}${order.phone ? ` — ${order.phone}` : ""}</p>
${order.trackingNumber ? `<p>Numéro de suivi : <strong>${order.trackingNumber}</strong></p>` : ""}
<p style="text-align:center;margin:28px 0;">
<a href="${process.env.NEXT_PUBLIC_SITE_URL || ""}/admin/commandes/${order.id}" style="background:#453a2f;color:#fdfaf4;text-decoration:none;padding:14px 32px;border-radius:999px;font-size:14px;font-weight:bold;">Voir la commande</a>
</p>`),
  );
}

export async function sendWithdrawalMail(record: import("./withdrawal").WithdrawalRecord, receipt: string, recipient: "customer" | "admin") {
  const to = recipient === "customer" ? record.email : ADMIN_EMAIL;
  return sendEmail(to, `${recipient === "customer" ? "Accusé de réception" : "Nouvelle déclaration"} de rétractation — Kréarun — ${record.id}`,
    layout(`<h1 style="font-size:22px">Déclaration de rétractation</h1><div style="white-space:pre-wrap;font-size:14px">${escapeHtml(receipt)}</div>`));
}

function legalEmailHtml() {
  const p = (text: string) => `<p style="white-space:pre-line;line-height:1.6">${escapeHtml(text)}</p>`;
  return `<section style="margin-top:32px;border-top:2px solid #171717;padding-top:20px;font-size:12px"><h2>Vos conditions générales de vente — version ${LEGAL_VERSION}</h2><p>${escapeHtml(BUSINESS.name)} — ${escapeHtml(BUSINESS_ADDRESS)} — ${escapeHtml(BUSINESS.email)}</p>${LEGAL_SECTIONS.map(s=>`<h3>${escapeHtml(s.title)}</h3>${s.paragraphs.map(p).join("")}`).join("")}<div style="border:2px solid #171717;padding:12px"><h3>Garanties légales — annexe à l’article D. 211-2 du Code de la consommation</h3>${GUARANTEE_PARAGRAPHS.map(p).join("")}</div><h3>Formulaire type de rétractation</h3>${p(WITHDRAWAL_TEMPLATE)}<p>Déclaration en ligne : <a href="https://krearun.re/retractation">https://krearun.re/retractation</a></p></section>`;
}


export async function sendCartReminderEmail(email: string, mode: "confirm" | "remind", urls: { confirm: string; resume: string; unsubscribe: string; oneClick: string }) {
  const confirm = mode === "confirm";
  const subject = confirm ? "Confirmez votre demande de rappel panier — Kréarun" : "Votre panier Kréarun vous attend";
  const content = confirm
    ? `<h1>Confirmez votre demande</h1><p>Une demande de rappel pour un panier Kréarun a été faite avec cette adresse.</p><p><a href="${escapeHtml(urls.confirm)}">Confirmer mon rappel panier</a></p><p>Après confirmation, vous recevrez un seul rappel environ une heure plus tard si votre achat n’est pas confirmé. Ce lien de confirmation expire dans 24 heures. Cette demande ne vous inscrit pas à la newsletter.</p><p>Si vous n’avez rien demandé, ignorez cet email ou annulez avec le lien ci-dessous.</p>`
    : `<h1>Votre panier vous attend</h1><p>Vous avez demandé un rappel pour reprendre votre panier Kréarun.</p><p><a href="${escapeHtml(urls.resume)}">Reprendre mon panier</a></p><p>Les prix et disponibilités seront vérifiés à votre retour. Aucun autre rappel ne sera envoyé pour cette demande.</p>`;
  return sendEmail(email, subject, layout(`${content}<p><a href="${escapeHtml(urls.unsubscribe)}">Annuler le rappel / se désabonner</a></p><p>${escapeHtml(BUSINESS.tradeName)} · ${escapeHtml(BUSINESS_ADDRESS)}</p>`), {
    "List-Unsubscribe": `<${urls.oneClick}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  });
}

export async function sendDogFrameQuote(to: string, replyTo: string, details: string, photos: Buffer[]) {
  const subject = "Demande de devis · Cadre portrait pour chien";
  const attachments = photos.map((content, index) => ({ filename: `chien-${index + 1}.jpg`, content }));
  if (process.env.RESEND_API_KEY) {
    const result = await sendResend(process.env.RESEND_API_KEY, {
      from: FROM, to: [to], reply_to: replyTo, subject, html: `<pre>${escapeHtml(details)}</pre>`,
      attachments: attachments.map(file => ({ filename: file.filename, content: file.content.toString("base64") })),
    });
    return result.accepted;
  }
  const smtp = getTransporter();
  if (!smtp) return false;
  await smtp.sendMail({ from: FROM, to, replyTo, subject, text: details, attachments });
  return true;
}
