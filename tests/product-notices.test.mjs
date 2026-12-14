import test from "node:test";
import assert from "node:assert/strict";
import {
  newDraft,
  projectNotice,
  suggestBlocks,
  packSlug,
  fidgetParts,
} from "../lib/product-notices.ts";
test("la variante prête exclut la fabrication à chaud", () => {
  const ready = newDraft("noel-thermoforme-123", "noel", "noel-123-ready");
  const kit = newDraft("noel-thermoforme-123", "noel", "noel-123-kit-3");
  assert.ok(
    kit.blocks.D4 && kit.blocks.D3 && kit.values.tutorial && kit.values.kit,
  );
  assert.ok(ready.blocks.D3 && !ready.blocks.D4 && !ready.values.tutorial);
});
test("les mécanismes et notices spécialisées restent propres au produit", () => {
  for (const slug of [packSlug, ...fidgetParts])
    assert.deepEqual(suggestBlocks(slug, "mignonerie"), ["B0", "F1", "F2"]);
  assert.deepEqual(suggestBlocks("porte-cles-gta-vi-logo", "gta-6"), [
    "B0",
    "K1",
  ]);
  assert.deepEqual(
    suggestBlocks("support-telephone-porte-cles-personnalisable", "bureau"),
    ["B0", "A3", "K1"],
  );
  assert.deepEqual(suggestBlocks("lampe-stitch-personnalisee", "veilleuses"), [
    "L1",
  ]);
  assert.deepEqual(suggestBlocks("lunettes-cristal-lagon", "lunette"), ["V1"]);
  assert.deepEqual(suggestBlocks("arbre-de-vie-prenoms", "deco"), []);
});
test("la projection publique exclut les données de revue", () => {
  const d = newDraft("clicker-studio", "");
  d.evidence = "Interne";
  d.justification = "Interne";
  d.reviewer = "Interne";
  const projection = projectNotice(d);
  assert.equal(JSON.stringify(projection).includes("Interne"), false);
  assert.equal(projection.values.minAge, undefined);
  assert.ok(d.blocks.F3);
});
