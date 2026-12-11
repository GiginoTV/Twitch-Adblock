const crypto = require('node:crypto');
const { fetch: undiciFetch } = require('undici');

const TWITCH_GQL_URL = 'https://gql.twitch.tv/gql';
const TWITCH_USHER_BASE = 'https://usher.ttvnw.net/api/channel/hls';
const CHANNEL_REGEX = /^[a-z0-9_]{1,25}$/;
const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const PLAYBACK_ACCESS_TOKEN_QUERY = `
query PlaybackAccessToken_Template($login: String!, $isLive: Boolean!, $vodID: ID!, $isVod: Boolean!, $playerType: String!, $platform: String!) {
  streamPlaybackAccessToken(channelName: $login, params: {platform: $platform, playerBackend: "mediaplayer", playerType: $playerType}) @include(if: $isLive) {
    value
    signature
    authorization {
      isForbidden
      forbiddenReasonCode
    }
    __typename
  }
  videoPlaybackAccessToken(id: $vodID, params: {platform: $platform, playerBackend: "mediaplayer", playerType: $playerType}) @include(if: $isVod) {
    value
    signature
    __typename
  }
}
`.trim();

class TwitchError extends Error {
  constructor(message, statusCode = 502, code = 'TWITCH_UPSTREAM_ERROR') {
    super(message);
    this.name = 'TwitchError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

function generateDeviceId() {
  return crypto.randomBytes(16).toString('hex');
}

function isAbortError(err) {
  return (
    err?.name === 'AbortError' ||
    err?.name === 'TimeoutError' ||
    err?.code === 'ABORT_ERR' ||
    err?.message === 'TWITCH_TIMEOUT'
  );
}

/**
 * Creates the Twitch GQL + Usher manifest service using a shared undici dispatcher.
 */
function createTwitchService({ config, cache, dispatcher, fetchImpl = undiciFetch }) {
  async function fetchPlaybackAccessToken(channel, signal) {
    const response = await fetchImpl(TWITCH_GQL_URL, {
      method: 'POST',
      dispatcher,
      signal,
      headers: {
        'Client-ID': config.twitchClientId,
        'Content-Type': 'application/json',
        'Device-Id': generateDeviceId(),
        'User-Agent': DEFAULT_USER_AGENT
      },
      body: JSON.stringify({
        operationName: 'PlaybackAccessToken_Template',
        query: PLAYBACK_ACCESS_TOKEN_QUERY,
        variables: {
          isLive: true,
          login: channel,
          isVod: false,
          vodID: '',
          playerType: config.playerType,
          platform: config.playerPlatform
        }
      })
    });

    if (!response.ok) {
      throw new TwitchError(
        `Twitch GQL antwortete mit Status ${response.status}`,
        502,
        'TWITCH_GQL_HTTP_ERROR'
      );
    }

    let payload;
    try {
      payload = await response.json();
    } catch {
      throw new TwitchError('Ungültige JSON-Antwort von Twitch GQL', 502, 'TWITCH_GQL_INVALID_JSON');
    }

    if (Array.isArray(payload?.errors) && payload.errors.length > 0) {
      throw new TwitchError(
        `Twitch GQL Fehler: ${payload.errors[0]?.message || 'Unbekannt'}`,
        502,
        'TWITCH_GQL_ERROR'
      );
    }

    const tokenData = payload?.data?.streamPlaybackAccessToken;
    if (!tokenData) {
      throw new TwitchError(
        `Kanal "${channel}" ist offline oder existiert nicht`,
        404,
        'CHANNEL_OFFLINE'
      );
    }

    if (tokenData.authorization?.isForbidden) {
      throw new TwitchError(
        `Zugriff verweigert (${tokenData.authorization.forbiddenReasonCode || 'FORBIDDEN'})`,
        403,
        'STREAM_FORBIDDEN'
      );
    }

    if (!tokenData.value || !tokenData.signature) {
      throw new TwitchError('Twitch GQL lieferte ein unvollständiges Token', 502, 'INVALID_TOKEN');
    }

    return {
      value: tokenData.value,
      signature: tokenData.signature
    };
  }

  async function fetchMasterPlaylist(channel, token, supportedCodecs, signal) {
    const params = new URLSearchParams({
      allow_source: 'true',
      allow_audio_only: 'true',
      allow_spectre: 'true',
      fast_bread: 'true',
      player: 'twitchweb',
      playlist_include_framerate: 'true',
      reassignments_supported: 'true',
      supported_codecs: supportedCodecs,
      p: String(Math.floor(Math.random() * 9_999_999)),
      sig: token.signature,
      token: token.value
    });

    const usherUrl = `${TWITCH_USHER_BASE}/${encodeURIComponent(channel)}.m3u8?${params.toString()}`;
    const response = await fetchImpl(usherUrl, {
      method: 'GET',
      dispatcher,
      signal,
      headers: {
        'User-Agent': DEFAULT_USER_AGENT,
        Accept: 'application/vnd.apple.mpegurl, application/x-mpegURL, */*'
      }
    });

    if (response.status === 404) {
      throw new TwitchError(
        `Kanal "${channel}" ist offline oder nicht verfügbar`,
        404,
        'CHANNEL_OFFLINE'
      );
    }

    if (!response.ok) {
      throw new TwitchError(
        `Twitch Usher antwortete mit Status ${response.status}`,
        502,
        'TWITCH_USHER_HTTP_ERROR'
      );
    }

    const body = await response.text();
    if (!body || !body.trimStart().startsWith('#EXTM3U')) {
      throw new TwitchError(
        'Twitch Usher lieferte kein gültiges HLS-Manifest (#EXTM3U fehlt)',
        502,
        'INVALID_MANIFEST'
      );
    }

    return body;
  }

  async function getManifest(rawChannel, supportedCodecs = 'av1,h265,h264') {
    const channel = String(rawChannel || '').trim().toLowerCase();
    if (!CHANNEL_REGEX.test(channel)) {
      throw new TwitchError('Ungültiger Kanalname', 400, 'INVALID_CHANNEL');
    }

    const cacheKey = `${channel}:${supportedCodecs}`;

    const { value, cached } = await cache.getOrFetch(cacheKey, async () => {
      const controller = new AbortController();
      const timeoutTimer = setTimeout(() => {
        controller.abort(new TwitchError('Zeitlimit für Twitch-Anfrage überschritten', 504, 'TWITCH_TIMEOUT'));
      }, config.requestTimeoutMs);

      try {
        const token = await fetchPlaybackAccessToken(channel, controller.signal);
        return await fetchMasterPlaylist(channel, token, supportedCodecs, controller.signal);
      } catch (err) {
        if (err instanceof TwitchError) {
          throw err;
        }
        if (isAbortError(err) || controller.signal.aborted) {
          throw new TwitchError(
            `Zeitlimit für Twitch-Anfrage überschritten (${config.requestTimeoutMs} ms)`,
            504,
            'TWITCH_TIMEOUT'
          );
        }
        throw new TwitchError(
          `Netzwerkfehler bei Twitch-Anfrage: ${err.message}`,
          502,
          'TWITCH_NETWORK_ERROR'
        );
      } finally {
        clearTimeout(timeoutTimer);
      }
    });

    return {
      channel,
      m3u8: value,
      cached
    };
  }

  return {
    getManifest
  };
}

module.exports = {
  createTwitchService,
  TwitchError,
  CHANNEL_REGEX
};
