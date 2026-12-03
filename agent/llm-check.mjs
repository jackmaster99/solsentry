// Self-test for the AI wording step, run by hand (workflow_dispatch). It re-words the facts of the newest
// real alert and shows whether the text came back, and whether the number check accepted it. Writes docs/data/llm-check.json.
import { load, save } from "./store.mjs";
import { templateText, llmRewrite, llmStats } from "./narrate.mjs";

const alerts = await load("alerts.json", []);
const a = alerts[0];
if (!a) { console.log("no alerts to re-word"); process.exit(0); }
const tpl = templateText(a.type, a.symbol, a.facts);
const out = await llmRewrite(a.symbol, a.facts, tpl);
const rec = { t: Date.now(), alert: a.id, type: a.type, model: llmStats.model, accepted: Boolean(out), stats: { ...llmStats }, template: tpl.body, llm: out ? { en: out.en, pt: out.pt } : null, provider: process.env.LLM_URL || "https://text.pollinations.ai/openai" };
await save("llm-check.json", rec);
console.log(JSON.stringify(rec, null, 1));
