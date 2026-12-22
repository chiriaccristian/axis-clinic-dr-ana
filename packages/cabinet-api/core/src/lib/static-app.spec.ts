import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { createCabinetApp } from './create-app';

describe('serving the built app', () => {
  let dir: string;

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'cabinet-app-'));
    mkdirSync(join(dir, 'assets'));
    writeFileSync(
      join(dir, 'index.html'),
      '<!doctype html><title>Cabinet</title>',
    );
    writeFileSync(join(dir, 'assets', 'index-abc123.js'), 'console.log(1)');
    writeFileSync(join(dir, 'logo.svg'), '<svg/>');
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('serves the shell for app routes with a CSP that allows Google login', async () => {
    const app = createCabinetApp({ appDir: dir });
    const page = await request(app).get('/patients/123').expect(200);
    expect(page.text).toContain('<title>Cabinet</title>');
    expect(page.headers['cache-control']).toBe('no-cache');
    expect(page.headers['content-security-policy']).toContain(
      "script-src 'self' https://accounts.google.com/gsi/client",
    );
    const asset = await request(app).get('/assets/index-abc123.js').expect(200);
    expect(asset.headers['cache-control']).toContain('immutable');
    await request(app).get('/logo.svg').expect(200);
  });

  it('keeps /api answers as JSON, without the page CSP', async () => {
    const app = createCabinetApp({ appDir: dir });
    const missing = await request(app).get('/api/nothing').expect(404);
    expect(missing.body.error.code).toBe('not_found');
    expect(missing.headers['content-security-policy']).toBeUndefined();
    expect((await request(app).get('/api')).status).toBe(404);
  });

  it('serves nothing when there is no build', async () => {
    const app = createCabinetApp({ appDir: join(dir, 'missing') });
    expect((await request(app).get('/')).status).toBe(404);
  });
});
