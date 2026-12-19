import { calendarDateString } from '../time/clubCalendar.js';
import { applyKonfigureraClubPin } from '../sheets/konfigurera.js';

const DATE_CHECK_INTERVAL_MS = 60 * 1000;

/**
 * Keep the club PIN in memory. Unlock checks never wait on Sheets.
 * When the club calendar date changes, refresh the PIN in the background.
 */
export function createClubPinCache(
  config,
  adapter,
  { now = () => new Date(), intervalMs = DATE_CHECK_INTERVAL_MS } = {},
) {
  let cachedDate = calendarDateString(now());
  let refreshPromise = null;

  async function refresh() {
    if (refreshPromise) {
      return refreshPromise;
    }
    refreshPromise = (async () => {
      await applyKonfigureraClubPin(config, adapter, { refresh: true });
      cachedDate = calendarDateString(now());
    })().finally(() => {
      refreshPromise = null;
    });
    return refreshPromise;
  }

  function maybeRefresh() {
    if (calendarDateString(now()) === cachedDate) {
      return;
    }
    void refresh().catch(() => {
      // Keep serving the cached PIN; the next date check retries.
    });
  }

  function start() {
    const id = setInterval(maybeRefresh, intervalMs);
    id.unref?.();
    return () => clearInterval(id);
  }

  return {
    maybeRefresh,
    refresh,
    start,
    getCachedDate: () => cachedDate,
  };
}
