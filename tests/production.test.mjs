import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadTs } from "./load-ts.mjs";

test("Lots multi-pièces, plateau incomplet, temps restant, assemblage et modifications concurrentes", () => {
  const { buildRuns, assemblable, remainingMinutes } = loadTs(new URL("../lib/production-plan.ts",import.meta.url));
  const parts = [
    {name:"Corps", color:"Noir", machine:"A1", units:1, capacity:2, minutes:100},
    {name:"Patte", color:"Vert", machine:"A1 mini", units:2, capacity:4, minutes:60},
  ];
  const runs=buildRuns(3, parts);
  assert.deepEqual(runs.map(r=>r.quantity),[2,1,4,2]);
  assert.throws(()=>buildRuns(999,[{...parts[0],units:999}]),/500/);
  const lot={id:"test",productId:"p",name:"Produit",quantity:3,note:"",parts,runs,ready:0,version:1};
  runs[0].status="done";
  assert.equal(assemblable(lot),0);
  runs[2].status="done";
  assert.equal(assemblable(lot),2);
  assert.equal(remainingMinutes({...runs[1],status:"running",start:100000},parts[0],220000),98);
  const dir=mkdtempSync(join(tmpdir(),"atelier-test-"));
  const old=process.env.MINIATURE_DB;
  process.env.MINIATURE_DB=join(dir,"miniature.sqlite");
  try {
    const {createLot,editLot,listLots}=loadTs(new URL("../lib/production-store.ts",import.meta.url),{"server-only":{}});
    createLot(lot);
    createLot(lot);
    editLot(lot.id,1,entry=>{entry.ready=2;});
    assert.throws(()=>editLot(lot.id,1,entry=>{entry.ready=0;}),/changé/);
    const saved=listLots();
    assert.equal(saved.length,1);
    assert.equal(saved[0].ready,2);
    assert.deepEqual(saved[0].runs,runs);
  } finally {
    if(old===undefined)delete process.env.MINIATURE_DB;else process.env.MINIATURE_DB=old;
    rmSync(dir,{recursive:true});
  }
});
