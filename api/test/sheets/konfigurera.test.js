import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInMemorySheetsAdapter } from '../../src/sheets/inMemoryAdapter.js';
import { applyKonfigureraClubPin } from '../../src/sheets/konfigurera.js';
import {
  CHECKINS_HEADERS,
  KONFIGURERA_HEADERS,
  KONFIGURERA_PIN_KEY,
} from '../../src/sheets/constants.js';

describe('konfigurera club PIN', () => {
  it('creates the tab and seeds pin from env when missing', async () => {
    const adapter = createInMemorySheetsAdapter();
    const config = { clubPin: 'from-env' };

    const pin = await applyKonfigureraClubPin(config, adapter);

    assert.equal(pin, 'from-env');
    assert.equal(config.clubPin, 'from-env');
    const snap = adapter._konfigureraSnapshot();
    assert.deepEqual(snap.headers, KONFIGURERA_HEADERS);
    assert.deepEqual(snap.rows, [{ key: KONFIGURERA_PIN_KEY, value: 'from-env' }]);
  });

  it('uses the sheet pin when present and does not change other rows', async () => {
    const adapter = createInMemorySheetsAdapter();
    adapter._seedKonfigurera({
      headers: KONFIGURERA_HEADERS,
      rows: [
        { key: 'note', value: 'keep-me' },
        { key: 'pin', value: 'from-sheet' },
        { key: 'other', value: 'also-keep' },
      ],
    });
    const config = { clubPin: 'from-env' };

    const pin = await applyKonfigureraClubPin(config, adapter);

    assert.equal(pin, 'from-sheet');
    assert.equal(config.clubPin, 'from-sheet');
    assert.deepEqual(adapter._konfigureraSnapshot().rows, [
      { key: 'note', value: 'keep-me' },
      { key: 'pin', value: 'from-sheet' },
      { key: 'other', value: 'also-keep' },
    ]);
  });

  it('appends pin from env when the key is missing and keeps existing rows', async () => {
    const adapter = createInMemorySheetsAdapter();
    adapter._seedKonfigurera({
      headers: KONFIGURERA_HEADERS,
      rows: [{ key: 'note', value: 'keep-me' }],
    });
    const config = { clubPin: 'from-env' };

    const pin = await applyKonfigureraClubPin(config, adapter);

    assert.equal(pin, 'from-env');
    assert.deepEqual(adapter._konfigureraSnapshot().rows, [
      { key: 'note', value: 'keep-me' },
      { key: 'pin', value: 'from-env' },
    ]);
  });

  it('fills an empty pin cell from env without touching other rows', async () => {
    const adapter = createInMemorySheetsAdapter();
    adapter._seedKonfigurera({
      headers: KONFIGURERA_HEADERS,
      rows: [
        { key: 'note', value: 'keep-me' },
        { key: 'pin', value: '   ' },
      ],
    });
    const config = { clubPin: 'from-env' };

    const pin = await applyKonfigureraClubPin(config, adapter);

    assert.equal(pin, 'from-env');
    assert.deepEqual(adapter._konfigureraSnapshot().rows, [
      { key: 'note', value: 'keep-me' },
      { key: 'pin', value: 'from-env' },
    ]);
  });

  it('leaves a misconfigured tab unchanged and falls back to env', async () => {
    const adapter = createInMemorySheetsAdapter();
    adapter._seedKonfigurera({
      headers: ['wrong'],
      rows: [{ key: 'pin', value: 'from-sheet' }],
    });
    const config = { clubPin: 'from-env' };

    const pin = await applyKonfigureraClubPin(config, adapter);

    assert.equal(pin, 'from-env');
    assert.equal(config.clubPin, 'from-env');
    assert.deepEqual(adapter._konfigureraSnapshot(), {
      title: 'konfigurera',
      headers: ['wrong'],
      rows: [{ key: 'pin', value: 'from-sheet' }],
    });
  });

  it('does not delete members or check-in tabs while ensuring konfigurera', async () => {
    const adapter = createInMemorySheetsAdapter();
    await adapter.createMembersTab([
      'memberId',
      'firstName',
      'lastName',
      'optOutRanking',
      'createdAt',
    ]);
    await adapter.appendMemberRow({
      memberId: 'm1',
      firstName: 'Anna',
      lastName: 'Test',
      optOutRanking: false,
      createdAt: '2026-01-01 10:00:00',
    });
    await adapter.createCheckinsTab(2026, CHECKINS_HEADERS);
    await adapter.appendCheckinRow(2026, {
      memberId: 'm1',
      date: '2026-05-21',
      displayName: 'Anna Test',
    });

    await applyKonfigureraClubPin({ clubPin: 'from-env' }, adapter);

    assert.equal(adapter._snapshot().rows.length, 1);
    assert.equal(adapter._snapshot().rows[0].memberId, 'm1');
    assert.equal(adapter._checkinsSnapshot(2026).rows.length, 1);
    assert.equal(adapter._checkinsSnapshot(2026).rows[0].date, '2026-05-21');
  });

  it('falls back to env when the adapter cannot read Sheets', async () => {
    const adapter = {
      async getKonfigureraTabMeta() {
        throw new Error('sheets down');
      },
    };
    const config = { clubPin: 'from-env' };

    const pin = await applyKonfigureraClubPin(config, adapter);

    assert.equal(pin, 'from-env');
    assert.equal(config.clubPin, 'from-env');
  });

  it('refresh keeps the cached pin when Sheets cannot be read', async () => {
    const adapter = {
      async getKonfigureraTabMeta() {
        throw new Error('sheets down');
      },
    };
    const config = { clubPin: 'cached-pin' };

    await assert.rejects(() =>
      applyKonfigureraClubPin(config, adapter, { refresh: true }),
    );
    assert.equal(config.clubPin, 'cached-pin');
  });
});
