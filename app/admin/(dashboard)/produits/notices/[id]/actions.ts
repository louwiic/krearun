"use server";
import { isAdmin } from "@/lib/auth";
import { getNoticeRows, saveNoticeRow } from "@/lib/store";
import { noticeTarget } from "@/lib/notice-target";
import {
  fieldLabels,
  templates,
  projectNotice,
  newDraft,
  type Field,
  type NoticeDraft,
} from "@/lib/product-notices";
import { revalidatePath } from "next/cache";

export async function updateNotice(
  id: string,
  variant: string,
  _previous: string,
  form: FormData,
) {
  if (!(await isAdmin())) throw Error("Session administrateur requise.");
  const product = await noticeTarget(id);
  if (
    !product ||
    (variant !== "base" && !product.variants.some((v) => v.id === variant))
  )
    return "Référence introuvable.";
  const read = (key: string) => String(form.get(key) ?? "").trim();
  const draft: NoticeDraft = {
    values: {},
    blocks: {},
    reviewer: read("reviewer"),
    classification: read("classification"),
    justification: read("justification"),
    evidence: read("evidence"),
  };
  for (const key of Object.keys(fieldLabels) as Field[])
    if (read(key)) draft.values[key] = read(key);
  for (const key of Object.keys(templates) as (keyof typeof templates)[])
    if (form.has("use" + key) && read(key)) draft.blocks[key] = read(key);
  const status = read("status");
  if (!["Brouillon", "À compléter", "Validé"].includes(status))
    return "Statut inconnu.";
  const v = draft.values;
  for (const url of [v.url, v.declaration, v.tutorial])
    if (url && !/^(?:https:\/\/[^\s\\]+|\/(?!\/)[^\s\\]*)$/.test(url))
      return "Utilisez une adresse HTTPS ou un chemin interne pour les liens.";
  if (status === "Validé") {
    if (
      !v.reference ||
      !v.maker ||
      !v.address ||
      !v.email ||
      !v.warning ||
      !v.version ||
      !draft.reviewer ||
      !Object.keys(draft.blocks).length
    )
      return "Pour publier, renseignez le fabricant et ses coordonnées, la référence, les précautions, la version, un bloc de notice et votre nom.";
    if (v.minAge && !/^\d{1,2}$/.test(v.minAge))
      return "Indiquez un âge entier en années.";
    if (v.filter && !/^[0-4]$/.test(v.filter))
      return "Indiquez une catégorie de filtre comprise entre 0 et 4.";
    if (
      draft.blocks.D4 &&
      product.slug.startsWith("noel-thermoforme-") &&
      !variant.includes("-kit")
    )
      return "Les consignes de mise en forme sont réservées à la variante kit.";
    if ((draft.blocks.L1 || draft.blocks.V1) && draft.blocks.B0)
      return "Choisissez l’entretien adapté à la lampe ou aux verres.";
    if (
      (v.minAge || draft.classification !== "À examiner") &&
      !draft.justification
    )
      return "Justifiez la classification ou l’âge dans le champ interne.";
    if (
      [v.euName, v.euAddress, v.euEmail].some(Boolean) &&
      ![v.euName, v.euAddress, v.euEmail].every(Boolean)
    )
      return "Complétez les trois coordonnées du responsable UE.";
    if (draft.blocks.D4 && (!v.kit || !v.tutorial))
      return "Le kit nécessite son contenu et son tutoriel.";
    if (draft.blocks.A1 && !v.compatibility)
      return "Précisez le contenant compatible.";
    if (
      draft.blocks.L1 &&
      (!v.power ||
        !v.input ||
        !v.supplied ||
        !v.light ||
        !v.conditions ||
        !draft.evidence)
    )
      return "Complétez les données électriques et les références justificatives.";
    if ((v.socket || draft.blocks.L2) && (!v.watts || !v.socket))
      return "Indiquez le culot, le type d’ampoule et la puissance maximale.";
    if (v.filter === "4")
      v.driving =
        "Non adapté pour la conduite automobile et les usagers de la route.";
    if (
      draft.blocks.V1 &&
      (!v.filter || !v.url || !v.declaration || !draft.evidence || !v.driving)
    )
      return "Complétez catégorie du filtre, conduite, notice, déclaration et source fournisseur.";
  }
  const row = (await getNoticeRows(id)).find((r) => r.variantKey === variant);
  draft.edited = true;
  draft.checks =
    row?.draft.checks ??
    newDraft(product.slug, product.category, variant).checks;
  await saveNoticeRow(
    {
      productKey: id,
      variantKey: variant,
      draft,
      status,
      published: status === "Validé" ? projectNotice(draft) : null,
      reviewedAt: status === "Validé" ? new Date().toISOString() : "",
    },
    row?.id,
  );
  revalidatePath("/admin/produits/notices/" + id);
  return status === "Validé"
    ? "Notice validée et publiée."
    : "Brouillon enregistré. Cette notice reste privée.";
}
