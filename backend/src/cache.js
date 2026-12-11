/**
 * Lightweight in-memory TTL cache with in-flight request deduplication
 * to prevent duplicate upstream Twitch GQL/Usher requests per channel.
 */
class ManifestCache {
  constructor(defaultTtlMs = 4000) {
    this.defaultTtlMs = defaultTtlMs;
    this.store = new Map();
    this.inFlight = new Map();

    // Periodic cleanup of expired entries so memory stays bounded.
    this.cleanupTimer = setInterval(() => {
      const now = Date.now();
      for (const [key, entry] of this.store.entries()) {
        if (entry.expiresAt <= now) {
          this.store.delete(key);
        }
      }
    }, Math.max(this.defaultTtlMs, 5000));

    if (typeof this.cleanupTimer.unref === 'function') {
      this.cleanupTimer.unref();
    }
  }

  get(key) {
    const entry = this.store.get(key);
    if (!entry) return null;

    if (entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return null;
    }

    return entry.value;
  }

  set(key, value, ttlMs = this.defaultTtlMs) {
    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttlMs
    });
  }

  /**
   * Returns cached manifest if fresh, otherwise coalesces concurrent fetches
   * for the same key into a single upstream call.
   */
  async getOrFetch(key, fetcher) {
    const cached = this.get(key);
    if (cached !== null) {
      return { value: cached, cached: true };
    }

    let pending = this.inFlight.get(key);
    if (!pending) {
      pending = (async () => {
        try {
          const result = await fetcher();
          this.set(key, result);
          return result;
        } finally {
          this.inFlight.delete(key);
        }
      })();
      this.inFlight.set(key, pending);
    }

    const value = await pending;
    return { value, cached: false };
  }

  clear() {
    this.store.clear();
    this.inFlight.clear();
  }

  close() {
    clearInterval(this.cleanupTimer);
    this.clear();
  }
}

module.exports = {
  ManifestCache
};
