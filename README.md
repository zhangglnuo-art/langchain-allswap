# langchain-allswap

LangChain (`@langchain/core`) tools for pre-flight cryptocurrency wallet validation and live cross-chain asset catalog lookup via [AllSwap Docs](https://allswap.io/docs) and [AllSwap Address Validator](https://allswap.io/tools/address-validator).

## Tools Included

- **`AllSwapAddressValidatorTool`** (`allswap_validate_crypto_address`): Zero-network local verification across **12 core blockchain families** (`EVM`, `BTC`, `SOL`, `XRP`, `XLM`, `ATOM`, `TON`, `TRX`, `SUI`, `APT`, `HBAR`, `EOS`), covering deterministic Base58Check (`BTC`, `TRX`, `XRP`), Bech32/Bech32m (`BTC`, `ATOM`), CRC16-XModem (`XLM`, `TON`), mandatory custodial destination tags/memos (`XRP`, `XLM`, `ATOM`, `TON`, `HBAR`, `EOS`), and lookalike address-poisoning detection.
- **`AllSwapAssetCatalogTool`** (`allswap_lookup_supported_assets`): Queries live cross-chain assets from `GET https://allswap.io/api/v2/assets`, filterable by `symbol` and CAIP-2 `chainId`.

## Installation

```bash
npm install langchain-allswap @langchain/core zod
```

## Usage

```ts
import {
  AllSwapAddressValidatorTool,
  AllSwapAssetCatalogTool,
  createAllSwapToolkit,
} from "langchain-allswap";

const validator = new AllSwapAddressValidatorTool();
const res = await validator.invoke({
  chain: "XRP",
  address: "rHb9CJAWyB4rj91VRWn96DkukG4bwdtyTh",
  memo: "104729",
});
console.log(JSON.parse(res));

const catalog = new AllSwapAssetCatalogTool();
const assets = await catalog.invoke({ symbol: "BTC", limit: 5 });
console.log(JSON.parse(assets));

// Or pass all tools directly to a LangChain agent:
const tools = createAllSwapToolkit();
```
