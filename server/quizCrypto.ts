import crypto from 'node:crypto';

export interface SealedQuizAnswer {
  id: string;
  correctIndex: number;
  explanation: string;
}

interface SealedQuizPayload {
  quizId: string;
  uid: string;
  answers: SealedQuizAnswer[];
  issuedAt: number;
}

const EPHEMERAL_FALLBACK = crypto.randomBytes(32);

function getSigningKey(): Buffer {
  const secret = process.env.QUIZ_SIGNING_SECRET || process.env.GEMINI_API_KEY;
  if (secret && secret.trim().length > 0) {
    return crypto.createHash('sha256').update(secret).digest();
  }
  return EPHEMERAL_FALLBACK;
}

export function sealQuizAnswerKey(quizId: string, uid: string, answers: SealedQuizAnswer[]): string {
  const key = getSigningKey();
  const iv = crypto.randomBytes(12);
  const payload: SealedQuizPayload = {
    quizId,
    uid,
    answers,
    issuedAt: Date.now(),
  };

  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(payload), 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return [
    iv.toString('base64url'),
    tag.toString('base64url'),
    encrypted.toString('base64url'),
  ].join('.');
}

export function unsealQuizAnswerKey(token: string, expectedUid: string): SealedQuizPayload {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid quiz answer key token.');
  }

  const [ivB64, tagB64, encB64] = parts;
  const key = getSigningKey();
  const iv = Buffer.from(ivB64, 'base64url');
  const tag = Buffer.from(tagB64, 'base64url');
  const encrypted = Buffer.from(encB64, 'base64url');

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);

  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  const payload = JSON.parse(decrypted) as SealedQuizPayload;

  if (payload.uid !== expectedUid) {
    throw new Error('Unauthorized quiz submission for this user account.');
  }

  return payload;
}
