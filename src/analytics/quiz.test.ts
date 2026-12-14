import { test } from "node:test";
import assert from "node:assert/strict";
import { split, suggest, JOB_ROLES, rolesFor, kindOf } from "./quiz.ts";

test("split: largest remainder, always adds up", () => {
  assert.deepEqual(split(10, [30, 50, 20]), [3, 5, 2]); // PDF example: 10 per domain, 30/50/20
  assert.deepEqual(split(7, [30, 50, 20]), [2, 4, 1]);
  assert.deepEqual(split(5, [1, 1, 1]).reduce((a, b) => a + b), 5);
  assert.deepEqual(split(0, [1, 1]), [0, 0]);
  for (let n = 1; n < 60; n++) assert.equal(split(n, [15, 45, 40]).reduce((a, b) => a + b), n);
});

test("suggest: role core, baseline, secondary, unusual for level", () => {
  const credit = JOB_ROLES.find(r => r[0].startsWith("Credit Analyst"))!;
  const s = suggest("CRD", credit, 6);
  assert.equal(s.CAM.conf, "High");
  assert.equal(s.CBF.score, .8);
  assert.equal(s.CBF.conf, "Medium");
  assert.equal(s.CIB.score, .5);
  assert.equal(s.CIB.conf, undefined);
  assert.equal(s.SLC.score, 0);
  assert.equal(suggest("HRD", null, 2).SLC.score, .5); // primary for HR, halved at L2
  assert.ok(rolesFor("CRD").length >= 5);
});

test("kindOf reads the kind from the categories", () => {
  assert.equal(kindOf(["NUM", "JKP"]), "bench");
  assert.equal(kindOf(["SJT", "OTH"]), "psy");
  assert.equal(kindOf(["JKP", "BEH"]), "both");
});
