import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInMemorySheetsAdapter } from '../../src/sheets/inMemoryAdapter.js';
import { applyKonfigureraClubPin } from '../../src/sheets/konfigurera.js';
import { createClubPinCache } from '../../src/clubUnlock/pinCache.js';
import { KONFIGURERA_HEADERS } from '../../src/sheets/constants.js';

describe('club PIN date cache', () => {
  it('does not re-read Sheets while the club date is unchanged', async () => {
    const adapter = createInMemorySheetsAdapter();
    adapter._seedKonfigurera({
      headers: KONFIGURERA_HEADERS,
      rows: [{ key: 'pin', value: 'day-one' }],
    });
    const config = { clubPin: 'from-env' };
    await applyKonfigureraClubPin(config, adapter);

    let reads = 0;
    const originalList = adapter.listKonfigureraRows.bind(adapter);
    adapter.listKonfigureraRows = async () => {
      reads += 1;
      return originalList();
    };

    let current = new Date('2026-12-19T12:00:00Z');
    const cache = createClubPinCache(config, adapter, { now: () => current });

    cache.maybeRefresh();
    await Promise.resolve();
    assert.equal(reads, 0);
    assert.equal(config.clubPin, 'day-one');
  });

  it('refreshes the cached PIN after the club date changes', async () => {
    const adapter = createInMemorySheetsAdapter();
    adapter._seedKonfigurera({
      headers: KONFIGURERA_HEADERS,
      rows: [{ key: 'pin', value: 'day-one' }],
    });
    const config = { clubPin: 'from-env' };
    await applyKonfigureraClubPin(config, adapter);

    let current = new Date('2026-12-19T12:00:00Z');
    const cache = createClubPinCache(config, adapter, { now: () => current });

    adapter._seedKonfigurera({
      headers: KONFIGURERA_HEADERS,
      rows: [{ key: 'pin', value: 'day-two' }],
    });

    current = new Date('2026-12-20T12:00:00Z');
    await cache.refresh();

    assert.equal(config.clubPin, 'day-two');
    assert.equal(cache.getCachedDate(), '2026-12-20');
  });

  it('keeps the cached PIN when a date refresh cannot read Sheets', async () => {
    const adapter = createInMemorySheetsAdapter();
    adapter._seedKonfigurera({
      headers: KONFIGURERA_HEADERS,
      rows: [{ key: 'pin', value: 'cached-pin' }],
    });
    const config = { clubPin: 'from-env' };
    await applyKonfigureraClubPin(config, adapter);

    adapter.getKonfigureraTabMeta = async () => {
      throw new Error('sheets down');
    };

    let current = new Date('2026-12-19T12:00:00Z');
    const cache = createClubPinCache(config, adapter, { now: () => current });
    current = new Date('2026-12-20T12:00:00Z');

    await assert.rejects(() => cache.refresh());
    assert.equal(config.clubPin, 'cached-pin');
    assert.equal(cache.getCachedDate(), '2026-12-19');
  });
});
