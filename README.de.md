🇩🇪 Deutsch | 🇬🇧 [English](README.md)

# 🛡️ Twitch Adblock

**1-Klick-Installation für Tampermonkey / Violentmonkey — kein eigener Server nötig.**

Twitch Adblock blockiert Pre-Roll- und Mid-Roll-Werbung direkt im Twitch-Player mit einem modernen Dark-Glassmorphism-UI. Das Script funktioniert sofort *out of the box* über einen lokalen Multi-Profil-Backup-Wasserfall, Segment-Swap und striktes Ad-Segment-Blocking – optional ergänzt durch einen selbst gehosteten 1080p60-Manifest-Proxy für Fortgeschrittene.

---

## ⚡ 1-Klick-Installation (Kein Server nötig)

1. Installiere **[Tampermonkey](https://www.tampermonkey.net/)** oder **[Violentmonkey](https://violentmonkey.github.io/)** in deinem Browser (Chrome, Edge, Firefox oder Brave).
2. **Wichtig bei Chrome, Edge & Brave:** Öffne deine Browser-Erweiterungen (`chrome://extensions` oder `edge://extensions`), klicke bei Tampermonkey auf **Details** und aktiviere **Userscripts erlauben** (bzw. oben rechts den **Entwicklermodus**), damit das Script ausgeführt werden darf.
3. Klicke auf den folgenden Link und bestätige die Installation:

   👉 **[Twitch Adblock installieren (`twitch-adblock.user.js`)](https://raw.githubusercontent.com/GiginoTV/Twitch-Adblock/main/userscript/twitch-adblock.user.js)**

4. Öffne einen beliebigen Live-Stream auf `https://www.twitch.tv/` – fertig. *(Falls du später den optionalen 1080p-Proxy nutzt, einmalig die Domain-Freigabe in Tampermonkey mit **Immer erlauben** bestätigen.)*

---

## ✨ Features

- 🎨 **Nativer Schild-Button im Player & Dark-Glassmorphism Popover:** Sitzt direkt in der Twitch-Player-Leiste (blendet mit den Controls aus und funktioniert im Vollbild). Ein Klick öffnet Live-Status, Einstellungen und optionale Proxy-Konfiguration.
- 🔄 **Lokaler Multi-Profil-Wasserfall & Segment-Swap:** Schaltet bei Werbung automatisch auf werbefreie Backup-Streams über verschiedene anonyme Client-Profile (PS4, Android, TV, Picture-by-Picture, Web) um – oder tauscht einzelne saubere Live-Segmente aus – und springt danach nahtlos zurück.
- 🧱 **Strikter Modus (Werbesegmente hart blocken):** Standardmäßig aktiv. Falls alle Backup-Profile selbst Werbung enthalten, werden verbleibende Werbesegment-URLs direkt im Worker-`fetch` hart blockiert (bei intakter `#EXTINF`-Struktur, damit der Player niemals abstürzt) und `edge.ads.twitch.tv` unterdrückt.
- 🔇 **In-Player-Popup- & Display-Ad-Filter:** Blendet störende Abo-/Turbo-Popups und Display-Werbung direkt im Videoplayer aus, während der normale Abonnieren-Button unter dem Stream sichtbar bleibt.
- 🧩 **Codec-Schutz gegen Fehler `#4000`:** Überwacht die Video-Codecs der Master-Playlist und verhindert Codec-Konflikte (z. B. H.264 vs. HEVC/AV1) im MediaSource-Buffer.
- 🗂️ **Multi-Tab-Isolierung:** Jeder Twitch-Tab nutzt eigene `BroadcastChannel`-IDs (`TAB_ID`), sodass sich mehrere offene Tabs nicht gegenseitig beeinflussen.
- 🌍 **Automatisches DE / EN-UI:** Passt die Sprache der Oberfläche automatisch an `navigator.language` an.

---

## ⚠️ Ehrliche Grenzen & Hinweise

- **2K / 1440p-Kanäle:** 2K/1440p-Streams (HEVC/AV1) werden standardmäßig voll unterstützt – ohne Warnmeldung im Qualitätsmenü. Der integrierte Codec-Schutz verhindert dabei zuverlässig Fehler `#4000` durch unpassende Backup-Codecs. Falls auf einem 2K-Kanal während Werbung nur wenige HEVC/AV1-Backups verfügbar sind, lässt sich im Player-Popover optional **H.264 erzwingen (max. 1080p, mehr Backups bei 2K)** aktivieren.
- **Strikter Modus bei aggressiven Werbewellen:** In Regionen mit sehr aggressiver Werbeeinbindung kann es vorkommen, dass jedes Backup-Profil ebenfalls Werbung erhält. Im Strikten Modus werden die Werbesegmente dann hart blockiert, wodurch der Stream kurz pausieren/stumm bleiben kann, bis wieder echte Live-Segmente kommen. Wer das nicht möchte, kann den Strikten Modus jederzeit im Player-Popover deaktivieren.

---

## 🚀 Optional für Fortgeschrittene: Eigener 1080p60 Manifest-Proxy (`/backend`)

Wer auf jedem Kanal dauerhaft **1080p60** ohne lokale Backup-Umschaltung erzwingen möchte, kann das enthaltene Node.js-Backend in einer werbefreien Region selbst hosten. Dabei laufen ausschließlich die `.m3u8`-Manifeste über den Proxy; Videosegmente (`.ts`/`.m4s`) lädt der Browser weiterhin direkt von Twitch.

### Einrichtung

```bash
cd backend
npm install
cp .env.example .env
```

Passe in `backend/.env` mindestens `API_KEY` (sowie optional `UPSTREAM_PROXY` für HTTP/HTTPS/SOCKS5) an.

Server starten:

```bash
cd backend
npm start
# oder mit PM2:
pm2 start ecosystem.config.js
```

> **HTTPS-Hinweis:** Auf `https://www.twitch.tv` blockieren Browser unsichere `http://`-Anfragen an externe Domains. Schalte auf einem VPS einen Reverse Proxy mit HTTPS (z. B. Caddy oder Nginx + Certbot) vor Node.js.

Zur Aktivierung im Userscript klickst du im Twitch-Player auf das **Schild-Icon**, aktivierst **1080p-Proxy-Modus**, trägst **Proxy-URL** und **API-Key** ein und klickst auf **Anwenden & Neu laden**. Bei einem Proxy-Fehler oder Timeout (`> 2500 ms`) fällt das Script automatisch auf den lokalen Adblock zurück.

---

## 🐛 Fehlerberichte & Feedback

Einen Bug gefunden, ein Stream mit durchrutschender Werbung oder ein Player-Problem? Öffne bitte ein **[Issue auf GitHub](https://github.com/GiginoTV/Twitch-Adblock/issues)** und gib Folgendes an:

- **Kanalname** und ob es eine Pre-Roll- oder Mid-Roll-Werbung war
- **Browser- & Tampermonkey-Version**
- **Aktive Einstellungen** aus dem Popover (z. B. Strikter Modus, Player-Popups ausblenden, H.264 erzwingen, Proxy-Modus)
- **Konsolen-Logs** (falls möglich mit aktiviertem *Debug-Logging* im Popover)

---

---

## 📄 Lizenz

[MIT](LICENSE) © 2026 GiginoTV
