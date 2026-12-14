import {
  fieldLabels,
  type Field,
  type PublishedNotice,
} from "@/lib/product-notices";

export function NoticeWarning({ notice }: { notice?: PublishedNotice }) {
  if (!notice) return null;
  return (
    <aside
      className="my-4 space-y-1 rounded-xl border border-sand bg-cream p-4 text-sm"
      aria-label="Précautions avant achat"
    >
      <strong>Précautions avant achat</strong>
      <p className="whitespace-pre-line">{notice.values.warning}</p>
      {notice.values.minAge && (
        <p>
          Âge minimum indiqué par le fabricant : {notice.values.minAge} ans.
        </p>
      )}
    </aside>
  );
}
export function NoticeDetails({ notice }: { notice?: PublishedNotice }) {
  if (!notice) return null;
  const { values, paragraphs } = notice;
  const group = (title: string, keys: Field[]) => {
    const present = keys.filter((k) => values[k]);
    if (!present.length) return null;
    return (
      <section>
        <h3 className="font-bold">{title}</h3>
        <dl>
          {present.map((k) => (
            <div key={k} className="mt-1">
              <dt className="inline">{fieldLabels[k]} · </dt>
              <dd className="inline whitespace-pre-line">{values[k]}</dd>
            </div>
          ))}
        </dl>
      </section>
    );
  };
  return (
    <details className="my-5 rounded-xl border border-sand bg-white p-4 text-sm leading-relaxed">
      <summary className="cursor-pointer font-bold">
        Utilisation et entretien
      </summary>
      <div className="mt-3 space-y-4">
        {paragraphs.map((p) => (
          <p key={p} className="whitespace-pre-line">
            {p}
          </p>
        ))}
        {group("Caractéristiques", [
          "reference",
          "material",
          "dimensions",
          "compatibility",
          "kit",
          "filter",
          "uv",
          "polarized",
          "driving",
        ])}
        {group("Alimentation et utilisation", [
          "power",
          "input",
          "adapter",
          "supplied",
          "light",
          "socket",
          "watts",
          "replacement",
          "conditions",
        ])}
        {group("Fabricant et sécurité", [
          "maker",
          "address",
          "email",
          "euName",
          "euAddress",
          "euEmail",
        ])}
        {(["tutorial", "url", "declaration"] as const).map(
          (k) =>
            values[k] && (
              <a
                key={k}
                className="block font-semibold underline"
                href={values[k]}
              >
                {fieldLabels[k]}
              </a>
            ),
        )}
      </div>
    </details>
  );
}
