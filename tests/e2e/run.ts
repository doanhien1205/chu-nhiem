/**
 * Kiểm thử đầu-cuối: build client, seed DB tạm, chạy server thật, duyệt các trang bằng Chromium (Playwright cài sẵn),
 * chụp ảnh màn hình và bắt lỗi console/page.
 *
 *   npm run e2e            # dùng dist/client hiện có (build nếu chưa có)
 *   npm run e2e -- --build # build lại client trước
 */
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { openDatabase } from '../../src/server/db/client';
import { seedDatabase } from '../../src/server/db/seed-data';

const require = createRequire(import.meta.url);

// Kiểu tối thiểu của Playwright (gói được cài sẵn toàn cục, không có type trong dự án)
interface PwLocator {
  innerText(): Promise<string>;
}
interface PwPage {
  goto(url: string, opts?: { waitUntil?: string; timeout?: number }): Promise<unknown>;
  fill(selector: string, value: string): Promise<void>;
  click(selector: string): Promise<void>;
  waitForSelector(selector: string, opts?: { timeout?: number }): Promise<unknown>;
  url(): string;
  waitForTimeout(ms: number): Promise<void>;
  locator(sel: string): PwLocator;
  screenshot(opts: { path: string; fullPage?: boolean }): Promise<unknown>;
  on(event: 'console', cb: (m: { type(): string; text(): string }) => void): void;
  on(event: 'pageerror', cb: (e: { message: string }) => void): void;
}
interface PwBrowser {
  newContext(opts?: { viewport?: { width: number; height: number }; locale?: string; isMobile?: boolean }): Promise<{ newPage(): Promise<PwPage>; close(): Promise<void> }>;
  close(): Promise<void>;
}
const { chromium } = require('playwright') as { chromium: { launch(): Promise<PwBrowser> } };

const ROOT = resolve(import.meta.dirname ?? '.', '../..');
const SHOTS = resolve(ROOT, 'tests/e2e/screenshots');
const PORT = 3457 + Math.floor(Math.random() * 400);
const BASE = `http://localhost:${PORT}`;
const TODAY = '2026-10-24';
const args = new Set(process.argv.slice(2));

interface PageCheck {
  name: string;
  path: string;
  /** văn bản phải xuất hiện */
  expect?: string[];
  /** hành động thêm sau khi tải */
  action?: (page: PwPage) => Promise<void>;
}

async function waitForHealth(timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) return;
    } catch {
      /* chưa sẵn sàng */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('Server không khởi động được');
}

