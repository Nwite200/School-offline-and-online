import type { SessionClaims } from '@school/shared';

export interface Env {
  DB: D1Database;
  ASSETS_BUCKET?: R2Bucket;
  PUBLIC_CACHE?: KVNamespace;
  SYNC_QUEUE?: Queue;
  JWT_SECRET?: string;
  ENVIRONMENT?: string;
  APP_DOMAIN?: string;
}

export interface AppVariables {
  session: SessionClaims;
}
