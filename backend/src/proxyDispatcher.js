const { Agent, ProxyAgent } = require('undici');
const { socksDispatcher } = require('fetch-socks');

/**
 * Builds an undici Dispatcher for direct, HTTP/HTTPS, or SOCKS4/5 upstream routing.
 */
function createUpstreamDispatcher(upstreamProxy, timeoutMs) {
  if (!upstreamProxy) {
    return new Agent({
      keepAliveTimeout: 30_000,
      keepAliveMaxTimeout: 60_000,
      connect: {
        timeout: timeoutMs
      }
    });
  }

  let parsed;
  try {
    parsed = new URL(upstreamProxy);
  } catch {
    throw new Error(`Ungültige UPSTREAM_PROXY-URL: "${upstreamProxy}"`);
  }

  const protocol = parsed.protocol.toLowerCase();

  if (protocol === 'http:' || protocol === 'https:') {
    return new ProxyAgent({
      uri: upstreamProxy,
      connectTimeout: timeoutMs,
      requestTls: {
        timeout: timeoutMs
      }
    });
  }

  if (protocol === 'socks5:' || protocol === 'socks5h:' || protocol === 'socks4:') {
    const socksType = protocol === 'socks4:' ? 4 : 5;
    const port = parsed.port ? Number.parseInt(parsed.port, 10) : 1080;
    const socksConfig = {
      type: socksType,
      host: parsed.hostname,
      port
    };

    if (parsed.username) {
      socksConfig.userId = decodeURIComponent(parsed.username);
    }
    if (parsed.password) {
      socksConfig.password = decodeURIComponent(parsed.password);
    }

    return socksDispatcher(socksConfig, {
      connect: {
        timeout: timeoutMs
      }
    });
  }

  throw new Error(
    `Nicht unterstütztes Proxy-Protokoll "${parsed.protocol}". Erlaubt sind http:, https:, socks5:, socks5h:, socks4:.`
  );
}

module.exports = {
  createUpstreamDispatcher
};
