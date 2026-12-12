🇬🇧 English | 🇩🇪 [Deutsch](README.de.md)

# 🛡️ Twitch Adblock

**1-Click Install for Tampermonkey / Violentmonkey — no server required.**

Twitch Adblock blocks pre-roll and mid-roll ads directly in the Twitch player with a native Dark-Glassmorphism UI. It works out of the box using a local multi-profile backup waterfall, segment-level swapping, and strict ad-segment blocking, while optionally supporting a self-hosted 1080p60 manifest proxy for advanced users.

---

## ⚡ 1-Click Installation (No Server Required)

1. Install **[Tampermonkey](https://www.tampermonkey.net/)** or **[Violentmonkey](https://violentmonkey.github.io/)** in your browser (Chrome, Edge, Firefox, or Brave).
2. **Important for Chrome, Edge & Brave:** Open your browser's extensions page (`chrome://extensions` or `edge://extensions`), click **Details** on Tampermonkey, and enable **Allow User Scripts** (or **Developer mode** in the top right) so the script is allowed to run.
3. Click the link below and confirm the installation:

   👉 **[Install Twitch Adblock (`twitch-adblock.user.js`)](https://raw.githubusercontent.com/GiginoTV/Twitch-Adblock/main/userscript/twitch-adblock.user.js)**

4. Open any live stream on `https://www.twitch.tv/` – done. *(If you later enable the optional 1080p proxy, confirm the domain connection prompt in Tampermonkey once with **Always allow**.)*

---

## ✨ Features

- 🎨 **Native Player Shield Button & Dark-Glassmorphism Popover:** Integrates directly into the Twitch player control bar (hides automatically with controls, works in fullscreen). Click the shield icon to check live status, toggle options, or configure an optional proxy.
- 🔄 **Local Multi-Profile Waterfall & Segment-Swap:** Automatically switches to ad-free backup streams across multiple anonymous client profiles (PS4, Android, TV, Picture-by-Picture, Web) during ad breaks—or swaps individual clean live segments—and returns seamlessly to the main stream afterward.
- 🧱 **Strict Mode (Hard-Block Ad Segments):** Enabled by default. If every backup profile carries ads, remaining ad-segment URLs are hard-blocked directly in the worker `fetch` (while keeping the `#EXTINF` playlist structure intact so the player never crashes) and `edge.ads.twitch.tv` tracking/display requests are suppressed.
- 🔇 **In-Player Promo & Display Ad Filter:** Hides intrusive in-player subscribe/Turbo popups and display ad banners without touching the regular subscribe button below the stream.
- 🧩 **Codec Protection Against Error `#4000`:** Tracks active video codecs from the master playlist and prevents mismatched backups (e.g. H.264 vs. HEVC/AV1) from breaking the MediaSource buffer.
- 🗂️ **Multi-Tab Isolation:** Uses tab-scoped `BroadcastChannel` IDs (`TAB_ID`) so multiple open Twitch tabs never interfere with each other.
- 🌍 **Automatic DE / EN UI:** Automatically adapts to German or English based on `navigator.language`.

---

## ⚠️ Honest Limitations & Notes

- **2K / 1440p Channels:** 2K/1440p streams (HEVC/AV1) are fully supported out of the box—no forced downscaling and no player quality warning. The built-in codec guard tracks the active stream codec and prevents mismatched backups from causing Error `#4000`. If a 2K channel has fewer HEVC/AV1 backup streams available during ads, you can optionally enable **Force H.264 (1080p max, more backups on 2K)** in the player popover.
- **Strict Mode During Heavy Regional Ad Waves:** In regions with very aggressive ad stitching where every backup profile also receives ads, Strict Mode hard-blocks the ad segments instead of playing ads. This can cause a brief playback pause/mute until live segments resume. You can disable Strict Mode anytime in the player popover if you prefer a silent fallback.

---

## 🚀 Optional (Advanced): Self-Hosted 1080p60 Manifest Proxy (`/backend`)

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

To enable the proxy in the userscript, click the **Shield icon** in the Twitch player, turn on **1080p Proxy Mode**, enter your **Proxy URL** and **API Key**, and click **Apply & Reload**. If the proxy ever times out (`> 2500 ms`) or fails, the script automatically falls back to local ad blocking.

---

## 🐛 Bug Reports & Feedback

Found a bug, a stream with ads slipping through, or a player issue? Please open an **[Issue on GitHub](https://github.com/GiginoTV/Twitch-Adblock/issues)** and include:

- **Channel name** and whether it was a pre-roll or mid-roll ad
- **Browser & Tampermonkey version**
- **Active settings** from the popover (e.g. Strict Mode, hide player popups, force H.264, Proxy Mode)
- **Console logs** (ideally with *Debug Logging* enabled in the popover)

---

## 📄 License

[MIT](LICENSE) © 2026 GiginoTV
