// Video Courses (Content Manager): mock data for the AI video pipeline.
// The demo job is the client's pilot, "KYC at account opening": real voice samples, preview clip and Nepali captions
// (assets/vc/, from Video Course Assets/). Questions 1–10 follow the client's QUESTIONS.md screenshot; 11–12, the 25 facts,
// the sources and the line-to-fact links are written for this demo. Swap for the generation API.
import leda from "./assets/vc/leda.mp3";
import kore from "./assets/vc/kore.mp3";
import charon from "./assets/vc/charon.mp3";
import srt from "./assets/vc/captions.srt?raw";

export const STEPS = ["Brief", "Questions", "Script", "Review script", "Voice", "Preview", "Final video"] as const;

export type Status = "draft" | "work" | "review" | "changes" | "failed" | "ready" | "published";
export const STATUS: Record<Status, [string, string]> = {
  draft: ["Draft", "neutral"], work: ["AI is working", "vc-work"], review: ["Needs your review", "warn"], changes: ["Making your changes", "vc-chg"],
  failed: ["Couldn't finish", "vc-fail"], ready: ["Ready to add", "success"], published: ["Published", "vc-pub"],
};

export type Brief = { ext: string; title: string; position: string; module: string; desc: string; skill: string; dept: string; length: string; lang: string; docs: string[]; brand: "plain" | "brand" };
export type Job = { id: string; brief: Brief; step: number; status: Status; updated: string; lesson?: string; demo?: boolean; note?: string };

export const KYC: Brief = {
  ext: "LMS-KYC01", title: "KYC at account opening", position: "Customer Service Representative", module: "AML/CFT Compliance Essentials",
  desc: "What new customer service staff must check before opening an account: who the customer is, whose money it is, how risky they are, and whether it all adds up.",
  skill: "AML/CFT compliance", dept: "Branch Operations", length: "180", lang: "Nepali + English terms", docs: ["NRB Unified Directive 2081.pdf", "FIU-Nepal KYC Guideline.pdf"], brand: "plain",
};

const ago = (h: number) => new Date(Date.now() - h * 36e5).toISOString();
export const JOBS: Job[] = [
  { id: "PILOT-001", brief: KYC, step: 1, status: "review", updated: ago(0.4), demo: true },
  { id: "PILOT-002", brief: { ...KYC, ext: "LMS-FNK45", title: "Spotting structured cash deposits", position: "Teller", desc: "How tellers notice customers who split large cash deposits into smaller amounts to stay under reporting thresholds, and what to do about it.", length: "120" }, step: 1, status: "work", updated: ago(0.1), note: "Researching the topic" },
  { id: "PILOT-003", brief: { ...KYC, ext: "LMS-STR07", title: "Reporting a suspicious transaction", position: "Teller", length: "150" }, step: 5, status: "failed", updated: ago(3), note: "The preview stopped rendering. Your answers, script and voice are saved." },
  { id: "PILOT-004", brief: { ...KYC, ext: "LMS-MIN02", title: "Opening accounts for minors", module: "Account Services", skill: "Account opening", desc: "", length: "120", lang: "Nepali" }, step: 0, status: "draft", updated: ago(26) },
  { id: "PILOT-005", brief: { ...KYC, ext: "LMS-CSH11", title: "Balancing cash at day end", module: "Cash Operations", position: "Teller", skill: "Cash handling", length: "150" }, step: 6, status: "ready", updated: ago(50) },
  { id: "PILOT-006", brief: { ...KYC, ext: "LMS-SEC03", title: "Phishing emails at the branch", module: "Information Security Basics", position: "All branch staff", skill: "Data security", lang: "English" }, step: 6, status: "published", updated: ago(120), lesson: "Information Security Basics › Lesson 4" },
];

