require('dotenv/config');

const MAX_TWITCH_TIMEOUT_MS = 2500;

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Loads and validates backend configuration from environment variables.
 * Supports optional overrides for isolated unit tests.
 */
function loadConfig(overrides = {}) {
  const env = { ...process.env, ...overrides };
  const rawTimeout = parsePositiveInt(env.REQUEST_TIMEOUT_MS, 2400);

  return {
    port: parsePositiveInt(env.PORT, 3000),
    host: env.HOST || '0.0.0.0',
    logLevel: env.LOG_LEVEL || 'info',
    apiKey: typeof env.API_KEY === 'string' ? env.API_KEY.trim() : 'changeme-secret-key',
    twitchClientId: env.TWITCH_CLIENT_ID || 'kimne78kx3ncx6brgo4mv6wki5h1ko',
    playerType: env.PLAYER_TYPE || 'site',
    playerPlatform: env.PLAYER_PLATFORM || 'web',
    upstreamProxy: typeof env.UPSTREAM_PROXY === 'string' ? env.UPSTREAM_PROXY.trim() : '',
    cacheTtlMs: parsePositiveInt(env.CACHE_TTL_MS, 4000),
    requestTimeoutMs: Math.min(rawTimeout, MAX_TWITCH_TIMEOUT_MS)
  };
}

module.exports = {
  loadConfig,
  MAX_TWITCH_TIMEOUT_MS
};
