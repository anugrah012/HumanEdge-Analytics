// First-day onboarding simulation (Learner, before day one). BRD: pdf assets/onboarding simulation brief.pdf.
// Every office fact is a variable named as in the BRD's key facts table, so one build serves every BFI.
// Hire facts come from the personalised link (name, join; team is kept for the summary only).

export const CONFIG = {
  building: "Gyaneshwor Tower", address: "Gyaneshwor, Kathmandu 44600",
  street: "Gyaneshwor Marg", // BRD: "Gyaneshwor Marg area"; exact street and house number to confirm
  lat: 27.71025, lng: 85.33286,
  landmarks: ["German Embassy", "Gyaneshwor Mahadev temple"], // BRD: pick the 2 most visible (to confirm); all three are drawn
  landmarks_ne: ["जर्मन दूतावास", "ज्ञानेश्वर महादेव मन्दिर"],
  floor: 2,
  car_parking: "Behind the building", bike_parking: "Basement of the building",
  start_time: "10:00 AM", arrive_by: "9:45 AM", end_time: "6:00 PM", work_days: "Monday to Friday",
  contact_name: "Abhishek", contact_name_ne: "अभिषेक", contact_role: "HR Manager", // role placeholder: BRD open item
  contact_phone: "9801048888",
};
export const MAP_LINK = `https://www.google.com/maps?q=${CONFIG.lat},${CONFIG.lng}`;
const ORD = ["ground", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth"];
export const ordinal = (n: number) => n === 0 ? "Ground" : `${n}${[, "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? "th"}`;
export const FLOOR = `${ordinal(CONFIG.floor)} floor`; // "2nd floor"
export const FLOOR_WORD = `${ORD[CONFIG.floor] ?? ordinal(CONFIG.floor)} floor`; // "second floor"

export type Mode = "car" | "bike" | "public";
export type ChapterId = "welcome" | "there" | "building" | "park" | "floor" | "desk" | "meet" | "ready";
const C = CONFIG;
// secs: the BRD's chapter lengths; Meet adds the 3-question check, Ready the hire's own time (estimates)
export const CHAPTERS: { id: ChapterId; name: string; secs: number }[] = [
  { id: "welcome", name: "Welcome", secs: 20 },
  { id: "there", name: "Getting there", secs: 40 },
  { id: "building", name: "Arriving at the building", secs: 30 },
  { id: "park", name: "How are you arriving", secs: 30 },
  { id: "floor", name: `Up to the ${FLOOR_WORD}`, secs: 30 },
  { id: "desk", name: "Front desk", secs: 30 },
  { id: "meet", name: `Meet ${C.contact_name}`, secs: 85 },
  { id: "ready", name: "Get ready checklist", secs: 60 },
];
export const FINALE = CHAPTERS.length; // index past the last chapter: "You're ready for day one"
export const idx = (id: ChapterId) => CHAPTERS.findIndex(r => r.id === id);
/** Whole minutes, never 0: "about 5 min". */
export const mins = (s: number) => Math.max(1, Math.round(s / 60));
export const secsLeft = (at: number) => CHAPTERS.slice(at).reduce((a, r) => a + r.secs, 0);

// Chapter 4 is a choice; 4a and 4b are its parking scenes, public transport is a drop-off card. All meet at the lift.
export const PARK: Record<Mode, { option: string; chapter: string; plate: string; card: [string, string]; spot: [string, string]; tip?: string }> = {
  car: { option: "I'm coming by car", chapter: "Parking a car", plate: "REAR",
    card: ["Walk back to the entrance", "Walk back along the side lane to the main entrance at the front of the building."],
    spot: ["Car park entrance", `${C.car_parking}, through the side lane.`] },
  bike: { option: "I'm coming by two-wheeler", chapter: "Parking a two-wheeler", plate: "B",
    card: ["From the basement", "Take the lift or the stairs straight up from the basement."],
    spot: ["Basement ramp", `Two-wheeler parking: ${C.bike_parking.toLowerCase()}.`],
    tip: "Helmet: keep it with your bike or carry it up with you." }, // helmet line: HR to confirm
  public: { option: "I'm coming by public transport or taxi", chapter: "Public transport or taxi", plate: "FRONT",
    card: ["Drop-off point", `The main entrance of ${C.building}, on ${C.street}.`],
    spot: ["Drop-off point", `Get off at the main entrance of ${C.building}.`] },
};

// ---------- narration: Nepali voice-over, English subtitles, an English audio track (BRD) ----------
// Lines are the BRD's drafts. Nepali is a draft translation: a native speaker must check it before recording.
export type Lang = "ne" | "en";
export type Line = { who?: string; en: string; ne: string };
export type Hire = { name: string; team: string; join: Date };
export const dayLong = (d: Date, lang: Lang = "en") => d.toLocaleDateString(lang === "ne" ? "ne-NP" : "en-GB", { weekday: "long", day: "numeric", month: "long" }).replace(",", "");
export function narration(id: ChapterId, h: Hire, mode: Mode | null): Line[] {
  const [l1, l2] = C.landmarks, [n1, n2] = C.landmarks_ne, who = C.contact_name, whoNe = C.contact_name_ne;
  switch (id) {
    case "welcome": return [{ en: `Namaste ${h.name}, welcome to HumanEdge. In the next few minutes we'll show you exactly how to reach us on ${dayLong(h.join)}.`,
      ne: `नमस्ते ${h.name}, HumanEdge मा स्वागत छ। अबको केही मिनेटमा हामी तपाईंलाई ${dayLong(h.join, "ne")} मा हामीकहाँ कसरी आइपुग्ने भनेर ठ्याक्कै देखाउनेछौं।` }];
    case "there": return [{ en: `We're in Gyaneshwor, central Kathmandu, close to the ${l1} and ${l2}.`, ne: `हामी मध्य काठमाडौंको ज्ञानेश्वरमा छौं, ${n1} र ${n2} नजिकै।` }];
    case "building": return [{ en: `This is ${C.building}. Take a good look at the front so you recognise it.`, ne: "यो ज्ञानेश्वर टावर हो। पछि चिन्न सकियोस् भनेर अगाडिको भाग राम्ररी हेर्नुहोस्।" }];
    case "park": return mode === "car" ? [{ en: "Coming by car? Parking is behind the building.", ne: "कारमा आउँदै हुनुहुन्छ? पार्किङ भवनको पछाडि छ।" }]
      : mode === "bike" ? [{ en: "On a scooter or bike? Two-wheeler parking is in the basement.", ne: "स्कुटर वा बाइकमा? दुई पाङ्ग्रे सवारीको पार्किङ बेसमेन्टमा छ।" }]
        : []; // the choice and the drop-off card have no narration in the BRD
    case "floor": return [{ en: `Take the lift or stairs to the ${FLOOR_WORD}. HumanEdge is right there.`, ne: "लिफ्ट वा सिँढी चढेर दोस्रो तलामा जानुहोस्। HumanEdge त्यहीँ छ।" }];
    case "desk": return [{ en: `Tell the front desk your name and that you're here to meet ${who}.`, ne: `फ्रन्ट डेस्कमा आफ्नो नाम र तपाईं ${whoNe}लाई भेट्न आउनुभएको भन्नुहोस्।` }];
    // Abhishek in his own words (BRD: welcome, what the first day looks like). Draft script until his avatar clip exists.
    case "meet": return [
      { who, en: `Namaste ${h.name}, I'm ${who}. Welcome to HumanEdge.`, ne: `नमस्ते ${h.name}, म ${whoNe}। HumanEdge मा स्वागत छ।` },
      { who, en: `On your first day I'll meet you at the front desk at ${C.arrive_by}.`, ne: "पहिलो दिन म तपाईंलाई बिहान ९:४५ मा फ्रन्ट डेस्कमा भेट्नेछु।" },
      { who, en: "We'll do a short office tour, meet the team, sort out your HR paperwork and set up your laptop.", ne: "छोटो अफिस भ्रमण, टिमसँग परिचय, HR कागजात र ल्यापटप सेटअप गर्नेछौं।" },
      { who, en: "Then lunch with the team. See you soon!", ne: "त्यसपछि टिमसँग खाना। चाँडै भेटौंला!" },
    ];
    case "ready": return [{ en: "Before your first day, tick off everything on this list. Once it's all done, you're ready.", ne: "पहिलो दिनअघि यो सूचीका सबै कुरामा टिक लगाउनुहोस्। सबै पूरा भएपछि, तपाईं तयार हुनुहुन्छ।" }];
  }
}
/** Reading time for a subtitle line when no recording sets it: about 2.6 words a second, at least 2.4 s. */
export const lineSecs = (t: string) => Math.max(2.4, t.split(/\s+/).length / 2.6);
// Recorded voice-over files, per chapter and language (URLs). Empty until the recordings arrive; subtitles then run on lineSecs.
export const VOICE: Partial<Record<ChapterId | `park-${Mode}`, Partial<Record<Lang, string>>>> = {};
/** Decode base64 TTS audio, wrapping raw L16 PCM in a 44-byte mono RIFF/WAVE header. */
export function wavBytes(b64: string, mime: string): Uint8Array {
  const bin = atob(b64), raw = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) raw[i] = bin.charCodeAt(i);
  if (!/^audio\/l16/i.test(mime)) return raw;
  const rate = +(mime.match(/rate=(\d+)/i)?.[1] ?? 24000);
  const out = new Uint8Array(44 + raw.length), v = new DataView(out.buffer);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, "RIFF"); v.setUint32(4, 36 + raw.length, true); str(8, "WAVE");
  str(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, "data"); v.setUint32(40, raw.length, true); out.set(raw, 44);
  return out;
}

