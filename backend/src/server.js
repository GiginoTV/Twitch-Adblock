const crypto = require('node:crypto');
const Fastify = require('fastify');
const { loadConfig } = require('./config');
const { ManifestCache } = require('./cache');
const { createUpstreamDispatcher } = require('./proxyDispatcher');
const { createTwitchService, TwitchError } = require('./twitchService');

const CODECS_REGEX = /^[a-z0-9,._-]{1,64}$/i;

function timingSafeMatch(provided, expected) {
  if (!provided || !expected) return false;
  const a = Buffer.from(String(provided));
  const b = Buffer.from(String(expected));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function extractApiKey(request) {
  if (typeof request.query?.key === 'string' && request.query.key) {
    return request.query.key;
  }
  if (typeof request.query?.api_key === 'string' && request.query.api_key) {
    return request.query.api_key;
  }
  if (typeof request.headers['x-api-key'] === 'string' && request.headers['x-api-key']) {
    return request.headers['x-api-key'];
  }
  const auth = request.headers.authorization;
  if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  return '';
}

function applyCorsHeaders(reply) {
  reply.header('Access-Control-Allow-Origin', '*');
  reply.header('Access-Control-Allow-Methods', 'GET, OPTIONS');
  reply.header('Access-Control-Allow-Headers', 'Content-Type, X-API-Key, Authorization');
  reply.header('Access-Control-Allow-Private-Network', 'true');
  reply.header('Access-Control-Max-Age', '86400');
}

function buildServer(options = {}) {
  const config = options.config || loadConfig();
  const cache = options.cache || new ManifestCache(config.cacheTtlMs);
  const dispatcher =
    options.dispatcher || createUpstreamDispatcher(config.upstreamProxy, config.requestTimeoutMs);
  const twitchService =
    options.twitchService ||
    createTwitchService({
      config,
      cache,
      dispatcher,
      fetchImpl: options.fetchImpl
    });

  const app = Fastify({
    logger:
      options.logger !== undefined
        ? options.logger
        : {
            level: config.logLevel
          }
  });

  if (!config.apiKey || config.apiKey === 'changeme-secret-key') {
    app.log.warn(
      'API_KEY ist auf den Standardwert gesetzt oder leer. In Produktion unbedingt einen sicheren API_KEY in .env konfigurieren!'
    );
  }

  // Ensure CORS & Private Network Access headers are present on every response (including errors).
  app.addHook('onSend', async (_request, reply, payload) => {
    applyCorsHeaders(reply);
    return payload;
  });

  app.options('*', async (_request, reply) => {
    applyCorsHeaders(reply);
    return reply.code(204).send();
  });

  app.get('/health', async () => ({
    status: 'ok',
    uptime: Math.floor(process.uptime()),
    upstreamProxy: Boolean(config.upstreamProxy),
    cacheTtlMs: config.cacheTtlMs,
    requestTimeoutMs: config.requestTimeoutMs
  }));

  app.get('/playlist/:file', async (request, reply) => {
    const file = String(request.params.file || '');
    if (!file.endsWith('.m3u8')) {
      return reply.code(404).send({ error: 'Not Found' });
    }

    if (config.apiKey) {
      const providedKey = extractApiKey(request);
      if (!timingSafeMatch(providedKey, config.apiKey)) {
        return reply.code(401).send({ error: 'Unauthorized: Ungültiger oder fehlender API-Key' });
      }
    }

    const channel = file.slice(0, -'.m3u8'.length);
    const rawCodecs = typeof request.query?.supported_codecs === 'string'
      ? request.query.supported_codecs.trim()
      : '';
    const supportedCodecs = CODECS_REGEX.test(rawCodecs) ? rawCodecs : 'av1,h265,h264';

    try {
      const result = await twitchService.getManifest(channel, supportedCodecs);

      reply.header('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
      reply.header('Cache-Control', 'no-store, no-cache, must-revalidate');
      reply.header('X-Cache', result.cached ? 'HIT' : 'MISS');
      return reply.code(200).send(result.m3u8);
    } catch (err) {
      if (err instanceof TwitchError) {
        request.log.warn({ channel, code: err.code, statusCode: err.statusCode }, err.message);
        return reply.code(err.statusCode).send({ error: err.message, code: err.code });
      }

      request.log.error({ err, channel }, 'Unerwarteter Fehler beim Abrufen des Manifests');
      return reply.code(502).send({ error: 'Upstream-Fehler bei Twitch' });
    }
  });

  app.addHook('onClose', async () => {
    cache.close();
    if (typeof dispatcher?.close === 'function') {
      await dispatcher.close();
    }
  });

  return { app, config, cache, dispatcher };
}

async function start() {
  const { app, config } = buildServer();

  const shutdown = async (signal) => {
    app.log.info({ signal }, 'Server wird sauber beendet...');
    await app.close();
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  try {
    await app.listen({ port: config.port, host: config.host });
    app.log.info(
      `Twitch Manifest-Proxy läuft auf http://${config.host}:${config.port} (Timeout: ${config.requestTimeoutMs}ms, Cache: ${config.cacheTtlMs}ms)`
    );
  } catch (err) {
    app.log.error(err, 'Serverstart fehlgeschlagen');
    process.exit(1);
  }
}

if (require.main === module) {
  start();
}

module.exports = {
  buildServer
};
