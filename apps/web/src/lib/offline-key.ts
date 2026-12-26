import { createHash } from 'node:crypto';

/** SHA-256 of the user id: lets the phone tell accounts apart without keeping the raw id. */
export const offlineUserKey = (userId: string) => createHash('sha256').update(userId).digest('hex');