export type Q = { id: "floor" | "park" | "who"; q: string; options: string[]; answer: string; at: ChapterId; hint: string };
/** The three check questions (BRD: which floor, where to park, who to ask for); the parking one asks about the hire's way in. */
export function questions(mode: Mode | null): Q[] {
  const f = C.floor, floors = [f - 1, f, f + 1].filter(n => n >= 0).map(n => `${ordinal(n)} floor`);
  const park: Q = mode === "bike"
    ? { id: "park", q: "Where do you park your two-wheeler?", options: ["Behind the building", "On the street", "In the basement"], answer: "In the basement", at: "park", hint: "Think back to the ramp." }
    : mode === "public"
      ? { id: "park", q: "Where should you get dropped off?", options: ["The rear car park", "The main entrance", "The basement ramp"], answer: "The main entrance", at: "park", hint: "Think back to the signboard." }
      : { id: "park", q: "Where do you park your car?", options: ["In the basement", "Behind the building", "On the street"], answer: "Behind the building", at: "park", hint: "Think back to the side lane." };
  return [
    { id: "floor", q: "Which floor is HumanEdge on?", options: floors, answer: FLOOR, at: "floor", hint: "Think back to the lift display." },
    park,
    { id: "who", q: "Who do you ask for at the front desk?", options: [C.contact_name, "The HR team", "The IT desk"], answer: C.contact_name, at: "desk", hint: "It's the name on the front desk card." },
  ];
}

