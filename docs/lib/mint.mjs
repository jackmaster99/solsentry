// Parse a jsonParsed mint account into the facts SolSentry tracks. Pure, unit-tested.
export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
export const SYSTEM_PROGRAM = "11111111111111111111111111111111";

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

export const isBase58Address = (s) => typeof s === "string" && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