// ---------- step 2: questions (suggested answer first) ----------
export type Ask = { g: string; q: string; opts: string[] };
export const QUESTIONS: Ask[] = [
  { g: "Content", q: "Is the Poush 2081 Unified Directive (No. 19) the version your banks train on?", opts: ["Yes, show 2081 on screen", "No, a 2082 version replaced it"] },
  { g: "Content", q: "Is the National ID rule for new accounts (from 1 Magh 2081) in force at your banks?", opts: ["Yes, in force", "Not yet, it was extended"] },
  { g: "Content", q: "Should the video show the Rs 1 lakh limits for walk-in and third-party cash?", opts: ["Yes, show them", "No, keep it general"] },
  { g: "Content", q: "Should staff be told to follow their own bank's KYC policy?", opts: ["Yes, once at the end", "After every question", "No"] },
  { g: "Content", q: "Who should staff tell when something feels wrong?", opts: ["The branch compliance officer", "Their supervisor"] },
  { g: "Look and sound", q: "A plain platform look, with no bank name or logo?", opts: ["Yes, plain look", "Use our brand colours"] },
  { g: "Look and sound", q: "Drawn counter scenes instead of real people?", opts: ["Yes, drawings", "Use photos"] },
  { g: "Look and sound", q: "Nepali narration, keeping terms like KYC, PEP and STR in English?", opts: ["Yes, as bankers say them", "Translate every term"] },
  { g: "Look and sound", q: "What kind of voice?", opts: ["Warm, professional · let me hear 3", "Formal and firm", "Male voice"] },
  { g: "Look and sound", q: "Subtitles as a separate file, or on the video?", opts: ["Separate file", "On the video"] },
  { g: "Review", q: "Who approves the script?", opts: ["L&D lead and compliance officer", "L&D lead only", "Compliance officer only"] },
  { g: "Review", q: "How long should the video be?", opts: ["About 3 minutes", "Under 2 minutes"] },
];

// ---------- facts and their sources ----------
export const SOURCES = ["NRB Unified Directive 2081, No. 19", "FIU-Nepal KYC Guideline", "Asset (Money) Laundering Prevention Act, 2064"];
export type Fact = { id: string; t: string; src: number; ok: boolean };
export const FACTS: Fact[] = ([
  ["From 1 Magh 2081, new accounts are opened on the National ID (NID) number.", 0, 1], ["Customer details are matched with the electronic NID record.", 0, 1],
  ["Fingerprint or biometrics are taken depending on the customer's risk.", 0, 0], ["Documents listed in the directive's schedule are collected.", 0, 1],
  ["A walk-in customer doing more than Rs 1 lakh in a day must be identified.", 0, 1], ["The real owner of the money is called the beneficial owner.", 2, 1],
  ["A beneficial owner is always a person, never a company.", 2, 1], ["For company accounts, ownership is traced layer by layer to that person.", 1, 1],
  ["Anyone outside the family who acts like the owner must also be identified.", 1, 0], ["Cash over Rs 1 lakh into someone else's account needs the depositor's ID and purpose.", 0, 1],
  ["Check the customer against frozen-account and sanctions lists first.", 1, 1], ["On a match, the bank freezes the account and informs NRB within 3 days.", 0, 0],
  ["Politically exposed persons (PEPs), their family and close associates need extra checks.", 2, 1], ["Being a PEP is a risk signal, not proof of a crime.", 1, 1],
  ["High-risk customers need source of funds, purpose, proof and often senior approval (ECDD).", 0, 1], ["Low-risk customers can follow a simplified process.", 0, 1],
  ["Before opening an account: who are you, whose money, how risky, does it add up.", 1, 1], ["Suspicious ID, refusing documents or pressure not to report are red flags.", 1, 1],
  ["Staff need reasonable grounds for suspicion, not proof.", 2, 1], ["Staff report suspicion to their bank's compliance officer.", 1, 1],
  ["Suspicious transaction reports (STR) go to FIU-Nepal without delay, attempted ones too.", 2, 1], ["Telling a customer about a report (tipping off) can cost the bank up to Rs 10 lakh.", 2, 0],
  ["Insisting on a mobile number registered to someone else is a red flag.", 1, 0], ["Staff follow their own bank's KYC policy and forms.", 1, 1],
  ["Questions go to the bank's compliance officer.", 1, 1],
] as [string, number, number][]).map(([t, src, ok], i) => ({ id: `F${i + 1}`, t, src, ok: !!ok }));