async function main() {
  if (args.has('--build') || !existsSync(resolve(ROOT, 'dist/client/index.html'))) {
    console.log('▶ Build client…');
    const b = spawnSync('npx', ['vite', 'build'], { cwd: ROOT, stdio: 'inherit' });
    if (b.status !== 0) throw new Error('vite build thất bại');
  }
  const dbPath = resolve(ROOT, `data/e2e-${Date.now()}.db`);
  console.log('▶ Seed DB tạm', dbPath);
  {
    const { db, sqlite } = openDatabase(dbPath);
    seedDatabase(db, { today: TODAY });
    sqlite.close();
  }
  console.log('▶ Khởi động server cổng', PORT);
  const server = spawn('npx', ['tsx', 'src/server/index.ts'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), DATABASE_PATH: dbPath, APP_PASSWORD: '', NODE_ENV: 'test' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverLog = '';
  server.stdout?.on('data', (d) => (serverLog += d.toString()));
  server.stderr?.on('data', (d) => (serverLog += d.toString()));

  const failures: string[] = [];
  try {
    await waitForHealth();
    rmSync(SHOTS, { recursive: true, force: true });
    mkdirSync(SHOTS, { recursive: true });
    const browser = await chromium.launch();
    const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'vi-VN' });
    const page = await context.newPage();
    const consoleErrors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text());
    });
    page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`));

    const studentsRes = await fetch(`${BASE}/api/classes/current`);
    const cls = (await studentsRes.json()) as { id: number };
    const students = (await (await fetch(`${BASE}/api/classes/${cls.id}/students`)).json()) as Array<{ id: number }>;
    const firstStudent = students[0]?.id ?? 1;

    const checks: PageCheck[] = [
      { name: '01-tong-quan', path: '/', expect: ['Tổng quan'] },
      { name: '02-hoc-sinh', path: '/hoc-sinh', expect: ['Học sinh'] },
      { name: '03-ho-so-hoc-sinh', path: `/hoc-sinh/${firstStudent}`, expect: ['Phụ huynh'] },
      { name: '04-bang-diem', path: '/diem', expect: ['Bảng điểm'] },
      { name: '05-vi-pham', path: '/vi-pham', expect: ['Vi phạm'] },
      { name: '06-chuyen-can', path: '/chuyen-can', expect: ['Chuyên cần'] },
      { name: '07-ren-luyen', path: '/ren-luyen', expect: ['Rèn luyện'] },
      { name: '08-tong-hop', path: '/tong-hop', expect: ['Tổng hợp'] },
      { name: '09-canh-bao', path: '/canh-bao', expect: ['Cảnh báo'] },
      { name: '10-tin-nhan', path: '/tin-nhan', expect: ['Tin nhắn'] },
      { name: '11-cai-dat', path: '/cai-dat', expect: ['Cài đặt'] },
      { name: '12-so-do-lop', path: '/so-do-lop', expect: ['Sơ đồ lớp'] },
      { name: '13-quy-lop', path: '/quy-lop', expect: ['Quỹ lớp'] },
      { name: '14-so-chu-nhiem', path: '/so-chu-nhiem', expect: ['Sổ chủ nhiệm'] },
    ];

    for (const c of checks) {
      consoleErrors.length = 0;
      const t0 = Date.now();
      try {
        await page.goto(`${BASE}${c.path}`, { waitUntil: 'networkidle', timeout: 30000 });
        await page.waitForTimeout(600);
        if (c.action) await c.action(page);
        const text = await page.locator('body').innerText();
        for (const e of c.expect ?? []) {
          if (!text.includes(e)) failures.push(`${c.name}: thiếu văn bản "${e}"`);
        }
        if (text.includes('Đang phát triển')) failures.push(`${c.name}: trang còn placeholder "Đang phát triển"`);
        if (/Lỗi hệ thống|Không kết nối được máy chủ/.test(text)) failures.push(`${c.name}: hiển thị lỗi`);
        await page.screenshot({ path: resolve(SHOTS, `${c.name}.png`), fullPage: true });
        const errs = consoleErrors.filter((e) => !/favicon|Download the React DevTools/i.test(e));
        if (errs.length) failures.push(`${c.name}: console lỗi: ${errs.slice(0, 3).join(' | ')}`);
        console.log(`✓ ${c.name} (${Date.now() - t0} ms)`);
      } catch (err) {
        failures.push(`${c.name}: ${(err as Error).message}`);
        console.log(`✗ ${c.name}`);
      }
    }
    // ---- Cổng phụ huynh: bật qua API, đăng nhập bằng mã HS + SĐT phụ huynh chính ----
    try {
      await fetch(`${BASE}/api/portal-settings`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ enabled: true, showScores: true, showSeating: true, showFund: true }),
      });
      const detail = (await (await fetch(`${BASE}/api/students/${firstStudent}`)).json()) as {
        code: string;
        fullName: string;
        guardians: Array<{ phone: string; isPrimary: boolean }>;
      };
      const guardian = detail.guardians.find((g) => g.isPrimary) ?? detail.guardians[0];
      const pctx = await browser.newContext({ viewport: { width: 414, height: 896 }, locale: 'vi-VN', isMobile: true });
      const pp = await pctx.newPage();
      const perrs: string[] = [];
      pp.on('console', (m) => {
        if (m.type() === 'error') perrs.push(m.text());
      });
      pp.on('pageerror', (e) => perrs.push(`pageerror: ${e.message}`));
      await pp.goto(`${BASE}/phu-huynh`, { waitUntil: 'networkidle', timeout: 30000 });
      await pp.waitForTimeout(500);
      await pp.screenshot({ path: resolve(SHOTS, '20-phu-huynh-dang-nhap.png'), fullPage: true });
      if (guardian) {
        await pp.fill('input[name="studentCode"]', detail.code);
        await pp.fill('input[name="phone"]', guardian.phone);
        await pp.click('button[type="submit"]');
        await pp.waitForTimeout(2500);
        const text = await pp.locator('body').innerText();
        if (!text.includes(detail.fullName)) failures.push(`20-phu-huynh: sau đăng nhập không thấy tên học sinh "${detail.fullName}"`);
        await pp.screenshot({ path: resolve(SHOTS, '21-phu-huynh-tong-quan.png'), fullPage: true });
        const errs = perrs.filter((e) => !/favicon|DevTools|401/i.test(e));
        if (errs.length) failures.push(`21-phu-huynh: console lỗi: ${errs.slice(0, 3).join(' | ')}`);
        console.log('✓ 20-21 cổng phụ huynh');
      } else {
        failures.push('20-phu-huynh: học sinh mẫu không có phụ huynh');
      }
      await pctx.close();
    } catch (err) {
      failures.push(`20-phu-huynh: ${(err as Error).message}`);
    }
    await browser.close();
  } finally {
    server.kill('SIGTERM');
    rmSync(dbPath, { force: true });
    rmSync(`${dbPath}-wal`, { force: true });
    rmSync(`${dbPath}-shm`, { force: true });
  }
  if (failures.length) {
    console.error('\nTHẤT BẠI:\n- ' + failures.join('\n- '));
    if (args.has('--verbose')) console.error(serverLog);
    process.exit(1);
  }
  console.log(`\nTất cả trang OK. Ảnh chụp: ${SHOTS}`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
