import request from 'supertest';
import { createCabinetApp } from './create-app';
import { HttpError } from './http-error';

describe('createCabinetApp', () => {
  it('answers the health check with security headers and no caching', async () => {
    const res = await request(createCabinetApp()).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['strict-transport-security']).toContain('max-age=');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('answers unknown API routes with a JSON 404', async () => {
    const res = await request(createCabinetApp()).get('/api/nothing-here');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: { code: 'not_found', message: 'Route not found' },
    });
  });

  it('mounts feature routes under /api with parsed JSON bodies', async () => {
    const app = createCabinetApp({
      mount: (api) => {
        api.post('/echo', (req, res) => {
          res.json({ received: req.body });
        });
      },
    });

    const res = await request(app).post('/api/echo').send({ value: 1 });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ received: { value: 1 } });
  });

  it('answers an HttpError with its status and code', async () => {
    const app = createCabinetApp({
      mount: (api) => {
        api.get('/fail', () => {
          throw new HttpError(403, 'forbidden', 'Not allowed');
        });
      },
    });

    const res = await request(app).get('/api/fail');

    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      error: { code: 'forbidden', message: 'Not allowed' },
    });
  });

  it('rejects a body that is not JSON', async () => {
    const res = await request(createCabinetApp({ mount: () => undefined }))
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{not json');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_json');
  });

  it('rejects a body over 100 kB', async () => {
    const res = await request(createCabinetApp())
      .post('/api/health')
      .send({ text: 'x'.repeat(110_000) });

    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('payload_too_large');
  });

  it('hides unexpected errors and logs only their first line', async () => {
    const lines: string[] = [];
    const app = createCabinetApp({
      logError: (line) => lines.push(line),
      mount: (api) => {
        api.post('/boom', () => {
          throw new Error('database down\nparams: Ion Popescu');
        });
      },
    });

    const res = await request(app).post('/api/boom').send({ name: 'Ion' });

    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: { code: 'internal_error', message: 'Something went wrong' },
    });
    expect(lines).toEqual(['[ error ] POST /api/boom: database down']);
  });

  it('logs to the console by default', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const app = createCabinetApp({
      mount: (api) => {
        api.get('/boom', () => {
          throw new Error('broken');
        });
      },
    });

    await request(app).get('/api/boom');

    expect(spy).toHaveBeenCalledWith('[ error ] GET /api/boom: broken');
    spy.mockRestore();
  });
});
