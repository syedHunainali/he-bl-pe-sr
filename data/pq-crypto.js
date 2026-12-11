import {
  createCipheriv,
  createDecipheriv,
  createPrivateKey,
  createPublicKey,
  decapsulate,
  encapsulate,
  generateKeyPairSync,
  randomBytes
} from 'node:crypto';

const ALGORITHM = 'ML-KEM-768+A256GCM';
const KEM_ALGORITHM = 'ml-kem-768';
const AAD = Buffer.from('mubarak-pansar:pq-envelope:v1');
const privateKeyBase64 = String(process.env.PQ_ENCRYPTION_PRIVATE_KEY_B64 || '').trim();
const nativePqAvailable = typeof generateKeyPairSync === 'function' &&
  typeof encapsulate === 'function' &&
  typeof decapsulate === 'function';

let cachedPrivateKey = null;
let cachedPublicKey = null;

function getPrivateKey() {
  if (cachedPrivateKey) return cachedPrivateKey;
  if (!privateKeyBase64) {
    throw new Error('PQ_ENCRYPTION_PRIVATE_KEY_B64 is not configured');
  }
  cachedPrivateKey = createPrivateKey({
    key: Buffer.from(privateKeyBase64, 'base64'),
    format: 'der',
    type: 'pkcs8'
  });
  if (cachedPrivateKey.asymmetricKeyType !== KEM_ALGORITHM) {
    throw new Error(`Expected ${KEM_ALGORITHM} private key`);
  }
  return cachedPrivateKey;
}

function getPublicKey() {
  if (!cachedPublicKey) cachedPublicKey = createPublicKey(getPrivateKey());
  return cachedPublicKey;
}

export function isPqEncryptionEnabled() {
  if (!nativePqAvailable || !privateKeyBase64) return false;
  try {
    getPrivateKey();
    return true;
  } catch {
    return false;
  }
}

export function assertPqEncryptionReady() {
  const required = String(process.env.PQ_ENCRYPTION_REQUIRED || '').toLowerCase() === 'true';
  if ((required || privateKeyBase64) && !isPqEncryptionEnabled()) {
    throw new Error('PQ encryption requires Node.js 24.7+ and a valid ML-KEM-768 private key');
  }
}

export function getPqEncryptionStatus() {
  return {
    algorithm: ALGORITHM,
    runtimeSupported: nativePqAvailable,
    configured: Boolean(privateKeyBase64),
    enabled: isPqEncryptionEnabled()
  };
}

export function encryptJson(value) {
  if (!isPqEncryptionEnabled()) {
    throw new Error('Post-quantum encryption is not available or configured');
  }

  const { sharedKey, ciphertext: kemCiphertext } = encapsulate(getPublicKey());
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', sharedKey, iv);
  cipher.setAAD(AAD);
  const ciphertext = Buffer.concat([
    cipher.update(Buffer.from(JSON.stringify(value), 'utf8')),
    cipher.final()
  ]);

  return {
    version: 1,
    algorithm: ALGORITHM,
    keyId: String(process.env.PQ_ENCRYPTION_KEY_ID || 'primary').slice(0, 64),
    kemCiphertext: kemCiphertext.toString('base64'),
    iv: iv.toString('base64'),
    authTag: cipher.getAuthTag().toString('base64'),
    ciphertext: ciphertext.toString('base64')
  };
}

export function decryptJson(envelope) {
  if (!isPqEncryptionEnabled()) {
    throw new Error('Post-quantum encryption is not available or configured');
  }
  if (!envelope || envelope.algorithm !== ALGORITHM || envelope.version !== 1) {
    throw new Error('Unsupported post-quantum envelope');
  }

  const sharedKey = decapsulate(
    getPrivateKey(),
    Buffer.from(String(envelope.kemCiphertext || ''), 'base64')
  );
  const decipher = createDecipheriv(
    'aes-256-gcm',
    sharedKey,
    Buffer.from(String(envelope.iv || ''), 'base64')
  );
  decipher.setAAD(AAD);
  decipher.setAuthTag(Buffer.from(String(envelope.authTag || ''), 'base64'));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(String(envelope.ciphertext || ''), 'base64')),
    decipher.final()
  ]);
  return JSON.parse(plaintext.toString('utf8'));
}
