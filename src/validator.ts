import { createHash } from "node:crypto";

export const BASE58_ALPHABET =
  "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
export const XRP_ALPHABET =
  "rpshnaf39wBUDNEGHJKLM4PQRST7VWXYZ2bcdeCg65jkm8oFqi1tuvAxyz";
export const BECH32_CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
export const BASE32_STD = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export interface ChainRule {
  name: string;
  pattern: RegExp;
  requiresMemo: boolean;
  memoName: string;
  memoPattern: RegExp | null;
}

export const CHAIN_RULES: Record<string, ChainRule> = {
  EVM: {
    name: "Ethereum / Arbitrum / Base / Optimism / Polygon / BNB (EVM)",
    pattern: /^0x[a-fA-F0-9]{40}$/,
    requiresMemo: false,
    memoName: "None",
    memoPattern: null,
  },
  BTC: {
    name: "Bitcoin (Legacy Base58Check / SegWit Bech32 / Taproot Bech32m)",
    pattern:
      /^(1[a-km-zA-HJ-NP-Z1-9]{25,34}|3[a-km-zA-HJ-NP-Z1-9]{25,34}|bc1[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{25,87})$/,
    requiresMemo: false,
    memoName: "None",
    memoPattern: null,
  },
  SOL: {
    name: "Solana (Ed25519 Base58)",
    pattern: /^[1-9A-HJ-NP-Za-km-z]{32,44}$/,
    requiresMemo: false,
    memoName: "SPL Memo (Optional)",
    memoPattern: null,
  },
  XRP: {
    name: "XRP Ledger (XRPL Base58Check)",
    pattern:
      /^r[rpshnaf39wBUDNEGHJKLM4PQRST7VWXYZ2bcdeCg65jkm8oFqi1tuvAxyz]{24,34}$/,
    requiresMemo: true,
    memoName: "Destination Tag (32-bit uint)",
    memoPattern: /^[0-9]{1,10}$/,
  },
  XLM: {
    name: "Stellar Lumens (StrKey CRC16-XModem)",
    pattern: /^G[A-Z2-7]{55}$/,
    requiresMemo: true,
    memoName: "Stellar Memo (up to 28 bytes)",
    memoPattern: /^.{1,28}$/s,
  },
  ATOM: {
    name: "Cosmos Hub (Bech32)",
    pattern: /^cosmos1[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{38}$/,
    requiresMemo: true,
    memoName: "Cosmos Memo",
    memoPattern: /^.{1,256}$/s,
  },
  TON: {
    name: "The Open Network (TON CRC16-XModem / Raw)",
    pattern: /^((EQ|UQ)[A-Za-z0-9_-]{46}|(0|-1):[a-fA-F0-9]{64})$/,
    requiresMemo: true,
    memoName: "TON Comment / Memo Tag",
    memoPattern: /^.{1,120}$/s,
  },
  TRX: {
    name: "TRON (TVM Base58Check)",
    pattern: /^T[1-9A-HJ-NP-Za-km-z]{33}$/,
    requiresMemo: false,
    memoName: "None",
    memoPattern: null,
  },
  SUI: {
    name: "Sui Network",
    pattern: /^0x[a-fA-F0-9]{64}$/,
    requiresMemo: false,
    memoName: "None",
    memoPattern: null,
  },
  APT: {
    name: "Aptos Network",
    pattern: /^0x[a-fA-F0-9]{1,64}$/,
    requiresMemo: false,
    memoName: "None",
    memoPattern: null,
  },
  HBAR: {
    name: "Hedera Hashgraph",
    pattern: /^0\.0\.[1-9][0-9]{0,9}$/,
    requiresMemo: true,
    memoName: "Hedera Memo (up to 100 bytes)",
    memoPattern: /^.{1,100}$/s,
  },
  EOS: {
    name: "EOSIO / Vaulta",
    pattern: /^[a-z1-5.]{1,12}$/,
    requiresMemo: true,
    memoName: "EOS Memo",
    memoPattern: /^.{1,256}$/s,
  },
};

export interface ValidationResult {
  valid: boolean;
  code: string;
  chain: string;
  message: string;
}

export function verifyBase58Check(
  address: string,
  alphabet: string = BASE58_ALPHABET,
): boolean {
  const bytes: number[] = [0];
  for (let i = 0; i < address.length; i++) {
    const pos = alphabet.indexOf(address[i]);
    if (pos === -1) return false;
    let carry = pos;
    for (let j = 0; j < bytes.length; j++) {
      carry += bytes[j] * 58;
      bytes[j] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  const zeroChar = alphabet[0];
  for (let i = 0; i < address.length && address[i] === zeroChar; i++) {
    bytes.push(0);
  }
  const decoded = Uint8Array.from(bytes.reverse());
  if (decoded.length < 5) return false;
  const payload = decoded.subarray(0, decoded.length - 4);
  const checksum = decoded.subarray(decoded.length - 4);
  const h1 = createHash("sha256").update(payload).digest();
  const h2 = createHash("sha256").update(h1).digest();
  return (
    h2[0] === checksum[0] &&
    h2[1] === checksum[1] &&
    h2[2] === checksum[2] &&
    h2[3] === checksum[3]
  );
}

function bech32Polymod(values: number[]): number {
  const gen = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let chk = 1;
  for (const v of values) {
    const b = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) {
      if ((b >>> i) & 1) chk ^= gen[i];
    }
  }
  return chk >>> 0;
}

export function verifyBech32(
  address: string,
  expectedHrp = "",
  hasWitnessVer = true,
): boolean {
  const lower = address.toLowerCase();
  const upper = address.toUpperCase();
  if (address !== lower && address !== upper) return false;
  const pos = lower.lastIndexOf("1");
  if (pos < 1 || pos + 7 > lower.length || lower.length > 90) return false;
  const hrp = lower.slice(0, pos);
  if (expectedHrp && hrp !== expectedHrp) return false;

  const values: number[] = [];
  for (let i = 0; i < hrp.length; i++) values.push(hrp.charCodeAt(i) >> 5);
  values.push(0);
  for (let i = 0; i < hrp.length; i++) values.push(hrp.charCodeAt(i) & 31);

  const data: number[] = [];
  for (let i = pos + 1; i < lower.length; i++) {
    const idx = BECH32_CHARSET.indexOf(lower[i]);
    if (idx === -1) return false;
    data.push(idx);
    values.push(idx);
  }
  const polymod = bech32Polymod(values);
  if (!hasWitnessVer) return polymod === 1;
  if (data[0] === 0) return polymod === 1;
  if (data[0] >= 1 && data[0] <= 16) return polymod === 0x2bc830a3;
  return false;
}

export function crc16XModem(raw: Uint8Array): number {
  let crc = 0x0000;
  for (const byte of raw) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc;
}

export function verifyStellarStrKey(address: string): boolean {
  if (address.length !== 56 || address[0] !== "G") return false;
  const raw: number[] = [];
  let bits = 0;
  let val = 0;
  for (const ch of address) {
    const idx = BASE32_STD.indexOf(ch);
    if (idx === -1) return false;
    val = (val << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      raw.push((val >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  if (raw.length !== 35) return false;
  const expected = raw[33] | (raw[34] << 8);
  return crc16XModem(Uint8Array.from(raw.slice(0, 33))) === expected;
}

export function verifyTonFriendly(address: string): boolean {
  if (address.length !== 48) return false;
  const b64 = address.replace(/-/g, "+").replace(/_/g, "/");
  const raw = Buffer.from(b64, "base64");
  if (raw.length !== 36) return false;
  const expected = (raw[34] << 8) | raw[35];
  return crc16XModem(raw.subarray(0, 34)) === expected;
}

export function detectAddressPoisoning(
  candidate: string,
  trusted: string,
): boolean {
  const a = candidate.trim().toLowerCase();
  const b = trusted.trim().toLowerCase();
  if (!a || !b || a === b) return false;
  if (a.length >= 12 && b.length >= 12) {
    return a.slice(0, 5) === b.slice(0, 5) && a.slice(-4) === b.slice(-4);
  }
  if (a.length >= 7 && b.length >= 7) {
    return a.slice(0, 4) === b.slice(0, 4) && a.slice(-2) === b.slice(-2);
  }
  return false;
}

export function validateWalletAddress(
  chain: string,
  address: string,
  memo = "",
  trustedAddress = "",
): ValidationResult {
  const code = chain.trim().toUpperCase();
  const rule = CHAIN_RULES[code];
  if (!rule) {
    return {
      valid: false,
      code: "UNSUPPORTED_CHAIN",
      chain: code,
      message: `Unsupported blockchain ticker: ${code}`,
    };
  }

  const cleanAddr = address.trim();
  const cleanMemo = memo.trim();

  if (!cleanAddr || !rule.pattern.test(cleanAddr)) {
    return {
      valid: false,
      code: "INVALID_ADDRESS_SYNTAX",
      chain: code,
      message: `Invalid ${rule.name} wallet address syntax.`,
    };
  }

  if (code === "BTC") {
    const ok =
      cleanAddr.startsWith("1") || cleanAddr.startsWith("3")
        ? verifyBase58Check(cleanAddr, BASE58_ALPHABET)
        : verifyBech32(cleanAddr, "bc", true);
    if (!ok) {
      return {
        valid: false,
        code: "INVALID_CHECKSUM",
        chain: code,
        message: "Bitcoin Base58Check / Bech32(m) checksum failed.",
      };
    }
  } else if (code === "TRX" && !verifyBase58Check(cleanAddr, BASE58_ALPHABET)) {
    return {
      valid: false,
      code: "INVALID_CHECKSUM",
      chain: code,
      message: "TRON Base58Check checksum failed.",
    };
  } else if (code === "XRP" && !verifyBase58Check(cleanAddr, XRP_ALPHABET)) {
    return {
      valid: false,
      code: "INVALID_CHECKSUM",
      chain: code,
      message: "XRP Ledger Base58Check checksum failed.",
    };
  } else if (code === "XLM" && !verifyStellarStrKey(cleanAddr)) {
    return {
      valid: false,
      code: "INVALID_CHECKSUM",
      chain: code,
      message: "Stellar StrKey CRC16-XModem checksum failed.",
    };
  } else if (code === "ATOM" && !verifyBech32(cleanAddr, "cosmos", false)) {
    return {
      valid: false,
      code: "INVALID_CHECKSUM",
      chain: code,
      message: "Cosmos Bech32 checksum failed.",
    };
  } else if (
    code === "TON" &&
    (cleanAddr.startsWith("EQ") || cleanAddr.startsWith("UQ")) &&
    !verifyTonFriendly(cleanAddr)
  ) {
    return {
      valid: false,
      code: "INVALID_CHECKSUM",
      chain: code,
      message: "TON Base64url CRC16-XModem checksum failed.",
    };
  }

  if (rule.requiresMemo) {
    if (!cleanMemo) {
      return {
        valid: false,
        code: "MISSING_MANDATORY_MEMO",
        chain: code,
        message: `${code} custodial transfers require a mandatory ${rule.memoName}.`,
      };
    }
    if (rule.memoPattern && !rule.memoPattern.test(cleanMemo)) {
      return {
        valid: false,
        code: "INVALID_MEMO_FORMAT",
        chain: code,
        message: `Invalid ${rule.memoName} format for ${code}.`,
      };
    }
  }

  const cleanTrusted = trustedAddress.trim();
  if (cleanTrusted && detectAddressPoisoning(cleanAddr, cleanTrusted)) {
    return {
      valid: false,
      code: "ADDRESS_POISONING_ALERT",
      chain: code,
      message:
        "Candidate shares prefix/suffix with trusted address while differing in interior bytes.",
    };
  }

  return {
    valid: true,
    code: "VALID_VERIFIED",
    chain: code,
    message: `Verified valid ${rule.name} destination.`,
  };
}
