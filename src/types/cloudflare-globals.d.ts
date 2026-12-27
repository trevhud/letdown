import type {
  Ai as CFAi,
  D1Database as CFD1Database,
  R2Bucket as CFR2Bucket,
  Fetcher as CFFetcher,
  ScheduledController as CFScheduledController,
  ExecutionContext as CFExecutionContext,
} from '@cloudflare/workers-types';

declare global {
  type Ai = CFAi;
  type D1Database = CFD1Database;
  type R2Bucket = CFR2Bucket;
  type Fetcher = CFFetcher;
  type ScheduledController = CFScheduledController;
  type ExecutionContext = CFExecutionContext;
}

export {};
