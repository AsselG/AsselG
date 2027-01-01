import { randomBytes } from 'node:crypto';

/** An unguessable text for links and identifiers. */
export const newToken = (bytes = 16) => randomBytes(bytes).toString('base64url');
