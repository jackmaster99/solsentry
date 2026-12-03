/** Public, keyless links used as citations (the Pro API URL needs a key, so we cite the endpoint + a public page). */
export const cite = {
  tokenInfo: (mint) => ({ endpoint: "GET /onchain/networks/solana/tokens/{address}/info", doc: "https://docs.coingecko.com/reference/token-info-contract-address", page: `https://www.geckoterminal.com/solana/tokens/${mint}` }),
  tokensMulti: (mint) => ({ endpoint: "GET /onchain/networks/solana/tokens/multi/{addresses}", doc: "https://docs.coingecko.com/reference/tokens-data-contract-addresses", page: `https://www.geckoterminal.com/solana/tokens/${mint}` }),
  pools: (pool) => ({ endpoint: "GET /onchain/networks/solana/tokens/{address}/pools", doc: "https://docs.coingecko.com/reference/top-pools-contract-address", page: `https://www.geckoterminal.com/solana/pools/${pool}` }),
  megafilter: () => ({ endpoint: "GET /onchain/pools/megafilter", doc: "https://docs.coingecko.com/reference/pools-megafilter" }),
  mint: (mint) => ({ endpoint: "Solana RPC getMultipleAccounts (jsonParsed mint)", doc: "https://solana.com/docs/rpc/http/getmultipleaccounts", page: `https://solscan.io/token/${mint}` }),
  account: (acc) => ({ endpoint: "Solana RPC getTokenAccountsByOwner", doc: "https://solana.com/docs/rpc/http/gettokenaccountsbyowner", page: `https://solscan.io/account/${acc}` }),
};