// BRD "What to bring". The "why" lines are drafts for HR to confirm per BFI.
export const CHECKLIST: { group: string; items: { id: string; t: string; why: string }[] }[] = [
  { group: "Documents to bring", items: [
    { id: "offer", t: "Signed offer or appointment letter", why: "HR keeps the signed copy in your employee file." },
    { id: "citizen", t: "Nepali citizenship certificate, original and a photocopy", why: "HR checks the original and keeps the photocopy." },
    { id: "pan", t: "PAN card or PAN number", why: "Needed to process your salary and tax." },
    { id: "academic", t: "Academic certificates and transcripts, originals and copies", why: "HR verifies your qualifications against the copies." },
    { id: "exp", t: "Experience and relieving letters from previous employers", why: "Confirms your work history for your file." },
    { id: "photos", t: "4 passport-size photos", why: "For HR forms and your records." },
    { id: "bank", t: "Bank account details for salary", why: "So your first salary reaches the right account." },
    { id: "ssf", t: "Details for Social Security Fund (SSF) or Provident Fund registration, and nominee details", why: "HR registers you for SSF or Provident Fund on day one." },
  ] },
  { group: "Dress and conduct", items: [
    { id: "dress", t: "Formal business wear ready for day one", why: "You'll meet the team and visitors on your first day." },
    { id: "pen", t: "Pen and notebook packed", why: "Day one brings a lot of new names and logins." },
    { id: "silent", t: "I'll keep my phone on silent in meetings", why: "Most of your first day is meetings and introductions." },
    { id: "arrive", t: `I'll arrive by ${C.arrive_by} and ask for ${C.contact_name} at the front desk`, why: "Fifteen minutes early leaves time for your visitor pass." },
    { id: "number", t: `Contact number ${C.contact_phone} saved in my phone`, why: "If you're running late, this is who to call." },
  ] },
];
export const ITEMS = CHECKLIST.flatMap(g => g.items);

