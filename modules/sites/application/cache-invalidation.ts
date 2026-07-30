import { revalidateTag } from 'next/cache';
import { z } from 'zod';
import type { OutboxJobHandler } from '@/platform/jobs';

const payloadSchema = z
  .object({
    versionId: z.uuid().optional(),
    reason: z
      .enum(['publication', 'route', 'domain', 'status'])
      .optional(),
  })
  .strict();

export function createSiteCacheInvalidationHandler(): OutboxJobHandler {
  return async (job) => {
    if (
      job.type !== 'sites.publication.invalidate' ||
      job.schemaVersion !== 1 ||
      job.aggregateType !== 'site' ||
      !z.uuid().safeParse(job.aggregateId).success
    ) {
      return {
        outcome: 'failed',
        errorCode: 'site_cache_job_invalid',
        retryable: false,
      };
    }
    const parsed = payloadSchema.safeParse(job.payload);
    if (!parsed.success) {
      return {
        outcome: 'failed',
        errorCode: 'site_cache_payload_invalid',
        retryable: false,
      };
    }
    revalidateTag('sites-public-resolution', 'max');
    revalidateTag(`site:${job.aggregateId}`, 'max');
    return { outcome: 'succeeded' };
  };
}
