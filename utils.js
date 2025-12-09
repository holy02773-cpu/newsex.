function padLeft(str, length) {
  return str.toString().padStart(length, '0');
}

function base58ToHexAddress(base58) {
  const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  const map = {};
  for (let i = 0; i < ALPHABET.length; i += 1) {
    map[ALPHABET[i]] = i;
  }

  let num = BigInt(0);
  for (let i = 0; i < base58.length; i += 1) {
    const char = base58[i];
    if (!(char in map)) throw new Error(`Invalid Base58 character: ${char}`);
    num = num * 58n + BigInt(map[char]);
  }

  let hex = num.toString(16);
  if (hex.length % 2) hex = `0${hex}`;

  let bytes = Uint8Array.from(hex.match(/.{2}/g).map((b) => parseInt(b, 16)));
  let leadingOnes = 0;
  while (base58[leadingOnes] === '1') leadingOnes += 1;

  if (leadingOnes > 0) {
    const zeros = new Uint8Array(leadingOnes).fill(0);
    const combined = new Uint8Array(zeros.length + bytes.length);
    combined.set(zeros);
    combined.set(bytes, zeros.length);
    bytes = combined;
  }

  if (bytes.length !== 25) {
    throw new Error('Invalid address length');
  }

  const payload = bytes.slice(0, 21);
  return [...payload].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function encodeAddressParam(base58Address) {
  const hex = base58ToHexAddress(base58Address).replace(/^0x/, '');
  return hex.padStart(64, '0');
}

window.padLeft = padLeft;
window.base58ToHexAddress = base58ToHexAddress;
window.encodeAddressParam = encodeAddressParam;

