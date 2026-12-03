import { coffretDetails } from "./coffrets";
import { monsterGiftLabel } from "./monster-gift";
import { CLICKER_MODELS } from "./clicker";
import type { Order, OrderItem } from "./types";

export function orderItemDetails(item: OrderItem) {
  return [
    ...(item.coffretConfiguration ? coffretDetails(item.coffretConfiguration) : []),
    { label: "Modèle", value: item.variantName },
    { label: "Coloris", value: item.color },
    { label: "Prénom / personnalisation", value: item.customName },
    { label: "Porte-clés offert", value: monsterGiftLabel(item.keychainChoice, item.color) },
    ...(item.keychainConfiguration ? [{ label: "Police du porte-clés", value: item.keychainConfiguration.font }, { label: "Fond du porte-clés", value: item.keychainConfiguration.baseColorName }, { label: "Lettres du porte-clés", value: item.keychainConfiguration.textColorName }] : []),
    ...(item.clickerConfiguration ? [
      { label: "Modèle du clicker", value: item.clickerConfiguration.model ? CLICKER_MODELS[item.clickerConfiguration.model]?.label : undefined },
      { label: "Texte du clicker", value: item.clickerConfiguration.text },
      { label: "Symbole", value: item.clickerConfiguration.symbol || "Aucun" },
      { label: "Placement du symbole", value: item.clickerConfiguration.symbolNote },
      { label: "Base", value: item.clickerConfiguration.baseColor },
      { label: "Caps", value: item.clickerConfiguration.capColor },
      { label: "Côté gauche", value: item.clickerConfiguration.leftColor },
      { label: "Côté droit", value: item.clickerConfiguration.rightColor },
      { label: "Lettres et symbole", value: item.clickerConfiguration.letterColor },
    ] : []),
    ...(item.letterConfiguration ? [
      { label: "Initiale", value: item.letterConfiguration.initial },
      { label: "Couleur de la lettre", value: item.letterConfiguration.baseColor },
      { label: "Couleur du prénom", value: item.letterConfiguration.nameColor },
      { label: "Hauteur", value: `${item.letterConfiguration.height} mm` },
      { label: "Largeur du prénom", value: `${item.letterConfiguration.nameWidth} %` },
      { label: "Position verticale", value: `${item.letterConfiguration.position} %` },
    ] : []),
  ].filter((entry): entry is { label: string; value: string } =>
    Boolean(entry.value),
  );
}

export function orderDescriptionText(
  order: Pick<Order, "description" | "items">,
): string {
  return [
    order.description,
    ...order.items.map((item) =>
      [
        `${item.quantity} × ${item.name}`,
        ...orderItemDetails(item).map(
          (detail) => `${detail.label} : ${detail.value}`,
        ),
      ].join(" · "),
    ),
  ]
    .filter(Boolean)
    .join("\n");
}

export function orderSearchText(order: Order): string {
  return [
    order.number,
    order.name,
    order.email,
    order.phone,
    order.city,
    order.addressLine1,
    order.addressLine2,
    order.postalCode,
    order.country,
    orderDescriptionText(order),
    order.quantityText,
    order.note,
    order.internalNote,
    order.trackingNumber,
    order.sourceId,
    ...order.tags,
  ].join(" ");
}

const dateFormatter = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Indian/Reunion",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const dateTimeFormatter = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Indian/Reunion",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
export function formatOrderDate(value: string, withTime = false): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? (withTime ? dateTimeFormatter : dateFormatter).format(date)
    : "—";
}
