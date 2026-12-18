import { test } from "node:test";
import assert from "node:assert/strict";
import { blocker, CHAPTERS, defaultJoin, FINALE, go, hireFrom, idx, ITEMS, lineSecs, mins, narration, ordinal, pick, questions, score, secsLeft, setMode, START, tick, wavBytes, type Progress } from "./onboard.ts";

test("joining date defaults to the first Monday at least 3 working days out", () => {
  assert.equal(defaultJoin(new Date(2026, 11, 17)).toDateString(), new Date(2026, 11, 28).toDateString()); // Thu → Tue 22nd → Mon 28th
  assert.equal(defaultJoin(new Date(2026, 11, 11)).toDateString(), new Date(2026, 11, 21).toDateString()); // Fri → Wed 16th → Mon 21st
  const h = hireFrom(new URLSearchParams("name=Sita&team=Sales&join=2027-01-04"));
  assert.deepEqual([h.name, h.team, h.join.getDate()], ["Sita", "Sales", 4]);
  assert.equal(hireFrom(new URLSearchParams("join=bad"), new Date(2026, 11, 17)).join.getDate(), 28);
});

test("BRD storyboard: 8 chapters in order, time left and floor names", () => {
  assert.deepEqual(CHAPTERS.map(c => c.name), ["Welcome", "Getting there", "Arriving at the building", "How are you arriving", "Up to the second floor", "Front desk", "Meet Abhishek", "Get ready checklist"]);
  assert.equal(mins(secsLeft(0)), 5);
  assert.equal(mins(secsLeft(FINALE - 1)), 1);
  assert.deepEqual([0, 1, 2, 3, 11, 12, 13, 21].map(ordinal), ["Ground", "1st", "2nd", "3rd", "11th", "12th", "13th", "21st"]);
});

test("narration carries the hire and the landmarks; the choice and the drop-off have none", () => {
  const h = hireFrom(new URLSearchParams("name=Sita&join=2027-01-04"));
  assert.match(narration("welcome", h, null)[0].en, /^Namaste Sita, welcome to HumanEdge\. .* on Monday 4 January\.$/);
  assert.match(narration("there", h, null)[0].en, /close to the German Embassy and Gyaneshwor Mahadev temple\.$/);
  assert.deepEqual([narration("park", h, null).length, narration("park", h, "public").length, narration("park", h, "bike").length], [0, 0, 1]);
  for (const c of CHAPTERS) for (const l of narration(c.id, h, "car")) assert.ok(l.en && l.ne, c.id);
  assert.equal(lineSecs("one two"), 2.4);
});

test("every question's answer is one of its options, for every way in", () => {
  for (const m of [null, "car", "bike", "public"] as const) for (const q of questions(m)) assert.ok(q.options.includes(q.answer), `${m} ${q.id}`);
});

test("the choice, the check and the checklist hold the walk until done; going back is always free", () => {
  let p: Progress = { ...START, at: idx("park"), max: idx("park") };
  assert.ok(blocker(p.at, p));
  assert.equal(go(p, p.at + 1).at, p.at, "no way in picked yet");
  p = go(setMode(p, "bike"), p.at + 1);
  assert.equal(p.at, idx("floor"));
  assert.equal(go(p, 1).at, 1);
  assert.equal(go(p, FINALE).at, p.at, "can't jump past chapters not reached");

  p = { ...p, at: idx("meet"), max: idx("meet") };
  assert.equal(go(p, idx("ready")).at, p.at, "the check sits inside Meet Abhishek");
  const qs = questions(p.mode);
  p = pick(p, qs[0], qs[0].options.find(o => o !== qs[0].answer)!); // wrong first
  for (const q of qs) p = pick(p, q, q.answer);
  assert.equal(score(p), 2);
  assert.equal(blocker(p.at, p), "");
  assert.deepEqual(setMode(p, "car").quiz.park, undefined, "a new way in asks the parking question again");

  p = go(p, idx("ready"));
  assert.equal(blocker(p.at, p), `${ITEMS.length} items left to tick.`);
  for (const i of ITEMS) p = tick(p, i.id);
  assert.equal(go(p, FINALE).at, FINALE);
  assert.equal(tick(p, ITEMS[0].id).ticks.length, ITEMS.length - 1, "ticking again unticks");

  const back = setMode(go(p, idx("park")), "car"); // went back and changed the way in
  assert.equal(go(back, idx("ready")).at, back.at, "a reached chapter closes again until the new parking question is answered");
});

test("wavBytes passes audio/wav through and wraps L16 PCM in a 44-byte WAV header", () => {
  const b64 = Buffer.from([1, 2, 3, 4]).toString("base64");
  assert.deepEqual([...wavBytes(b64, "audio/wav")], [1, 2, 3, 4]);
  const w = wavBytes(b64, "audio/L16;codec=pcm;rate=24000");
  assert.equal(w.length, 48);
  assert.equal(Buffer.from(w.slice(0, 4)).toString(), "RIFF");
  assert.equal(Buffer.from(w.slice(8, 12)).toString(), "WAVE");
  const dv = new DataView(w.buffer);
  assert.equal(dv.getUint32(24, true), 24000);
  assert.equal(dv.getUint32(40, true), 4);
});
