import Link from "next/link";
import { notFound } from "next/navigation";
import { noticeTarget } from "@/lib/notice-target";
import { getNoticeRows } from "@/lib/store";
import { newDraft, packSlug } from "@/lib/product-notices";
import { NoticeEditor } from "@/components/notices/NoticeEditor";
import { updateNotice } from "./actions";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ variante?: string }>;
}) {
  const { id } = await params;
  const product = await noticeTarget(id);
  if (!product) notFound();
  const variant = (await searchParams).variante || "base";
  if (variant !== "base" && !product.variants.some((v) => v.id === variant))
    notFound();
  const rows = await getNoticeRows(id);
  const row = rows.find((r) => r.variantKey === variant);
  const base = rows.find((r) => r.variantKey === "base");
  const suggestion = newDraft(product.slug, product.category, variant);
  const initial = row?.draft ?? suggestion;
  // Imported, untouched variants may start from the common model information.
  // Never overwrite a variant that the editor has already saved.
  const pristine = !row?.draft.edited;
  if (pristine && base && variant !== "base") {
    initial.values = { ...base.draft.values, ...initial.values };
    const source = newDraft(product.slug, product.category, "base");
    const additions = Object.entries(suggestion.blocks).filter(
      ([key]) => !(key in source.blocks),
    );
    initial.blocks = { ...base.draft.blocks, ...Object.fromEntries(additions) };
    for (const key of Object.keys(
      source.blocks,
    ) as (keyof typeof source.blocks)[]) {
      if (!(key in suggestion.blocks)) delete initial.blocks[key];
    }
  }
  return (
    <main className="mx-auto max-w-3xl">
      <Link href="/admin/produits/notices" className="underline">
        Toutes les notices
      </Link>
      <h1 className="my-4 font-display text-3xl">{product.name}</h1>
      <nav
        aria-label="Notice à modifier"
        className="flex flex-wrap gap-3 text-sm"
      >
        {[{ id: "base", name: "Commune au modèle" }, ...product.variants].map(
          (v) => (
            <Link
              className={variant === v.id ? "font-bold underline" : "underline"}
              key={v.id}
              href={`?variante=${encodeURIComponent(v.id)}`}
            >
              {v.name}
            </Link>
          ),
        )}
      </nav>
      <p className="my-3">
        {row?.status ?? "Brouillon"}
        {row?.reviewedAt &&
          " · " + new Date(row.reviewedAt).toLocaleDateString("fr-FR")}
      </p>
      {product.slug === packSlug && (
        <p className="my-3 rounded-xl bg-cream p-3">
          Le pack affiche les précautions réunies une fois sa notice et celles
          de ses cinq composants validées.
        </p>
      )}
      <NoticeEditor
        key={variant}
        initial={initial}
        status={row?.status ?? "Brouillon"}
        action={updateNotice.bind(null, id, variant)}
      />
    </main>
  );
}
