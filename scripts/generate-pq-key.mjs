import { generateKeyPairSync } from 'node:crypto';

try {
  const { privateKey } = generateKeyPairSync('ml-kem-768');
  const privateKeyBase64 = privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64');
  console.log('Add this server-only value to your production environment:');
  console.log(`PQ_ENCRYPTION_PRIVATE_KEY_B64=${privateKeyBase64}`);
  console.log('Keep this value secret. Changing it makes previously encrypted records unreadable.');
} catch (error) {
  console.error(`ML-KEM-768 is unavailable in this Node.js runtime: ${error.message}`);
  process.exitCode = 1;
}
