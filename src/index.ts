import { DynamicStructuredTool } from "@langchain/core/tools";
import { z } from "zod";
import {
  CHAIN_RULES,
  detectAddressPoisoning,
  validateWalletAddress,
} from "./validator.js";

export {
  CHAIN_RULES,
  detectAddressPoisoning,
  validateWalletAddress,
  type ChainRule,
  type ValidationResult,
} from "./validator.js";

/**
 * LangChain tool validating wallet syntax, deterministic cryptographic checksums,
 * mandatory custodial memos/tags, and address-poisoning lookalikes across 12 blockchains.
 */
export class AllSwapAddressValidatorTool extends DynamicStructuredTool {
  constructor() {
    super({
      name: "allswap_validate_crypto_address",
      description:
        "Validate a cryptocurrency wallet address, deterministic checksum (Base58Check, Bech32/Bech32m, CRC16-XModem), mandatory memo/destination tag, and address-poisoning risk across EVM, BTC, SOL, XRP, XLM, ATOM, TON, TRX, SUI, APT, HBAR, and EOS.",
      schema: z.object({
        chain: z
          .string()
          .describe(
            "Blockchain family ticker: EVM, BTC, SOL, XRP, XLM, ATOM, TON, TRX, SUI, APT, HBAR, or EOS",
          ),
        address: z.string().describe("Wallet destination address to verify"),
        memo: z
          .string()
          .optional()
          .describe("Optional or mandatory destination tag / memo / comment"),
        trustedAddress: z
          .string()
          .optional()
          .describe(
            "Optional known-good baseline address to check for lookalike address poisoning",
          ),
      }),
      func: async ({ chain, address, memo, trustedAddress }) => {
        const result = validateWalletAddress(
          chain,
          address,
          memo ?? "",
          trustedAddress ?? "",
        );
        return JSON.stringify(result);
      },
    });
  }
}

/**
 * LangChain tool querying live cross-chain assets supported on AllSwap (/api/v2/assets).
 */
export class AllSwapAssetCatalogTool extends DynamicStructuredTool {
  private readonly baseUrl: string;

  constructor(options?: { baseUrl?: string }) {
    super({
      name: "allswap_lookup_supported_assets",
      description:
        "Query live non-custodial cross-chain assets listed on AllSwap (GET /api/v2/assets), optionally filtered by token symbol or CAIP-2 chainId.",
      schema: z.object({
        symbol: z
          .string()
          .optional()
          .describe("Optional asset ticker filter (e.g. BTC, ETH, MON, wstETH)"),
        chainId: z
          .string()
          .optional()
          .describe("Optional CAIP-2 chain filter (e.g. eip155:1, eip155:143, solana)"),
        limit: z
          .number()
          .int()
          .min(1)
          .max(50)
          .optional()
          .describe("Maximum number of matching assets to return (default 15)"),
      }),
      func: async ({ symbol, chainId, limit }) => {
        const url = `${this.baseUrl}/api/v2/assets`;
        const resp = await fetch(url, {
          headers: { Accept: "application/json" },
        });
        if (!resp.ok) {
          return JSON.stringify({
            ok: false,
            status: resp.status,
            error: `AllSwap API returned HTTP ${resp.status}`,
          });
        }
        const raw = (await resp.json()) as
          | Array<Record<string, unknown>>
          | { assets?: Array<Record<string, unknown>>; data?: Array<Record<string, unknown>> };
        const items = Array.isArray(raw)
          ? raw
          : raw.assets ?? raw.data ?? [];

        const symQ = symbol?.trim().toLowerCase() ?? "";
        const chainQ = chainId?.trim().toLowerCase() ?? "";
        const filtered = items.filter((item) => {
          const itemSym = String(item.symbol ?? "").toLowerCase();
          const itemChain = String(item.chainId ?? "").toLowerCase();
          if (symQ && !itemSym.includes(symQ)) return false;
          if (chainQ && !itemChain.includes(chainQ)) return false;
          return true;
        });

        const maxItems = limit ?? 15;
        return JSON.stringify({
          ok: true,
          totalCatalogCount: items.length,
          matchedCount: filtered.length,
          assets: filtered.slice(0, maxItems),
        });
      },
    });
    this.baseUrl = (options?.baseUrl ?? "https://allswap.io").replace(/\/+$/, "");
  }
}

export function createAllSwapToolkit(options?: { baseUrl?: string }) {
  return [
    new AllSwapAddressValidatorTool(),
    new AllSwapAssetCatalogTool(options),
  ];
}
