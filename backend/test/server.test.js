const test = require('node:test');
const assert = require('node:assert/strict');
const { loadConfig } = require('../src/config');
const { buildServer } = require('../src/server');
const { createUpstreamDispatcher } = require('../src/proxyDispatcher');

const SAMPLE_M3U8 = [
  '#EXTM3U',
  '#EXT-X-TWITCH-INFO:NODE="video-edge-mock",MANIFEST-NODE-TYPE="weaver_cluster"',
  '#EXT-X-STREAM-INF:BANDWIDTH=6000000,RESOLUTION=1920x1080,CODECS="avc1.64002A,mp4a.40.2",FRAME-RATE=60.000',
  'https://video-weaver.fra02.hls.ttvnw.net/v1/playlist/mock.m3u8'
].join('\n');

function createTestConfig(overrides = {}) {
  return loadConfig({
    API_KEY: 'test-secret-key',
    CACHE_TTL_MS: '4000',
    REQUEST_TIMEOUT_MS: '300',
    LOG_LEVEL: 'silent',
    ...overrides
  });
}

test('CORS OPTIONS preflight liefert korrekte Header inkl. Private Network', async () => {
  const { app } = buildServer({
    config: createTestConfig(),
    logger: false
  });

  const res = await app.inject({
    method: 'OPTIONS',
    url: '/playlist/shroud.m3u8',
    headers: {
      origin: 'https://www.twitch.tv',
      'access-control-request-method': 'GET'
    }
  });

  assert.equal(res.statusCode, 204);
  assert.equal(res.headers['access-control-allow-origin'], '*');
  assert.equal(res.headers['access-control-allow-private-network'], 'true');
  await app.close();
});

test('Anfrage ohne oder mit falschem API-Key liefert 401 mit CORS-Headern', async () => {
  const { app } = buildServer({
    config: createTestConfig(),
    logger: false
  });

  const resNoKey = await app.inject({
    method: 'GET',
    url: '/playlist/shroud.m3u8'
  });
  assert.equal(resNoKey.statusCode, 401);
  assert.equal(resNoKey.headers['access-control-allow-origin'], '*');

  const resWrongKey = await app.inject({
    method: 'GET',
    url: '/playlist/shroud.m3u8?key=wrong'
  });
  assert.equal(resWrongKey.statusCode, 401);

  await app.close();
});

test('Ungültiger Kanalname liefert 400', async () => {
  const { app } = buildServer({
    config: createTestConfig(),
    logger: false
  });

  const res = await app.inject({
    method: 'GET',
    url: '/playlist/invalid-channel!.m3u8?key=test-secret-key'
  });

  assert.equal(res.statusCode, 400);
  await app.close();
});

test('Gültiger Kanal ruft GQL + Usher auf und nutzt In-Memory-Cache', async () => {
  let gqlCalls = 0;
  let usherCalls = 0;

  const mockFetch = async (url) => {
    if (String(url).startsWith('https://gql.twitch.tv/gql')) {
      gqlCalls += 1;
      return new Response(
        JSON.stringify({
          data: {
            streamPlaybackAccessToken: {
              value: '{"channel":"shroud"}',
              signature: 'mock-sig-123',
              authorization: { isForbidden: false, forbiddenReasonCode: '' }
            }
          }
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (String(url).startsWith('https://usher.ttvnw.net/api/channel/hls/shroud.m3u8')) {
      usherCalls += 1;
      assert.ok(String(url).includes('token=%7B%22channel%22%3A%22shroud%22%7D'));
      assert.ok(String(url).includes('sig=mock-sig-123'));
      assert.ok(String(url).includes('allow_source=true'));
      assert.ok(String(url).includes('fast_bread=true'));
      return new Response(SAMPLE_M3U8, { status: 200 });
    }

    throw new Error(`Unexpected URL: ${url}`);
  };

  const { app } = buildServer({
    config: createTestConfig(),
    fetchImpl: mockFetch,
    logger: false
  });

  const first = await app.inject({
    method: 'GET',
    url: '/playlist/shroud.m3u8?key=test-secret-key'
  });
  assert.equal(first.statusCode, 200);
  assert.equal(first.headers['x-cache'], 'MISS');
  assert.equal(first.headers['access-control-allow-origin'], '*');
  assert.ok(first.body.includes('#EXTM3U'));

  const second = await app.inject({
    method: 'GET',
    url: '/playlist/shroud.m3u8',
    headers: { 'x-api-key': 'test-secret-key' }
  });
  assert.equal(second.statusCode, 200);
  assert.equal(second.headers['x-cache'], 'HIT');
  assert.equal(gqlCalls, 1);
  assert.equal(usherCalls, 1);

  await app.close();
});

test('Offline-Kanal (null token) liefert 404 und wird nicht gecacht', async () => {
  let gqlCalls = 0;
  const mockFetch = async () => {
    gqlCalls += 1;
    return new Response(
      JSON.stringify({ data: { streamPlaybackAccessToken: null } }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  const { app } = buildServer({
    config: createTestConfig(),
    fetchImpl: mockFetch,
    logger: false
  });

  const res1 = await app.inject({
    method: 'GET',
    url: '/playlist/offlineuser.m3u8?key=test-secret-key'
  });
  assert.equal(res1.statusCode, 404);

  const res2 = await app.inject({
    method: 'GET',
    url: '/playlist/offlineuser.m3u8?key=test-secret-key'
  });
  assert.equal(res2.statusCode, 404);
  assert.equal(gqlCalls, 2);

  await app.close();
});

test('Langsamer Twitch-Upstream löst strikten Timeout (504) aus', async () => {
  const mockFetch = (_url, init) =>
    new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        reject(err);
      });
    });

  const { app } = buildServer({
    config: createTestConfig({ REQUEST_TIMEOUT_MS: '120' }),
    fetchImpl: mockFetch,
    logger: false
  });

  const started = Date.now();
  const res = await app.inject({
    method: 'GET',
    url: '/playlist/slowchannel.m3u8?key=test-secret-key'
  });
  const elapsed = Date.now() - started;

  assert.equal(res.statusCode, 504);
  assert.ok(elapsed < 1000, `Timeout dauerte zu lange: ${elapsed} ms`);

  await app.close();
});

test('createUpstreamDispatcher unterstützt Direktverbindung, HTTP, SOCKS5 und lehnt ungültige Protokolle ab', async () => {
  const direct = createUpstreamDispatcher('', 2400);
  assert.ok(direct);
  await direct.close();

  const httpProxy = createUpstreamDispatcher('http://user:pass@127.0.0.1:8080', 2400);
  assert.ok(httpProxy);
  await httpProxy.close();

  const socksProxy = createUpstreamDispatcher('socks5://user:pass@127.0.0.1:1080', 2400);
  assert.ok(socksProxy);
  if (typeof socksProxy.close === 'function') {
    await socksProxy.close();
  }

  assert.throws(
    () => createUpstreamDispatcher('ftp://127.0.0.1:21', 2400),
    /Nicht unterstütztes Proxy-Protokoll/
  );
});
