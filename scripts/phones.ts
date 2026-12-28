// Phone check: opens the site in real Chrome on the Android emulator and in Safari on the iPhone simulator.
//   npm run check:phones                      the live site
//   npm run check:phones -- dist          a build folder, served from this Mac (check:release runs this)
// Android, at normal text in light and dark and at the phone's largest text: every page of the site, for missing
// pictures, sideways scroll and errors, with one screen kept of each. iPhone, in light and dark: one screen of each
// page. It reports what it saw; someone still looks at the pictures (review-shots/phones/).
// Not covered: a real phone in the hand, Samsung Internet, older iOS. The emulator's network drops now and then
// (2026-12-27), and a frozen connection stays frozen until Chrome restarts, so a round with a loading problem, or in
// which Chrome did not open the site, is run once more in a fresh Chrome, and the first try is printed too.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const target = process.argv[2] ?? 'https://hariharanmohan.com';
const folder = !/^https?:/.test(target);
const site = folder ? 'http://localhost:8097' : target.replace(/\/$/, '');
const server = folder ? spawn('node', ['scripts/serve.ts', target, '8097'], { stdio: 'ignore' }) : null;
const OUT = 'review-shots/phones';
mkdirSync(OUT, { recursive: true });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const run = (cmd: string, ...a: string[]) => execFileSync(cmd, a, { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 5e7 });
for (let i = 0; server && i < 40; i++) { if (await fetch(site + '/').then(() => true, () => false)) break; await wait(250); }
const home = await (await fetch(site + '/')).text();
const pages = ['/', ...new Set([...home.matchAll(/href="(\/samples\/[a-z0-9-]+\/)"/g)].map((m) => m[1]!))];
const name = (path: string) => path.split('/').filter(Boolean).pop() ?? 'home';
let problems = 0;
const normal: Record<string, number> = {};
const say = (bad: boolean, line: string) => { if (bad) problems++; console.log(`${bad ? 'PROBLEM' : 'ok     '} ${line}`); };

