import env from "@next/env";
import { client } from "./crm-pocketbase.mjs";
env.loadEnvConfig(process.cwd());
const { request } = await client();
const path = "/collections";
const name = "product_notices";
const list = await request(
  path + "?filter=" + encodeURIComponent("name='" + name + "'"),
);
const schema =
  list.items[0] ??
  (await request(path, "POST", {
    name,
    type: "base",
    listRule: null,
    viewRule: null,
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      ...["productKey", "variantKey", "status", "reviewedAt"].map((name) => ({
        name,
        type: "text",
        max: 180,
      })),
      ...["draft", "published"].map((name) => ({
        name,
        type: "json",
        maxSize: 160000,
      })),
    ],
    indexes: [
      "CREATE UNIQUE INDEX idx_product_notice_scope ON product_notices (productKey,variantKey)",
    ],
  }));
if (
  ["listRule", "viewRule", "createRule", "updateRule", "deleteRule"].some(
    (key) => schema[key] !== null,
  )
)
  throw Error("La collection doit être privée.");
console.log("Collection privée prête.");

// Resolve the current catalogue to stable IDs before importing any draft.
const { newDraft } = await import("../lib/product-notices.ts");
const records = "/collections/product_notices/records";
async function pages(route) {
  const rows = [];
  for (let page = 1; ; page++) {
    const batch = await request(
      route + (route.includes("?") ? "&" : "?") + "perPage=500&page=" + page,
    );
    rows.push(...batch.items);
    if (page >= batch.totalPages) return rows;
  }
}
const existing = new Map(
  (await pages(records)).map((row) => [
    row.productKey + "/" + row.variantKey,
    row,
  ]),
);
const products = await pages(
  "/collections/products/records?fields=id,slug,category,variants,description",
);
products.push(
  { id: "lettre-personnalisee", slug: "lettre-personnalisee" },
  { id: "clicker-studio", slug: "clicker-studio" },
  { id: "coffrets-bijoux", slug: "coffrets-bijoux" },
  { id: "name-keychain", slug: "porte-cles-prenom" },
);
let created = 0,
  held = 0;
for (const p of products) {
  const disputed = /^\s*•\s*Branchement sur secteur 220 V[ \t]*\r?$/m;
  const hold = p.slug.startsWith("lampe-") && disputed.test(p.description);
  for (const scope of ["base", ...(p.variants ?? []).map((v) => v.id)]) {
    const draft = newDraft(p.slug, p.category ?? "", scope);
    if (!Object.keys(draft.blocks).length && !draft.checks) continue;
    const k = p.id + "/" + scope;
    if (!existing.has(k)) {
      if (hold)
        draft.checks +=
          "\nAncienne mention de la fiche : « Branchement sur secteur 220 V ». Vérifier le branchement réel avant publication.";
      const row = await request(records, "POST", {
        productKey: p.id,
        variantKey: scope,
        status: "À compléter",
        draft,
      });
      existing.set(k, row);
      created++;
    }
  }
  if (hold && existing.get(p.id + "/base")?.draft.checks?.includes("220 V")) {
    await request("/collections/products/records/" + p.id, "PATCH", {
      description: p.description
        .replace(disputed, "")
        .replace(/\r?\n\s*\r?\n(?=•)/g, "\n"),
    });
    held++;
  }
}
for (const s of await pages(
  "/collections/settings/records?fields=id,categories_json",
)) {
  if (!s.categories_json) continue;
  const cats = JSON.parse(s.categories_json);
  const old = cats.find(
    (c) => c.value === "mignonerie" && c.label === "Fidget & jouet",
  );
  if (old) {
    old.label = "Fidgets & objets sensoriels";
    await request("/collections/settings/records/" + s.id, "PATCH", {
      categories_json: JSON.stringify(cats),
    });
  }
}
console.log(
  created +
    " brouillons créés, " +
    held +
    " mentions électriques mises en attente.",
);