// ---------- step 3: script, by scene ----------
export type Line = { say: string; screen: string; facts: string[] };
export type Scene = { title: string; en: string; lines: Line[] };
export const SPINE = ["A customer at the counter", "Four questions", "Back to the customer", "Recap card"];
export const RULES = ["Full Nepali sentences", "Numbers spoken as words, digits on screen", "Banking terms kept in English", "Staff called तपाईं, customers उहाँ"];
const L = (say: string, screen: string, ...facts: number[]): Line => ({ say, screen, facts: facts.map(n => `F${n}`) });
export const SCRIPT: Scene[] = [
  { title: "काउन्टरमा", en: "At the counter", lines: [
    L("काउन्टरमा एक जना ग्राहक आउनुहुन्छ। हातमा नगद छ, निकै हतारमा हुनुहुन्छ, र खाता खोल्न दिएको मोबाइल नम्बर अरू कसैको नाममा दर्ता छ।", "Drawn counter scene: customer with cash, wall clock", 23),
    L("के तपाईं उहाँको खाता खोलिदिनुहुन्छ?", "The question holds on screen"),
    L("नयाँ खाता खोल्नुअघि चारवटा प्रश्नको जवाफ चाहिन्छ। यही हो ग्राहक पहिचान, जसलाई हामी KYC भन्छौं।", "Title card: New account = 4 questions", 17)] },
  { title: "१ · तपाईं को हुनुहुन्छ?", en: "Who are you?", lines: [
    L("पहिलो प्रश्न: तपाईं को हुनुहुन्छ? दुई हजार एकासी सालको माघ एक गतेदेखि, खाता राष्ट्रिय परिचयपत्र वा NID नम्बरका आधारमा खोलिन्छ, र विवरण NID को विद्युतीय अभिलेखसँग भिडाइन्छ।", "Sample NID card linked to the NID record", 1, 2),
    L("ग्राहकको जोखिम हेरेर औंठाछाप वा बायोमेट्रिक लिइन्छ, र निर्देशनको अनुसूचीमा तोकिएका कागजात लिइन्छ।", "Fingerprint scanner and document list", 3, 4),
    L("खाता नभएका ग्राहकले एकै दिनमा एक लाख रुपैयाँभन्दा बढीको कारोबार गर्नुभयो भने पनि, उहाँको परिचय लिनुपर्छ।", "Rs 1,00,000+ in a day · walk-in", 5)] },
  { title: "२ · पैसा कसको हो?", en: "Whose money is it?", lines: [
    L("दोस्रो प्रश्न: यो पैसा वास्तवमा कसको हो? कानुनले यस्तो व्यक्तिलाई वास्तविक धनी, अर्थात् बेनिफिसियल ओनर भन्छ।", "Beneficial owner, in Nepali and English", 6),
    L("वास्तविक धनी सधैं एक जना मान्छे हुन्छ, कुनै कम्पनी होइन। कम्पनीको खाता हो भने, तह तह खोल्दै त्यो मान्छेसम्म पुग्नुपर्छ।", "Company layers peel back to one person", 7, 8),
    L("अनि कसैले अर्काको खातामा एक लाख रुपैयाँभन्दा बढी नगद जम्मा गर्न ल्याउनुभयो भने, जम्मा गर्नेको परिचय र रकमको प्रयोजन लिनुपर्छ।", "Third-party deposit · ID + purpose", 10)] },
  { title: "३ · जोखिम कति छ?", en: "How risky?", lines: [
    L("तेस्रो प्रश्न: यो ग्राहकमा जोखिम कति छ? सबैभन्दा पहिले, खाता रोक्का भएकाहरूको सूची र प्रतिबन्ध सूचीमा उहाँको नाम छ कि छैन हेर्नुहोस्।", "Name checked against two lists", 11),
    L("नाम मिल्यो भने बैंकले तुरुन्तै रोक्का गर्छ, र तीन दिनभित्र राष्ट्र बैंकलाई खबर गर्छ। त्यसैले तुरुन्त आफ्नो सुपरभाइजरलाई भन्नुहोस्।", "Freeze, then tell NRB within 3 days", 12),
    L("ग्राहक उच्च पदस्थ व्यक्ति, अर्थात् PEP, वा उहाँको परिवार र नजिकको मान्छे हुनुहुन्छ भने थप जाँच चाहिन्छ। तर PEP हुनु अपराधको प्रमाण होइन, जोखिमको सङ्केत मात्र हो।", "PEP = a risk signal, not a crime", 13, 14),
    L("उच्च जोखिमका ग्राहकमा बृहत् ग्राहक पहिचान, अर्थात् ECDD गरिन्छ। पैसाको स्रोत, कारोबारको उद्देश्य र त्यसको प्रमाण चाहिन्छ।", "ECDD checklist: source, purpose, proof", 15)] },
  { title: "४ · सबै कुरा मिल्छ?", en: "Does it all add up?", lines: [
    L("चौथो प्रश्न: के सबै कुरा मिल्छ? शङ्कास्पद परिचय, बिनाकारण कागजात दिन इन्कार, वा \"रिपोर्ट नगर्नुस् है\" भन्ने दबाब, यी सबै रातो झण्डा हुन्।", "Three red flags appear one by one", 18),
    L("तपाईंले अपराध प्रमाणित गर्नुपर्दैन। शङ्का गर्ने मनासिब आधार भए पुग्छ। आफ्नो बैंकको कम्प्लायन्स अधिकृतलाई तुरुन्त जानकारी दिनुहोस्।", "Suspicion is enough: tell the compliance officer", 19, 20),
    L("रिपोर्ट भएको कुरा ग्राहकलाई कहिल्यै नभन्नुहोस्। यसलाई टिपिङ अफ भनिन्छ, र यसमा बैंकलाई दस लाख रुपैयाँसम्म जरिवाना हुन सक्छ।", "Warning card: never tip off · up to Rs 10 lakh", 22)] },
  { title: "सारांश", en: "Back to the customer, then recap", lines: [
    L("त्यो ग्राहक सम्झनुहोस्। अरूको नाममा दर्ता भएको मोबाइल नम्बरमै खाता खोल्न अडान लिनु, आफैंमा एउटा रातो झण्डा हो।", "Back to the counter scene", 23),
    L("त्यसैले हरेक नयाँ खाता खोल्नुअघि सोध्नुहोस्: तपाईं को हुनुहुन्छ? पैसा कसको हो? जोखिम कति छ? अनि, सबै कुरा मिल्छ?", "Recap card: the four questions", 17),
    L("शङ्का लाग्यो भने, आफ्नो बैंकको KYC नीति हेर्नुहोस्, र कम्प्लायन्स अधिकृतलाई सोध्नुहोस्।", "End card: your bank's KYC policy", 24, 25)] },
];
// AI revision (mock): the lines it rewrites when asked to shorten or soften, keyed by scene/line.
export const REVISED: Record<string, string> = {
  "0-0": "काउन्टरमा हतारमा एक जना ग्राहक आउनुहुन्छ। मोबाइल नम्बर भने अरू कसैको नाममा दर्ता छ।",
  "0-2": "खाता खोल्नुअघि चार प्रश्नको जवाफ चाहिन्छ। यसैलाई KYC भनिन्छ।",
  "3-1": "नाम मिल्यो भने बैंकले खाता रोक्का गर्छ। तपाईं भने तुरुन्त आफ्नो सुपरभाइजरलाई भन्नुहोस्।",
};

