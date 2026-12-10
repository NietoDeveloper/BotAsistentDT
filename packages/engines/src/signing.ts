import { createHmac } from 'node:crypto';

/** hex(HMAC_SHA256(secret, timestamp + "." + body)) — idéntico a engines/python/security.py */
export const sign = (secret: string, timestamp: string, body: string): string =>
  createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
