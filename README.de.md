🇩🇪 Deutsch | 🇬🇧 [English](README.md)

# Twitch Adblock

**1-Klick-Installation für Tampermonkey / Violentmonkey — kein eigener Server nötig.**

Twitch Adblock blockiert Pre-Roll- und Mid-Roll-Werbung direkt im Twitch-Player mit einem modernen Dark-Glassmorphism-UI. Das Script funktioniert sofort *out of the box* über einen lokalen Backup-Wasserfall und unterstützt optional einen selbst gehosteten 1080p60-Manifest-Proxy für Fortgeschrittene.

---

## 1-Klick-Installation (Kein Server nötig)

1. Installiere **[Tampermonkey](https://www.tampermonkey.net/)** oder **[Violentmonkey](https://violentmonkey.github.io/)** in deinem Browser (Chrome, Edge, Firefox oder Brave).
2. Klicke auf den folgenden Link und bestätige die Installation:

   👉 **[Twitch Adblock installieren (`twitch-adblock.user.js`)](https://raw.githubusercontent.com/GiginoTV/Twitch-Adblock/main/userscript/twitch-adblock.user.js)**

3. Öffne einen beliebigen Live-Stream auf `https://www.twitch.tv/` – fertig.

---

## Features

- **Nativer Schild-Button im Player & Dark-Glassmorphism Popover:** Sitzt direkt in der Twitch-Player-Leiste (blendet mit den Controls aus und funktioniert im Vollbild). Ein Klick öffnet Live-Status, Einstellungen und Banner-Vorschau.
- **Lokaler Multi-Profil-Wasserfall:** Schaltet bei Werbung automatisch auf werbefreie Backup-Streams über verschiedene Client-Profile (PS4, Android, TV, Picture-by-Picture, Web) um und springt danach nahtlos zurück.
- **Strikter Modus (Ad-Segment-Stripping):** Standardmäßig aktiv. Falls alle Backup-Profile selbst Werbung enthalten, werden Werbe-Segmente aus der Playlist entfernt und der Player kurz stummgeschaltet, bis echte Live-Segmente weiterlaufen.
- **Codec-Schutz gegen Fehler #4000:** Überwacht die Video-Codecs der Master-Playlist und verhindert Codec-Konflikte (z. B. H.264 vs. HEVC/AV1) im MediaSource-Buffer.
- **Multi-Tab-Isolierung:** Jeder Twitch-Tab nutzt eigene `BroadcastChannel`-IDs, sodass sich mehrere offene Tabs nicht gegenseitig beeinflussen.
- **Automatisches DE / EN-UI:** Passt die Sprache der Oberfläche automatisch an `navigator.language` an.

---

## Ehrliche Grenzen & Hinweise

- **2K / 1440p-Kanäle:** 2K/1440p-Streams (HEVC/AV1) werden standardmäßig voll unterstützt – ohne Warnmeldung im Qualitätsmenü. Der integrierte Codec-Schutz verhindert dabei zuverlässig Fehler `#4000` durch unpassende Backup-Codecs. Falls auf einem 2K-Kanal während Werbung nur wenige HEVC/AV1-Backups verfügbar sind, lässt sich im Player-Popover optional **H.264 erzwingen (max. 1080p, mehr Backups bei 2K)** aktivieren.
- **Kurze Pausen im Strikten Modus:** In Regionen mit sehr aggressiver Werbeeinbindung kann es vorkommen, dass jedes Backup-Profil ebenfalls Werbung erhält. Im Strikten Modus werden die Werbe-Segmente dann entfernt, wodurch der Stream kurz pausiert/stumm bleibt, bis der reguläre Stream weiterläuft. Wer das nicht möchte, kann den Strikten Modus jederzeit im Player-Popover deaktivieren.

---

## Optional für Fortgeschrittene: Eigener 1080p60 Manifest-Proxy (`/backend`)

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

Zur Aktivierung im Userscript klickst du im Twitch-Player auf das **Schild-Icon**, aktivierst **1080p-Proxy-Modus**, trägst **Proxy-URL** und **API-Key** ein und klickst auf **Speichern & Neu laden**. Bei einem Proxy-Fehler oder Timeout (`> 2500 ms`) fällt das Script automatisch auf den lokalen Adblock zurück.

---

## Lizenz

[MIT](LICENSE) © 2026 GiginoTV
