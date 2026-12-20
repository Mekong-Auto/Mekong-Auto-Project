/**
 * @vitest-environment node
 */
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createServer, type ViteDevServer } from 'vite';
import { createStaffProxy } from './vite.config';

interface CapturedRequest {
  method: string;
  url: string;
  authorization?: string;
  origin?: string;
  body: string;
}

interface StubUpstream {
  server: http.Server;
  url: string;
  requests: CapturedRequest[];
}

async function startStubUpstream(serviceName: string): Promise<StubUpstream> {
  const requests: CapturedRequest[] = [];
  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
    req.on('end', () => {
      const captured: CapturedRequest = {
        method: req.method ?? 'GET',
        url: req.url ?? '',
        authorization: req.headers.authorization,
        origin: req.headers.origin,
        body: Buffer.concat(chunks).toString('utf8'),
      };
      requests.push(captured);
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ service: serviceName, path: captured.url }));
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = server.address() as AddressInfo;
  return { server, url: `http://127.0.0.1:${port}`, requests };
}

async function stopServer(server: http.Server): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
}

describe('staff-portal Vite server.proxy isolation (/api/staff-workshop vs /api/v1/ai)', () => {
  let workshopUpstream: StubUpstream;
  let aiUpstream: StubUpstream;
  let viteServer: ViteDevServer;
  let viteBaseUrl: string;

  beforeAll(async () => {
    workshopUpstream = await startStubUpstream('workshop');
    aiUpstream = await startStubUpstream('ai');

    const proxy = createStaffProxy({
      WORKSHOP_PROXY_TARGET: workshopUpstream.url,
      WORKSHOP_STAFF_BASIC_AUTH: 'advisor:secret-pass',
      AI_PROXY_TARGET: aiUpstream.url,
    });

    viteServer = await createServer({
      configFile: false,
      root: process.cwd(),
      logLevel: 'silent',
      server: {
        host: '127.0.0.1',
        port: 0,
        proxy,
      },
    });
    await viteServer.listen();
    const address = viteServer.httpServer?.address() as AddressInfo;
    viteBaseUrl = `http://127.0.0.1:${address.port}`;
  });

  beforeEach(() => {
    workshopUpstream.requests.length = 0;
    aiUpstream.requests.length = 0;
  });

  afterAll(async () => {
    await viteServer?.close();
    if (workshopUpstream) await stopServer(workshopUpstream.server);
    if (aiUpstream) await stopServer(aiUpstream.server);
  });

  it('routes /api/staff-workshop/* to workshop upstream with rewrite, Basic Auth fallback, and stripped Origin', async () => {
    const response = await fetch(`${viteBaseUrl}/api/staff-workshop/job-cards?status=OPEN`, {
      method: 'GET',
      headers: { Origin: 'http://localhost:5174' },
    });
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json).toEqual({ service: 'workshop', path: '/api/v1/services/job-cards?status=OPEN' });
    expect(workshopUpstream.requests).toHaveLength(1);
    expect(workshopUpstream.requests[0].authorization).toBe(`Basic ${btoa('advisor:secret-pass')}`);
    expect(workshopUpstream.requests[0].origin).toBeUndefined();
    expect(aiUpstream.requests).toHaveLength(0);
  });

  it('preserves Bearer token on /api/staff-workshop/customers and still strips Origin', async () => {
    const response = await fetch(`${viteBaseUrl}/api/staff-workshop/customers`, {
      method: 'GET',
      headers: {
        Authorization: 'Bearer staff-jwt-workshop',
        Origin: 'http://localhost:5174',
      },
    });
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json).toEqual({ service: 'workshop', path: '/api/v1/services/customers' });
    expect(workshopUpstream.requests).toHaveLength(1);
    expect(workshopUpstream.requests[0].authorization).toBe('Bearer staff-jwt-workshop');
    expect(workshopUpstream.requests[0].origin).toBeUndefined();
    expect(aiUpstream.requests).toHaveLength(0);
  });

  it('routes /api/v1/ai/parts-assistant/health to AI upstream without path rewrite or Workshop Basic Auth leak', async () => {
    const response = await fetch(`${viteBaseUrl}/api/v1/ai/parts-assistant/health`, {
      method: 'GET',
    });
    const contentType = response.headers.get('content-type') ?? '';
    expect(contentType).toContain('application/json');

    const json = await response.json();
    expect(response.status).toBe(200);
    expect(json).toEqual({ service: 'ai', path: '/api/v1/ai/parts-assistant/health' });
    expect(aiUpstream.requests).toHaveLength(1);
    expect(aiUpstream.requests[0].authorization).toBeUndefined();
    expect(workshopUpstream.requests).toHaveLength(0);
  });

  it('routes POST /api/v1/ai/parts-assistant/chat to AI upstream preserving Bearer JWT and JSON body', async () => {
    const payload = JSON.stringify({ message: 'Tìm lọc gió', conversation_id: 'conv-1' });
    const response = await fetch(`${viteBaseUrl}/api/v1/ai/parts-assistant/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer staff-jwt-ai',
      },
      body: payload,
    });
    const contentType = response.headers.get('content-type') ?? '';
    expect(contentType).toContain('application/json');

    const json = await response.json();
    expect(response.status).toBe(200);
    expect(json).toEqual({ service: 'ai', path: '/api/v1/ai/parts-assistant/chat' });
    expect(aiUpstream.requests).toHaveLength(1);
    expect(aiUpstream.requests[0].method).toBe('POST');
    expect(aiUpstream.requests[0].authorization).toBe('Bearer staff-jwt-ai');
    expect(aiUpstream.requests[0].body).toBe(payload);
    expect(workshopUpstream.requests).toHaveLength(0);
  });

  it('handles concurrent requests to /api/staff-workshop and /api/v1/ai without cross-talk', async () => {
    const [workshopRes, aiRes] = await Promise.all([
      fetch(`${viteBaseUrl}/api/staff-workshop/bays`, {
        headers: { Origin: 'http://localhost:5174' },
      }),
      fetch(`${viteBaseUrl}/api/v1/ai/parts-assistant/health`, {
        headers: { Authorization: 'Bearer staff-jwt-concurrent' },
      }),
    ]);

    expect(workshopRes.headers.get('content-type') ?? '').toContain('application/json');
    expect(aiRes.headers.get('content-type') ?? '').toContain('application/json');

    const [workshopJson, aiJson] = await Promise.all([workshopRes.json(), aiRes.json()]);

    expect(workshopJson).toEqual({ service: 'workshop', path: '/api/v1/services/bays' });
    expect(aiJson).toEqual({ service: 'ai', path: '/api/v1/ai/parts-assistant/health' });
    expect(workshopUpstream.requests).toHaveLength(1);
    expect(workshopUpstream.requests[0].authorization).toBe(`Basic ${btoa('advisor:secret-pass')}`);
    expect(aiUpstream.requests).toHaveLength(1);
    expect(aiUpstream.requests[0].authorization).toBe('Bearer staff-jwt-concurrent');
  });
});
