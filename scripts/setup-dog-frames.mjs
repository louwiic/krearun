import env from "@next/env";
import { client } from "./crm-pocketbase.mjs";

env.loadEnvConfig(process.cwd());
const { request } = await client();
const name = "dog_frame_designs";
const collections = await request("/collections?filter=" + encodeURIComponent(`name='${name}'`));
if (!collections.totalItems) {
  await request("/collections", "POST", {
    name, type: "base", listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
    fields: [
      { name: "configuration", type: "json", required: true, maxSize: 16384 },
      { name: "photos", type: "file", required: true, protected: true, maxSelect: 1, maxSize: 31457280, mimeTypes: ["application/zip"] },
    ],
  });
}
console.log("Collection des cadres prête.");
