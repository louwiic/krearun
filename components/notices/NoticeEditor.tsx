"use client";
import { useActionState, useState } from "react";
import {
  fieldLabels,
  projectNotice,
  templates,
  type Field,
  type NoticeDraft,
} from "@/lib/product-notices";
import { NoticeDetails, NoticeWarning } from "./Notice";
const technical: Field[] = [
  "power",
  "input",
  "adapter",
  "supplied",
  "light",
  "socket",
  "watts",
  "replacement",
  "conditions",
];
const optical: Field[] = [
  "filter",
  "uv",
  "polarized",
  "driving",
  "declaration",
];
export function NoticeEditor({
  initial,
  status,
  action,
}: {
  initial: NoticeDraft;
  status: string;
  action: (prev: string, form: FormData) => Promise<string>;
}) {
  const [message, save, pending] = useActionState(action, "");
  const [draft, set] = useState(initial);
  const control =
    "block w-full rounded-lg border border-sand bg-white p-2 text-sm";
  const values = (keys: Field[]) =>
    keys.map((k) => (
      <label key={k} className="block text-sm">
        {fieldLabels[k]}
        <input
          className={control}
          name={k}
          value={draft.values[k] ?? ""}
          type={
            k === "email" || k === "euEmail"
              ? "email"
              : k === "minAge" || k === "filter"
                ? "number"
                : "text"
          }
          min="0"
          max={k === "filter" ? 4 : undefined}
          onChange={(e) =>
            set({ ...draft, values: { ...draft.values, [k]: e.target.value } })
          }
        />
      </label>
    ));
  const preview = projectNotice(draft);
  for (const k of ["url", "tutorial", "declaration"] as const)
    if (!/^(https:\/\/|\/(?!\/))/.test(preview.values[k] ?? ""))
      delete preview.values[k];
  return (
    <form action={save} className="my-6 space-y-6">
      {initial.checks && (
        <p className="whitespace-pre-line rounded-xl bg-cream p-4 text-sm">
          {initial.checks}
        </p>
      )}
      <fieldset>
        <legend className="font-bold">Blocs de la notice</legend>
        {Object.entries(templates).map(([id, item]) => {
          const k = id as keyof typeof templates;
          return (
            <div key={k} className="my-2">
              <label>
                <input
                  name={"use" + k}
                  type="checkbox"
                  checked={k in draft.blocks}
                  onChange={(e) => {
                    const blocks = { ...draft.blocks };
                    if (e.target.checked) blocks[k] = item.text;
                    else delete blocks[k];
                    set({ ...draft, blocks });
                  }}
                />{" "}
                {k} · {item.label}
              </label>
              {k in draft.blocks && (
                <textarea
                  aria-label={item.label}
                  className={control}
                  rows={3}
                  name={k}
                  value={draft.blocks[k]}
                  onChange={(e) =>
                    set({
                      ...draft,
                      blocks: { ...draft.blocks, [k]: e.target.value },
                    })
                  }
                />
              )}
            </div>
          );
        })}
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        {values(
          (Object.keys(fieldLabels) as Field[]).filter(
            (k) => !technical.includes(k) && !optical.includes(k),
          ),
        )}
      </div>
      <details open={!!draft.blocks.L1}>
        <summary>Alimentation et utilisation</summary>
        {values(technical)}
      </details>
      <details open={!!draft.blocks.V1}>
        <summary>Lunettes et documents fournisseur</summary>
        {values(optical)}
      </details>
      <fieldset className="space-y-2">
        <legend className="font-bold">Validation interne</legend>
        <label>
          Classification
          <select
            name="classification"
            className={control}
            defaultValue={initial.classification}
          >
            {["À examiner", "Jouet", "Hors jouet validé"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        {(
          [
            ["justification", "Justification de l’âge et de la classification"],
            ["evidence", "Justificatifs privés et points à vérifier"],
            ["reviewer", "Nom de la personne qui valide"],
          ] as const
        ).map(([k, label]) => (
          <label key={k} className="block">
            {label}
            <textarea className={control} name={k} defaultValue={initial[k]} />
          </label>
        ))}
      </fieldset>
      <section>
        <h2 className="font-bold">Aperçu de la sélection</h2>
        <NoticeWarning notice={preview} />
        <NoticeDetails notice={preview} />
      </section>
      <label>
        Statut de publication
        <select className={control} name="status" defaultValue={status}>
          {["Brouillon", "À compléter", "Validé"].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <p className="text-sm">
        « Validé » publie cette sélection. Repasser en brouillon retire sa
        publication.
      </p>
      <button
        disabled={pending}
        className="rounded-full bg-ink px-5 py-3 text-white"
      >
        Enregistrer la notice
      </button>
      <p role="status">{message}</p>
    </form>
  );
}