async function android() {
  const sdk = [process.env.ANDROID_HOME, '/opt/homebrew/share/android-commandlinetools'].find((d) => d && existsSync(`${d}/emulator/emulator`));
  if (!sdk) return say(true, 'Android: no emulator found (set ANDROID_HOME)');
  // Its own emulator on its own port, named in every command: another session may run one of its own (2026-12-28).
  const own = 'emulator-5580';
  const adb = (...a: string[]) => run(`${sdk}/platform-tools/adb`, '-s', own, ...a);
  const sh = (...a: string[]) => adb('shell', ...a).toString().trim();
  if (run(`${sdk}/platform-tools/adb`, 'devices').toString().includes(own)) return say(true, `Android: ${own} is already running, perhaps this check in another window; stopped here`);
  const avd = process.env.ANDROID_AVD ?? run(`${sdk}/emulator/emulator`, '-list-avds').toString().trim().split('\n').pop()!;
  // Read-only: nothing done here is kept on the phone.
  const emulator = spawn(`${sdk}/emulator/emulator`, ['-avd', avd, '-port', '5580', '-read-only', '-no-window', '-no-audio', '-no-boot-anim', '-no-snapshot-load'], { stdio: 'ignore' });
  try {
    for (let i = 0; ; i++) { try { if (sh('getprop', 'sys.boot_completed') === '1') break; } catch { /* not up yet */ } if (i > 60) throw new Error('the emulator did not start in two minutes'); await wait(2000); }
    const port = new URL(site).port;
    if (/localhost|127\.0\.0\.1/.test(site)) adb('reverse', `tcp:${port}`, `tcp:${port}`);
    sh('am', 'set-debug-app', '--persistent', 'com.android.chrome');
    sh("echo 'chrome --disable-fre --no-first-run --disable-features=PrivacySandboxSettings4' > /data/local/tmp/chrome-command-line");
    sh('pm', 'grant', 'com.android.chrome', 'android.permission.POST_NOTIFICATIONS'); // else its pop-up covers the pictures
    const devtools = `http://127.0.0.1:${adb('forward', 'tcp:0', 'localabstract:chrome_devtools_remote').toString().trim()}`;
    // Its network comes up some seconds after the phone does (2026-12-27); a build folder needs none.
    for (let i = 0; !folder && i < 30 && !/VALIDATED/.test(sh('dumpsys', 'connectivity')); i++) await wait(1000);
    for (const [mode, text, night] of [['light', '1.0', 'no'], ['dark', '1.0', 'yes'], ['large-text', '2.0', 'no']] as const) for (let go = 1; go <= 2; go++) {
      sh('am', 'force-stop', 'com.android.chrome'); sh('wm', 'density', 'reset');
      sh('settings', 'put', 'system', 'font_scale', text); sh('cmd', 'uimode', 'night', night); await wait(1500);
      sh('am', 'start', '-a', 'android.intent.action.VIEW', '-d', `${site}/`, 'com.android.chrome');
      let up = false;
      for (let i = 0; i < 30 && !up; i++) { await wait(1000); up = await fetch(`${devtools}/json/list`).then((r) => r.text()).then((t) => t.includes(new URL(site).host), () => false); }
      await wait(1500);
      const browser = await chromium.connectOverCDP(devtools).catch(() => null);
      const again = (why: string) => console.log(`again   ${why}; running this round once more in a fresh Chrome`);
      if (!browser) { if (go === 1) { again(`Android ${mode}: Chrome did not answer`); continue; } throw new Error(`Android ${mode}: Chrome did not answer`); }
      const tab = () => browser.contexts()[0]!.pages().find((p) => p.url().startsWith(site));
      for (let i = 0; i < 20 && !tab(); i++) await wait(500);
      const page = tab();
      if (!page) { await browser.close(); if (go === 1) { again(`Android ${mode}: Chrome did not open ${site}`); continue; } throw new Error(`Android ${mode}: Chrome did not open ${site}, twice`); }
      await page.emulateMedia({ colorScheme: null }); // Playwright forces light unless told to leave the phone's own
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      const seen: { bad: boolean; loading: boolean; line: string }[] = [];
      for (const path of pages) {
        errors.length = 0;
        const r = await page.goto(site + path, { timeout: 15_000 }).then(() => page.evaluate(async () => {
          for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight) { scrollTo(0, y); await new Promise((d) => setTimeout(d, 60)); }
          const waiting = () => [...document.images].filter((i) => i.offsetParent && !(i.complete && i.naturalWidth));
          const missing = () => waiting().map((i) => `${(i.currentSrc || i.src).split('/').pop()}${i.currentSrc ? '' : ' (never asked for)'}`);
          const from = performance.now(), late = missing();
          // A phone just started skips lazy pictures passed in 60 ms (2026-12-28), so stop at each one, as a reader does.
          for (let k = 0; k < 100 && waiting().length; k++) { waiting()[k % waiting().length]!.scrollIntoView({ block: 'center' }); await new Promise((d) => setTimeout(d, 200)); }
          const took = Math.round((performance.now() - from) / 1000);
          scrollTo(0, 0);
          return { missing: missing().length, slow: took >= 5 ? `${late.length} pictures (${late.slice(0, 3).join(', ')}) took ${took} s after the scroll, ` : '', side: [...document.querySelectorAll('body *')].filter((e) => (e as HTMLElement).offsetParent && e.getBoundingClientRect().right > innerWidth + 1).length, dark: matchMedia('(prefers-color-scheme: dark)').matches, text: getComputedStyle(document.querySelector('main p')!).fontSize };
        }), (e: Error) => e.message.split('\n')[0]!);
        const loading = typeof r === 'string' || r.missing > 0;
        const px = typeof r === 'string' ? 0 : parseFloat(r.text);
        if (mode === 'light') normal[path] = px;
        const small = mode === 'large-text' && px < normal[path]! * 1.2;
        seen.push({ loading, bad: loading || small || typeof r === 'string' || r.side > 0 || errors.length > 0 || r.dark !== (mode === 'dark'),
          line: `Android ${mode} ${name(path)}: ${typeof r === 'string' ? r : `${r.slow}${r.missing} pictures missing, ${r.side} parts off the side, text ${r.text}${small ? `, not larger than the normal ${normal[path]}px` : ''}`}${errors.length ? `, ${errors[0]}` : ''}` });
        if (loading && go === 1) break; // frozen: no use trying the other pages before Chrome restarts
        await wait(300); writeFileSync(`${OUT}/android-${mode}-${name(path)}.png`, adb('exec-out', 'screencap', '-p'));
      }
      await browser.close();
      const frozen = seen.find((x) => x.loading);
      if (frozen && go === 1) { again(frozen.line); continue; }
      for (const x of seen) say(x.bad, x.line);
      break;
    }
  } finally { try { adb('emu', 'kill'); } catch { emulator.kill(); } }
}

async function iphone() {
  const list = JSON.parse(run('xcrun', 'simctl', 'list', 'devices', 'available', '-j').toString()).devices as Record<string, { name: string; udid: string; state: string }[]>;
  const want = process.env.IPHONE ?? 'iPhone 17';
  const phone = Object.values(list).flat().find((d) => d.name === want);
  if (!phone) return say(true, `iPhone: no simulator called ${want}`);
  if (phone.state !== 'Shutdown') return say(true, `iPhone: ${want} is already in use, perhaps by another session; set IPHONE to another name`);
  run('xcrun', 'simctl', 'boot', phone.udid);
  try {
    run('xcrun', 'simctl', 'bootstatus', phone.udid);
    for (const mode of ['light', 'dark']) {
      run('xcrun', 'simctl', 'ui', phone.udid, 'appearance', mode);
      for (const path of pages) {
        run('xcrun', 'simctl', 'openurl', phone.udid, site + path); await wait(path === '/' ? 6000 : 3000);
        run('xcrun', 'simctl', 'io', phone.udid, 'screenshot', `${OUT}/iphone-${mode}-${name(path)}.png`);
        say(false, `iPhone ${mode} ${name(path)}: screen kept`);
      }
    }
  } finally { run('xcrun', 'simctl', 'shutdown', phone.udid); }
}

const done = await Promise.allSettled([android(), iphone()]);
for (const d of done) if (d.status === 'rejected') say(true, String(d.reason));
server?.kill();
console.log(`${target}: ${pages.length} pages on two phones, ${problems ? `${problems} problems` : 'no problems'}. Look at the pictures in ${OUT}/.`);
process.exit(problems ? 1 : 0);
