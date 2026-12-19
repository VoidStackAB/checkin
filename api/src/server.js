process.env.TZ = process.env.TZ || 'Europe/Stockholm';

import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { resolveSheetsAdapter } from './sheets/resolveAdapter.js';
import { applyKonfigureraClubPin } from './sheets/konfigurera.js';
import { createClubPinCache } from './clubUnlock/pinCache.js';

async function main() {
  const config = loadConfig();
  const sheetsAdapter = resolveSheetsAdapter(config);
  config.sheetsAdapter = sheetsAdapter;
  await applyKonfigureraClubPin(config, sheetsAdapter);
  config.clubPinCache = createClubPinCache(config, sheetsAdapter);
  config.clubPinCache.start();

  const PORT = Number(process.env.PORT) || 3000;
  const app = createApp(config);

  app.listen(PORT, () => {
    console.log(`API listening on http://localhost:${PORT}`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
