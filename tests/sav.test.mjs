import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadTs } from "./load-ts.mjs";

test("SAV : création, renvoi, protection contre un double envoi et une modification périmée", () => {
  const dir=mkdtempSync(join(tmpdir(),"krearun-sav-"));
  const previous=process.env.SAV_DB;
  process.env.SAV_DB=join(dir,"test.sqlite");
  try {
    const {saveSav,listSav}=loadTs(new URL("../lib/sav.ts",import.meta.url),{"server-only":{}});
    const entry={orderId:"commande-test",orderNumber:1281,kind:"Retour",status:"À traiter",article:"Article A",
      replacementId:"",replacementName:"",quantity:1,tracking:"",note:"Défaut signalé"};
    saveSav("test",0,entry);
    saveSav("test",0,entry);
    assert.equal(listSav().length,1);
    const updated={...entry,status:"Renvoyé",replacementId:"produit-b",replacementName:"Article B",tracking:"TEST123"};
    saveSav("test",1,updated);
    assert.throws(()=>saveSav("test",1,entry),/changé/);
    const [saved]=listSav();
    assert.equal(Object.getPrototypeOf(saved), Object.prototype);
    assert.equal(saved.replacementId,"produit-b");
    assert.equal(saved.orderNumber,1281);
    assert.equal(saved.status,"Renvoyé");
    assert.equal(saved.tracking,"TEST123");
  } finally {
    if(previous===undefined) delete process.env.SAV_DB; else process.env.SAV_DB=previous;
    rmSync(dir,{recursive:true});
  }
});
