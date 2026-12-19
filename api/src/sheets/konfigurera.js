import {
  KONFIGURERA_HEADERS,
  KONFIGURERA_PIN_KEY,
} from './constants.js';
import { SheetsError } from './errors.js';

function headersMatch(row, expected) {
  if (!row || row.length < expected.length) {
    return false;
  }
  return expected.every((h, i) => row[i] === h);
}

function normalizeKey(key) {
  return String(key ?? '')
    .trim()
    .toLowerCase();
}

function pinFromRows(rows) {
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (normalizeKey(row.key) !== KONFIGURERA_PIN_KEY) {
      continue;
    }
    const value = String(row.value ?? '').trim();
    return {
      index: i,
      sheetRow: i + 2,
      value,
    };
  }
  return null;
}

async function readClubPinFromSheet(config, adapter) {
  const fallbackPin = config.clubPin;
  const meta = await adapter.getKonfigureraTabMeta();

  if (!meta.exists) {
    await adapter.createKonfigureraTab(KONFIGURERA_HEADERS);
    await adapter.appendKonfigureraRow({
      key: KONFIGURERA_PIN_KEY,
      value: fallbackPin,
    });
    return fallbackPin;
  }

  if (!headersMatch(meta.headers, KONFIGURERA_HEADERS)) {
    console.error(
      'konfigurera tab headers do not match expected schema (key, value); leaving the tab unchanged',
    );
    return fallbackPin;
  }

  const rows = await adapter.listKonfigureraRows();
  const pinRow = pinFromRows(rows);

  if (pinRow?.value) {
    config.clubPin = pinRow.value;
    return pinRow.value;
  }

  if (pinRow) {
    await adapter.updateKonfigureraValue(pinRow.sheetRow, fallbackPin);
    return fallbackPin;
  }

  await adapter.appendKonfigureraRow({
    key: KONFIGURERA_PIN_KEY,
    value: fallbackPin,
  });
  return fallbackPin;
}

/**
 * Resolve the club PIN from the konfigurera tab.
 * Missing tab or missing/empty pin is filled from fallbackPin.
 * Existing tabs, rows, and non-empty values are never deleted or overwritten.
 *
 * Startup falls back to the current config PIN (from env) if Sheets fails.
 * Refresh keeps the cached PIN if Sheets fails.
 */
export async function applyKonfigureraClubPin(
  config,
  adapter,
  { refresh = false } = {},
) {
  const fallbackPin = config.clubPin;
  try {
    if (refresh) {
      adapter.invalidateKonfigureraCache?.();
    }
    return await readClubPinFromSheet(config, adapter);
  } catch (err) {
    const detail =
      err instanceof SheetsError ? err.code : err?.message ?? 'unknown error';
    if (refresh) {
      console.error(
        `Could not refresh club PIN from konfigurera (${detail}); keeping cached PIN`,
      );
      throw err;
    }
    console.error(
      `Could not load club PIN from konfigurera (${detail}); using CLUB_PIN from env`,
    );
    return fallbackPin;
  }
}