// ---------- step 4: voices ----------
export type Voice = { id: string; name: string; tag: string; src: string; secs: number; rate: number; seed: number };
export const VOICES: Voice[] = [
  { id: "leda", name: "Leda", tag: "Warm, clear female", src: leda, secs: 34.0, rate: 1, seed: 3 },
  { id: "kore", name: "Kore", tag: "Firm, formal female", src: kore, secs: 34.3, rate: 1, seed: 7 },
  { id: "charon", name: "Charon", tag: "Calm, low male", src: charon, secs: 34.1, rate: 1, seed: 11 },
];
export const PASSAGE = { lines: "Lines 1–4", words: 66 };
export const FULL_WORDS = 403;

// ---------- captions ----------
export type Cue = { a: number; b: number; t: string };
const sec = (s: string) => { const [h, m, r] = s.split(":"); return +h * 3600 + +m * 60 + parseFloat(r.replace(",", ".")); };
export const CUES: Cue[] = srt.trim().split(/\r?\n\r?\n/).map(b => b.split(/\r?\n/)).filter(l => l.length >= 3)
  .map(l => { const [a, b] = l[1].split(" --> "); return { a: sec(a), b: sec(b), t: l.slice(2).join(" ") }; });

// ---------- step 6: where the video can go ----------
export const COURSES: Record<string, Record<string, string[]>> = {
  "AML/CFT Compliance Essentials": { "1. Why AML matters": ["What money laundering looks like", "Your role at the branch"], "2. Knowing your customer": ["KYC at account opening", "Beneficial owners", "Politically exposed persons"], "3. Reporting": ["Spotting structured cash deposits", "Reporting a suspicious transaction"] },
  "Account Services": { "1. Opening accounts": ["Savings accounts", "Opening accounts for minors"] },
  "Cash Operations": { "1. At the counter": ["Counterfeit notes", "Balancing cash at day end"] },
};
