// Solana JSON-RPC with endpoint fallback. Public endpoints by default; no keys needed.
import { TOKEN_PROGRAM, TOKEN_2022_PROGRAM } from "./config.mjs";

const URLS = (process.env.SOLANA_RPC_URLS || "https://api.mainnet-beta.solana.com,https://solana-rpc.publicnode.com")
  .split(",").map((s) => s.trim()).filter(Boolean);

export const rpcStats = { calls: 0, errors: 0 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function rpc(method, params) {
  let last;
  for (let round = 0; round < 2; round++) {
    for (const url of URLS) {
      rpcStats.calls++;
      try {
        const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), signal: AbortSignal.timeout(20_000) });
        if (!res.ok) { last = new Error(`${method} HTTP ${res.status}`); continue; }
        const j = await res.json();
        if (j.error) { last = new Error(`${method}: ${j.error.message}`); continue; }
        return j.result;
      } catch (e) { last = e; }
    }
    await sleep(1200);
  }
  rpcStats.errors++;
  throw last || new Error(`${method} failed`);
}

/** Parse a jsonParsed mint account into the facts SolSentry tracks. Pure, unit-tested. */
export function parseMint(acc, epoch) {
  if (!acc || acc.data?.parsed?.type !== "mint") return null;
  if (acc.owner !== TOKEN_PROGRAM && acc.owner !== TOKEN_2022_PROGRAM) return null;
  const info = acc.data.parsed.info;
  const ext = Array.isArray(info.extensions) ? info.extensions : [];
  const has = (n) => ext.find((e) => e?.extension === n);
  let feeBps = 0, pendingFee = null;
  const fee = has("transferFeeConfig")?.state;
  if (fee) {
    const newer = { bps: Number(fee.newerTransferFee?.transferFeeBasisPoints) || 0, epoch: Number(fee.newerTransferFee?.epoch) };
    const older = Number(fee.olderTransferFee?.transferFeeBasisPoints) || 0;
    if (Number.isFinite(epoch) && newer.epoch > epoch) { feeBps = older; if (newer.bps !== older) pendingFee = newer; }
    else feeBps = newer.bps;
  }
  const powers = [];
  if (has("permanentDelegate")?.state?.delegate) powers.push("permanentDelegate");
  if (has("pausableConfig")) powers.push("pausable");
  if (has("nonTransferable")) powers.push("nonTransferable");
  if (has("transferHook")?.state?.programId) powers.push("transferHook");
  if (has("defaultAccountState")?.state?.accountState === "frozen") powers.push("defaultFrozen");
  return {
    program: acc.owner === TOKEN_PROGRAM ? "spl-token" : "spl-token-2022",
    mintAuthority: info.mintAuthority || null,
    freezeAuthority: info.freezeAuthority || null,
    supply: Number(info.supply) / 10 ** (Number(info.decimals) || 0),
    decimals: Number(info.decimals) || 0,
    feeBps, pendingFee, powers: powers.sort(),
    paused: has("pausableConfig")?.state?.paused === true,
  };
}

export async function getMints(mints) {
  const out = {};
  const epoch = Number((await rpc("getEpochInfo", []).catch(() => null))?.epoch);
  for (let i = 0; i < mints.length; i += 100) {
    const chunk = mints.slice(i, i + 100);
    const r = await rpc("getMultipleAccounts", [chunk, { encoding: "jsonParsed" }]);
    chunk.forEach((m, k) => { out[m] = parseMint(r?.value?.[k], epoch); });
  }
  return { mints: out, epoch: Number.isFinite(epoch) ? epoch : null };
}

/** All SPL + Token-2022 accounts of a wallet, with frozen state. */
export async function getWalletTokenAccounts(owner) {
  const all = [];
  for (const programId of [TOKEN_PROGRAM, TOKEN_2022_PROGRAM]) {
    const r = await rpc("getTokenAccountsByOwner", [owner, { programId }, { encoding: "jsonParsed" }]);
    for (const a of r?.value || []) {
      const info = a.account?.data?.parsed?.info;
      if (!info) continue;
      const amount = Number(info.tokenAmount?.uiAmount) || 0;
      if (amount <= 0) continue;
      all.push({ account: a.pubkey, mint: info.mint, amount, frozen: info.state === "frozen" });
    }
  }
  return all;
}

/** Classify an address: "mint" | "wallet" | "other" | null (not found). */
export async function classifyAddress(addr) {
  const r = await rpc("getAccountInfo", [addr, { encoding: "jsonParsed" }]);
  const v = r?.value;
  if (!v) return null;
  if (v.data?.parsed?.type === "mint") return "mint";
  if (v.owner === "11111111111111111111111111111111" && !v.executable) return "wallet";
  return "other";
}

export const isBase58Address = (s) => typeof s === "string" && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
