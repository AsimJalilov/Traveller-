import { describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@travelapp/db';
import { purgeFareMonthSamples } from './fare-samples';

describe('fare-month-samples-purge', () => {
  it('deletes samples captured before 400 days ago (UTC day)', async () => {
    const deleteMany = vi.fn().mockResolvedValue({ count: 3 });
    const db = { fareMonthSample: { deleteMany } } as unknown as PrismaClient;
    const r = await purgeFareMonthSamples(db, new Date('2026-12-28T05:00:00Z'));
    expect(r).toEqual({ deleted: 3 });
    expect(deleteMany).toHaveBeenCalledWith({
      where: { capturedOn: { lt: new Date('2025-11-23T00:00:00Z') } },
    });
  });
});
