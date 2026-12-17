import { defineConfig, devices } from '@playwright/test';

// Tests run against the built fixture site (eight made-up samples plus one not yet live), served like Cloudflare
// serves static assets: trailing-slash pages and 404.html for anything missing.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:8091' },
  webServer: [
    { command: 'npm run build:fixtures --silent && node scripts/serve.ts dist-fixtures 8091', url: 'http://127.0.0.1:8091/', reuseExistingServer: false, timeout: 60_000 },
    // Launch day: one live sample (batch 1, "Yes, with sample 1").
    { command: 'SITE_FIXTURES=1 SITE_FIXTURE_LIMIT=1 SITE_OUT=dist-one npx eleventy --quiet && node scripts/serve.ts dist-one 8094', url: 'http://127.0.0.1:8094/', reuseExistingServer: false, timeout: 60_000 },
    // Batch 2: the real records of samples 1 and 2, shown in a preview build before either is live.
    { command: 'npm run build:preview --silent && node scripts/serve.ts dist-preview 8095', url: 'http://127.0.0.1:8095/', reuseExistingServer: false, timeout: 60_000 },
    // Batch 4: the same preview build served by wrangler's local server, which reads _headers and _redirects the way
    // Cloudflare does (e2e/wrangler.spec.ts). Started after the server above, so dist-preview is already built.
    { command: 'npx wrangler dev -c e2e/wrangler.preview.jsonc --ip 127.0.0.1 --port 8096 --show-interactive-dev-session=false --log-level warn', url: 'http://127.0.0.1:8096/', reuseExistingServer: false, timeout: 60_000, env: { WRANGLER_HIDE_BANNER: 'true' } },
  ],
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' }, testIgnore: /webkit\.spec\.ts/ },
    // Batch 3: Safari's engine on an iPhone profile, standing in for the iOS Simulator until Xcode is installed.
    { name: 'webkit-iphone', use: { ...devices['iPhone 15'] }, testMatch: /webkit\.spec\.ts/ },
  ],
});
