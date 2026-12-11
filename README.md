🇬🇧 English | 🇩🇪 [Deutsch](README.de.md)

# Twitch Adblock

**1-Click Install for Tampermonkey / Violentmonkey — no server required.**

Twitch Adblock blocks pre-roll and mid-roll ads directly in the Twitch player with a native Dark-Glassmorphism UI. It works out of the box using a local multi-profile backup waterfall, and optionally supports a self-hosted 1080p60 manifest proxy for advanced users.

---

## 1-Click Installation (No Server Required)

1. Install **[Tampermonkey](https://www.tampermonkey.net/)** or **[Violentmonkey](https://violentmonkey.github.io/)** in your browser (Chrome, Edge, Firefox, or Brave).
2. Click the install link below and confirm the installation:

   👉 **[Install Twitch Adblock (`twitch-adblock.user.js`)](https://raw.githubusercontent.com/GiginoTV/Twitch-Adblock/main/userscript/twitch-adblock.user.js)**

3. Open any live stream on `https://www.twitch.tv/` — you are ready to go.

---

## Features

- **Native Player Shield Button & Dark-Glassmorphism Popover:** Integrates directly into the Twitch player control bar (hides automatically with controls, works in fullscreen). Click the shield icon to check live status, toggle options, or preview the banner.
- **Local Multi-Profile Waterfall:** Automatically switches to ad-free backup streams across multiple anonymous client profiles (PS4, Android, TV, Picture-by-Picture, Web) during ad breaks and returns seamlessly to the main stream afterward.
- **Strict Mode (Ad-Segment Stripping):** Enabled by default. If all backup profiles carry ads, ad segments are stripped from the playlist and the player mutes temporarily until live segments resume—so you never see ads.
- **Codec Protection Against Error #4000:** Tracks active video codecs from the master playlist and prevents mismatched codecs (e.g. H.264 vs. HEVC/AV1) from breaking the MediaSource buffer.
- **Multi-Tab Isolation:** Uses tab-scoped `BroadcastChannel` IDs so multiple open Twitch tabs never interfere with each other.
- **Automatic DE / EN UI:** Automatically adapts to German or English based on `navigator.language`.

---

## Honest Limitations & Notes

- **2K / 1440p Channels:** 2K/1440p streams (HEVC/AV1) are fully supported out of the box—no forced downscaling and no player quality warning. The built-in codec guard tracks the active stream codec and prevents mismatched backups from causing Error `#4000`. If a 2K channel has fewer HEVC/AV1 backup streams available during ads, you can optionally enable **Force H.264 (1080p max, more backups on 2K)** in the player popover.
- **Strict Mode Pauses:** In regions with very aggressive ad stitching where every backup profile also receives ads, Strict Mode strips the ad segments instead of showing ads. This can cause a brief playback pause/mute until the live stream segments continue. You can disable Strict Mode anytime in the player popover if you prefer falling back to the original stream.

---

## Optional (Advanced): Self-Hosted 1080p60 Manifest Proxy (`/backend`)

If you want forced **1080p60** on every channel without relying on local backup profiles, you can host the included Node.js manifest proxy in an ad-free region. Only `.m3u8` manifests are proxied; video segments (`.ts`/`.m4s`) continue loading directly from Twitch CDN.

### Setup

```bash
cd backend
npm install
cp .env.example .env
```

Edit `backend/.env` and set a strong `API_KEY` (and optionally `UPSTREAM_PROXY` for HTTP/HTTPS/SOCKS5).

Start the server:

```bash
cd backend
npm start
# or with PM2:
pm2 start ecosystem.config.js
```

> **HTTPS Note:** Browsers on `https://www.twitch.tv` block insecure `http://` requests to external domains. Put a reverse proxy with HTTPS (such as Caddy or Nginx + Certbot) in front of Node.js when hosting on a VPS.

To enable the proxy in the userscript, click the **Shield icon** in the Twitch player, turn on **1080p Proxy Mode**, enter your **Proxy URL** and **API Key**, and click **Save & Reload**. If the proxy ever times out (`> 2500 ms`) or fails, the script automatically falls back to local ad blocking.

---

## License

[MIT](LICENSE) © 2026 GiginoTV
