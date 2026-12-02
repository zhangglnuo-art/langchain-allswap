import assert from "node:assert/strict";
import test from "node:test";
import {
  AllSwapAddressValidatorTool,
  AllSwapAssetCatalogTool,
  CHAIN_RULES,
  createAllSwapToolkit,
  detectAddressPoisoning,
  validateWalletAddress,
} from "../dist/index.js";

test("supports 12 core blockchain families", () => {
  assert.equal(Object.keys(CHAIN_RULES).length, 12);
});

test("AllSwapAddressValidatorTool verifies checksums, memos, and poisoning", async () => {
  const tool = new AllSwapAddressValidatorTool();

  const btcOk = JSON.parse(
    await tool.invoke({
      chain: "BTC",
      address: "bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0",
    }),
  );
  assert.equal(btcOk.valid, true);

  const btcBad = JSON.parse(
    await tool.invoke({
      chain: "BTC",
      address: "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNb",
    }),
  );
  assert.equal(btcBad.valid, false);
  assert.equal(btcBad.code, "INVALID_CHECKSUM");

  const trxOk = JSON.parse(
    await tool.invoke({
      chain: "TRX",
      address: "TNPeeaaFB7K9cmo4uQpcU32zGK8G1NYqeL",
    }),
  );
  assert.equal(trxOk.valid, true);

  const xrpNoMemo = JSON.parse(
    await tool.invoke({
      chain: "XRP",
      address: "rHb9CJAWyB4rj91VRWn96DkukG4bwdtyTh",
    }),
  );
  assert.equal(xrpNoMemo.code, "MISSING_MANDATORY_MEMO");

  const xlmOk = JSON.parse(
    await tool.invoke({
      chain: "XLM",
      address: "GA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVSGZ",
      memo: "order-7",
    }),
  );
  assert.equal(xlmOk.valid, true);

  const tonOk = JSON.parse(
    await tool.invoke({
      chain: "TON",
      address: "EQDtFpEwcFAEcRe5mLVh2N6C0x-_hJEM7W61_JLnSF74p4q2",
      memo: "inv-2",
    }),
  );
  assert.equal(tonOk.valid, true);

  const trusted = "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045";
  const poisoned = "0xd8dA611111111111111111111111111111116045";
  assert.equal(detectAddressPoisoning(poisoned, trusted), true);
  const poisonRes = validateWalletAddress("EVM", poisoned, "", trusted);
  assert.equal(poisonRes.code, "ADDRESS_POISONING_ALERT");
});

test("AllSwapAssetCatalogTool queries live https://allswap.io/api/v2/assets", async () => {
  const tool = new AllSwapAssetCatalogTool();
  const raw = await tool.invoke({ symbol: "BTC", limit: 5 });
  const parsed = JSON.parse(raw);
  assert.equal(parsed.ok, true);
  assert.ok(parsed.totalCatalogCount > 100);
  assert.ok(parsed.assets.length >= 1);
  assert.equal(createAllSwapToolkit().length, 2);
});