/** BRD: what the first day looks like (sample, to confirm). */
export const FIRST_DAY = [
  `Arrive 15 minutes early and meet ${C.contact_name} at the front desk`,
  "Welcome, office tour and introduction to the team",
  "HR paperwork and ID card photo",
  "Laptop, email and system access set-up with IT",
  "Code of conduct, information security and confidentiality briefing",
  "Overview of mandatory training on the LMS, such as AML/CFT and KYC basics",
  "Lunch with the team, then a short meeting with the line manager on the first 30 days",
];
/** BRD: good to know. */
export const GOOD_TO_KNOW = [
  "Visitor or temporary pass is issued at the front desk until the staff ID card is ready",
  "Where to find drinking water, washrooms and the lunch area",
  `Who to call if you are running late: ${C.contact_phone}`,
];

// ---------- the hire, from the personalised link ----------
/** First Monday at least 3 working days out: the BRD sends the link 3 working days before joining. */
export function defaultJoin(today: Date) {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  for (let n = 0; n < 3;) { d.setDate(d.getDate() + 1); if (d.getDay() % 6) n++; }
  while (d.getDay() !== 1) d.setDate(d.getDate() + 1);
  return d;
}
export function hireFrom(qs: URLSearchParams, today = new Date()): Hire {
  const j = qs.get("join"), d = j && /^\d{4}-\d{2}-\d{2}$/.test(j) ? new Date(`${j}T00:00`) : null;
  return { name: qs.get("name")?.trim() || "John", team: qs.get("team")?.trim() || "Engineering", join: d && !isNaN(+d) ? d : defaultJoin(today) };
}
export const daysUntil = (join: Date, today = new Date()) => Math.round((+join - +new Date(today.getFullYear(), today.getMonth(), today.getDate())) / 864e5);

// ---------- progress (saved; stands in for the LMS record) ----------
export type Progress = { at: number; max: number; mode: Mode | null; quiz: Partial<Record<Q["id"], string[]>>; ticks: string[] };
export const START: Progress = { at: 0, max: 0, mode: null, quiz: {}, ticks: [] };
export const solved = (p: Progress, q: Q) => !!p.quiz[q.id]?.includes(q.answer);
/** First-try correct answers: the score the LMS records. */
export const score = (p: Progress) => questions(p.mode).filter(q => p.quiz[q.id]?.[0] === q.answer).length;
/** Why the hire can't leave this chapter yet ("" = free to go). Every other chapter is free. */
export function blocker(at: number, p: Progress) {
  const id = CHAPTERS[at]?.id;
  if (id === "park" && !p.mode) return "Pick how you're arriving first.";
  if (id === "meet") { const n = questions(p.mode).filter(q => !solved(p, q)).length; if (n) return `${n} question${n > 1 ? "s" : ""} left.`; }
  if (id === "ready") { const n = ITEMS.length - p.ticks.length; if (n) return `${n} item${n > 1 ? "s" : ""} left to tick.`; }
  return "";
}
/** Moving on is allowed only past a clear chapter; going back to any reached chapter always is. */
export const go = (p: Progress, to: number): Progress =>
  to < 0 || to > FINALE || (to > p.at && (to > p.max + 1 || CHAPTERS.slice(p.at, to).some((_, i) => blocker(p.at + i, p)))) ? p : { ...p, at: to, max: Math.max(p.max, to) };
/** A new way in changes the parking answer, so its question starts again. */
export const setMode = (p: Progress, mode: Mode): Progress => mode === p.mode ? p : { ...p, mode, quiz: { ...p.quiz, park: undefined } };
export const pick = (p: Progress, q: Q, o: string): Progress => solved(p, q) || p.quiz[q.id]?.includes(o) ? p : { ...p, quiz: { ...p.quiz, [q.id]: [...(p.quiz[q.id] ?? []), o] } };
export const tick = (p: Progress, id: string): Progress => ({ ...p, ticks: p.ticks.includes(id) ? p.ticks.filter(t => t !== id) : [...p.ticks, id] });

const KEY = "he.onboard.v2"; // v1 saved the old 9-room order
export function load(): Progress {
  try { const p = JSON.parse(localStorage.getItem(KEY) ?? ""); return p && typeof p.at === "number" ? { ...START, ...p } : START; } catch { return START; }
}
export function save(p: Progress) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* private mode: progress lives for this visit only */ } }
