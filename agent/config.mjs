// SolSentry agent config. Detector rules live in docs/lib so the in-browser check uses the same ones.
export { RULES, STABLES } from "../docs/lib/rules.mjs";
export { TOKEN_PROGRAM, TOKEN_2022_PROGRAM, SYSTEM_PROGRAM } from "../docs/lib/mint.mjs";

export const LIMITS = {
  maxTokens: 45,
  maxWallets: 6,
  positionsPerWallet: 8,        // top holdings by USD value that become watched positions
  minPositionUsd: 5,
  scoutPerDay: 6,               // fresh launchpad graduates auto-watched per day (demo cohort)
  scoutTtlHours: 72,
  userTokenTtlDays: 10,
  llmCallsPerRun: 8,
  alertsKept: 300,
  runsKept: 300,
};

export const SITE_URL = "https://jackmaster99.github.io/solsentry/";
export const REPO_URL = "https://github.com/jackmaster99/solsentry";
