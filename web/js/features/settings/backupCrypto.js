/* Version 1 of the portable Daybook backup envelope. The passphrase stays in this browser. */
export const FORMAT = 'daybook.encrypted-backup';
const ITERATIONS = 600000;
const utf8 = new TextEncoder();
const context = utf8.encode('daybook.encrypted-backup/1/PBKDF2-SHA256/600000/AES-256-GCM/128');

function encode(bytes) {
  const parts = [];
  for (let i = 0; i < bytes.length; i += 32768) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + 32768)));
  }
  return btoa(parts.join(''));
}

function decode(value, length) {
  if (typeof value !== 'string' || (length && value.length !== 4 * Math.ceil(length / 3))) {
    throw new Error('Invalid encoded data');
  }
  const bytes = Uint8Array.from(atob(value), c => c.charCodeAt(0));
  if (length && bytes.length !== length) throw new Error('Invalid parameter length');
  return bytes;
}

async function derive(passphrase, salt, usage) {
  const material = await crypto.subtle.importKey('raw', utf8.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2', hash:'SHA-256', iterations:ITERATIONS, salt}, material,
    {name:'AES-GCM', length:256}, false, [usage]);
}

export async function encryptBackup(data, passphrase) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await derive(passphrase, salt, 'encrypt');
  const bytes = utf8.encode(JSON.stringify(data));
  try {
    const ciphertext = await crypto.subtle.encrypt({name:'AES-GCM', iv, additionalData:context, tagLength:128}, key, bytes);
    return {format:FORMAT, version:1, kdf:'PBKDF2-SHA256', iterations:ITERATIONS, salt:encode(salt),
            cipher:'AES-256-GCM', iv:encode(iv), ciphertext:encode(new Uint8Array(ciphertext))};
  } finally { bytes.fill(0); }
}

export async function decryptBackup(envelope, passphrase) {
  if (envelope?.format !== FORMAT || envelope.version !== 1 || envelope.kdf !== 'PBKDF2-SHA256' ||
      envelope.iterations !== ITERATIONS || envelope.cipher !== 'AES-256-GCM') {
    throw new Error('Unsupported encrypted backup format');
  }
  const salt = decode(envelope.salt, 16), iv = decode(envelope.iv, 12), ciphertext = decode(envelope.ciphertext);
  if (ciphertext.length < 16) throw new Error('Invalid ciphertext');
  const key = await derive(passphrase, salt, 'decrypt');
  const bytes = new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM', iv, additionalData:context, tagLength:128}, key, ciphertext));
  try { return JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(bytes)); }
  finally { bytes.fill(0); }
}
