// ==UserScript==
// @name         Twitch Adblock
// @namespace    https://github.com/GiginoTV/Twitch-Adblock
// @version      1.2.6
// @description  Blocks Twitch ads natively with a clean Dark-Glassmorphism player UI. Works out of the box without a server, with optional self-hosted proxy support.
// @description:de Blockiert Twitch-Werbung direkt im Player mit modernem Dark-Glassmorphism-UI. Funktioniert sofort ohne eigenen Server, optional mit eigenem Proxy.
// @author       GiginoTV
// @license      MIT
// @homepageURL  https://github.com/GiginoTV/Twitch-Adblock
// @supportURL   https://github.com/GiginoTV/Twitch-Adblock/issues
// @updateURL    https://raw.githubusercontent.com/GiginoTV/Twitch-Adblock/main/userscript/twitch-adblock.user.js
// @downloadURL  https://raw.githubusercontent.com/GiginoTV/Twitch-Adblock/main/userscript/twitch-adblock.user.js
// @match        https://www.twitch.tv/*
// @match        https://player.twitch.tv/*
// @run-at       document-start
// @grant        unsafeWindow
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @connect      gql.twitch.tv
// @connect      usher.ttvnw.net
// @connect      ttvnw.net
// ==/UserScript==

(function () {
  'use strict';

  const pageWindow = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;

  if (pageWindow.__TWITCH_HYBRID_ADBLOCK_ACTIVE__) {
    return;
  }
  pageWindow.__TWITCH_HYBRID_ADBLOCK_ACTIVE__ = true;

  function getChannelFromLocation() {
    const reserved = new Set([
      'directory',
      'videos',
      'settings',
      'subscriptions',
      'inventory',
      'drops',
      'wallet',
      'turbo',
      'p',
      'u',
      'downloads',
      'jobs',
      'search',
      'moderator'
    ]);

    try {
      const parts = String(pageWindow.location.pathname || '')
        .split('/')
        .filter(Boolean);
      if (parts.length === 0) return '';

      let candidate = parts[0].toLowerCase();
      if (candidate === 'popout' && parts[1]) {
        candidate = parts[1].toLowerCase();
      }
      if (reserved.has(candidate) || !/^[a-z0-9_]{1,25}$/.test(candidate)) {
        return '';
      }
      return candidate;
    } catch {
      return '';
    }
  }

  const TAB_ID =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2) + Date.now().toString(36);

  // ============================================================================
  // KONFIGURATION (über das Player-Popover anpassbar – kein Code-Editieren nötig)
  // ============================================================================
  const CONFIG = {
    TAB_ID,
    PROXY_ENABLED: Boolean(GM_getValue('proxy_enabled', false)),
    PROXY_URL: String(GM_getValue('proxy_url', '')).trim(),
    API_KEY: String(GM_getValue('api_key', '')).trim(),
    TIMEOUT_MS: Number(GM_getValue('timeout_ms', 2500)) || 2500,
    SHOW_STATUS_BADGE: Boolean(GM_getValue('show_status_badge', true)),
    STRICT_MODE: Boolean(GM_getValue('strict_mode', true)),
    HIDE_PLAYER_POPUPS: Boolean(GM_getValue('hide_player_popups', true)),
    FORCE_H264_COMPAT: Boolean(GM_getValue('force_h264_compat', false)),
    DEBUG_MODE: Boolean(GM_getValue('debug_mode', false)),
    BACKUP_PROFILES: [
      { tag: 'android-mobile-feed', clientId: 'kd1unb4b3q4t58fwlpcbzcbnm76a8fp', platform: 'android', playerType: 'mobile_feed', allowSource: true, useGmFetch: true },
      { tag: 'web-popout', clientId: 'kimne78kx3ncx6brgo4mv6wki5h1ko', platform: 'web', playerType: 'popout', allowSource: true, useGmFetch: false, omitCredentials: true },
      { tag: 'web-mobile', clientId: 'kimne78kx3ncx6brgo4mv6wki5h1ko', platform: 'web', playerType: 'mobile_web', allowSource: true, useGmFetch: false, omitCredentials: true },
      { tag: 'web-pbp-auth', clientId: 'kimne78kx3ncx6brgo4mv6wki5h1ko', platform: 'web', playerType: 'picture-by-picture', allowSource: true, useGmFetch: false },
      { tag: 'web-pbp-anon', clientId: 'kimne78kx3ncx6brgo4mv6wki5h1ko', platform: 'web', playerType: 'picture-by-picture', allowSource: true, useGmFetch: false, omitCredentials: true },
      { tag: 'android-app', clientId: 'kd1unb4b3q4t58fwlpcbzcbnm76a8fp', platform: 'android', playerType: 'picture-by-picture', allowSource: true, useGmFetch: true },
      { tag: 'android-app', clientId: 'kd1unb4b3q4t58fwlpcbzcbnm76a8fp', platform: 'android', playerType: 'site', allowSource: true, useGmFetch: true },
      { tag: 'tv-client', clientId: 'ue6666qo983tsx6so1t0vnawi233wa', platform: 'web', playerType: 'embed', allowSource: false, useGmFetch: true },
      { tag: 'web', clientId: 'kimne78kx3ncx6brgo4mv6wki5h1ko', platform: 'web', playerType: 'autoplay', allowSource: false, useGmFetch: true },
      { tag: 'web', clientId: 'kimne78kx3ncx6brgo4mv6wki5h1ko', platform: 'web', playerType: 'frontpage', allowSource: true, useGmFetch: false, omitCredentials: true },
      { tag: 'web', clientId: 'kimne78kx3ncx6brgo4mv6wki5h1ko', platform: 'web', playerType: 'embed', allowSource: false, useGmFetch: true },
      { tag: 'web', clientId: 'kimne78kx3ncx6brgo4mv6wki5h1ko', platform: 'web', playerType: 'channel_home_live', allowSource: true, useGmFetch: false, omitCredentials: true }
    ],
    TWITCH_CLIENT_ID: 'kimne78kx3ncx6brgo4mv6wki5h1ko',
    INITIAL_CHANNEL: getChannelFromLocation()
  };

  // ============================================================================
  // I18N (automatisch DE / EN anhand navigator.language)
  // ============================================================================
  const UI_LANG = /^de\b/i.test(String(navigator.language || '')) ? 'de' : 'en';
  const I18N = {
    de: {
      btnTitle: 'Twitch Adblock',
      btnAria: 'Twitch Adblock Einstellungen',
      closeAria: 'Schließen',
      channel: 'Kanal',
      status: 'Status',
      quality: 'Qualität',
      ready: 'Bereit',
      activeBlocking: 'Aktiv (Werbung blockiert)',
      activeProxy: 'Aktiv (1080p Proxy)',
      bannerBlocking: 'Werbung wird blockiert',
      adBreakEnded: 'Werbung zu Ende',
      bannerProxy: '1080p Proxy aktiv',
      proxyMode: '1080p-Proxy-Modus',
      proxyUrl: 'Proxy-URL',
      apiKey: 'API-Key',
      apiKeyPlaceholder: 'Optionaler API-Key',
      showBanner: 'Werbe-Banner anzeigen',
      strictMode: 'Strikter Modus (Werbesegmente hart blocken)',
      hidePlayerPopups: 'Player-Popups & Banner ausblenden',
      popupsEnabled: 'Player-Popups ausgeblendet',
      popupsDisabled: 'Player-Popups wieder sichtbar',
      forceH264: 'H.264 erzwingen (max. 1080p, mehr Backups bei 2K)',
      forceH264ReloadHint: 'Zum Anwenden bitte "Anwenden & Neu laden" klicken.',
      debugMode: 'Debug-Logging',
      saveReload: 'Anwenden & Neu laden',
      bannerEnabled: 'Werbe-Banner aktiviert',
      bannerDisabled: 'Werbe-Banner deaktiviert',
      no2kBackupHint: "2K-Stream ohne 2K-Backup – 'H.264 erzwingen' im Menü aktivieren für werbefreie Backups",
      error4000H264Hint: "Codec-Fehler #4000 erkannt – 'H.264 erzwingen' im Menü aktivieren für ältere GPUs",
      invalidProxyUrl: 'Bitte eine gültige Proxy-URL eingeben.',
      savedReloading: 'Gespeichert – Seite wird neu geladen...'
    },
    en: {
      btnTitle: 'Twitch Adblock',
      btnAria: 'Twitch Adblock Settings',
      closeAria: 'Close',
      channel: 'Channel',
      status: 'Status',
      quality: 'Quality',
      ready: 'Ready',
      activeBlocking: 'Active (Blocking ads)',
      activeProxy: 'Active (1080p Proxy)',
      bannerBlocking: 'Blocking ads',
      adBreakEnded: 'Ad break ended',
      bannerProxy: '1080p Proxy active',
      proxyMode: '1080p Proxy Mode',
      proxyUrl: 'Proxy URL',
      apiKey: 'API Key',
      apiKeyPlaceholder: 'Optional API Key',
      showBanner: 'Show ad banner',
      strictMode: 'Strict Mode (Hard-block ad segments)',
      hidePlayerPopups: 'Hide player popups & banners',
      popupsEnabled: 'Player popups hidden',
      popupsDisabled: 'Player popups visible again',
      forceH264: 'Force H.264 (1080p max, more backups on 2K)',
      forceH264ReloadHint: 'Click "Apply & Reload" to apply.',
      debugMode: 'Debug Logging',
      saveReload: 'Apply & Reload',
      bannerEnabled: 'Ad banner enabled',
      bannerDisabled: 'Ad banner disabled',
      no2kBackupHint: "2K stream has no 2K backup – enable 'Force H.264' in menu for ad-free backups",
      error4000H264Hint: "Codec error #4000 detected – enable 'Force H.264' in menu for older GPUs",
      invalidProxyUrl: 'Please enter a valid Proxy URL.',
      savedReloading: 'Saved – reloading page...'
    }
  };
  function t(key) {
    return (I18N[UI_LANG] && I18N[UI_LANG][key]) || I18N.en[key] || key;
  }

  // ============================================================================
  // RELEASE UI: SHIELD-BUTTON, AUTO-FADE TOAST & GLASSMORPHISM POPOVER
  // ============================================================================
  const STATUS_CHANNEL_NAME = `twitch-hybrid-adblock-status-${TAB_ID}`;
  const GM_BRIDGE_CHANNEL_NAME = `twitch-adblock-gm-bridge-${TAB_ID}`;
  let mainStatusChannel = null;
  let lastStatus = { mode: 'idle', label: '', resolution: '' };
  let lastBackupResolution = '';
  let shieldBtnEl = null;
  let toastEl = null;
  let toastTimer = null;
  let popoverEl = null;
  let popoverOpen = false;
  let uiMountQueued = false;

  const SHIELD_SVG =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M12 2.5L4.5 5.8v5.5c0 4.9 3.2 9.4 7.5 10.7 4.3-1.3 7.5-5.8 7.5-10.7V5.8L12 2.5z"/>' +
    '<path d="M9.2 12.1l1.9 1.9 3.8-4"/>' +
    '</svg>';

  function getPlayerContainer() {
    return (
      document.querySelector('.video-player__container') ||
      document.querySelector('[data-a-target="video-player"]')
    );
  }

  function injectUiStyles() {
    if (document.getElementById('tw-hab-styles')) return;
    const host = document.head || document.documentElement;
    if (!host) return;

    const style = document.createElement('style');
    style.id = 'tw-hab-styles';
    style.textContent = `
      @keyframes tw-hab-pulse {
        0%, 100% { transform: scale(1); box-shadow: 0 0 6px rgba(191, 148, 255, 0.85); }
        50% { transform: scale(1.22); box-shadow: 0 0 11px rgba(191, 148, 255, 1); }
      }
      .tw-hab-btn {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 30px;
        height: 30px;
        padding: 0;
        border: 0;
        border-radius: 4px;
        background: transparent;
        color: #efeff1;
        cursor: pointer;
        transition: background-color 0.15s ease, color 0.15s ease;
      }
      .tw-hab-btn:hover {
        background: rgba(255, 255, 255, 0.14);
        color: #ffffff;
      }
      .tw-hab-btn--floating {
        position: absolute;
        bottom: 54px;
        right: 14px;
        z-index: 10000;
        width: 34px;
        height: 34px;
        border-radius: 999px;
        background: rgba(16, 16, 20, 0.72);
        backdrop-filter: blur(10px);
        border: 1px solid rgba(255, 255, 255, 0.14);
      }
      .tw-hab-dot {
        position: absolute;
        top: 4px;
        right: 4px;
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: #00f593;
        box-shadow: 0 0 6px rgba(0, 245, 147, 0.75);
        border: 1.5px solid rgba(14, 14, 16, 0.9);
        transition: background-color 0.2s ease, box-shadow 0.2s ease;
      }
      .tw-hab-btn[data-state="backup"] .tw-hab-dot {
        background: #bf94ff;
        animation: tw-hab-pulse 1.6s ease-in-out infinite;
      }
      .tw-hab-btn[data-state="proxy"] .tw-hab-dot {
        background: #00f593;
        box-shadow: 0 0 8px rgba(0, 245, 147, 0.95);
      }
      .tw-hab-toast {
        position: absolute;
        bottom: 60px;
        left: 16px;
        z-index: 10000;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 8px 13px;
        border-radius: 12px;
        background: rgba(15, 16, 22, 0.78);
        backdrop-filter: blur(22px) saturate(185%);
        -webkit-backdrop-filter: blur(22px) saturate(185%);
        border: 1px solid rgba(255, 255, 255, 0.16);
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 12px 32px rgba(0, 0, 0, 0.55);
        color: #f7f7f8;
        font-family: Inter, Roobert, "Helvetica Neue", Helvetica, Arial, sans-serif;
        font-size: 12px;
        font-weight: 600;
        line-height: 1.2;
        pointer-events: none;
        user-select: none;
        opacity: 0;
        transform: translateY(8px);
        transition: opacity 0.24s ease, transform 0.24s ease;
      }
      .tw-hab-toast.is-visible {
        opacity: 1;
        transform: translateY(0);
      }
      .tw-hab-toast[data-state="backup"] svg { color: #bf94ff; }
      .tw-hab-toast[data-state="proxy"] svg { color: #00f593; }
      .tw-hab-toast[data-state="ended"] svg { color: #00f593; }
      .tw-hab-toast-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: #bf94ff;
        flex-shrink: 0;
        display: none;
      }
      .tw-hab-toast[data-state="backup"] .tw-hab-toast-dot {
        display: inline-block;
        animation: tw-hab-pulse 1.6s ease-in-out infinite;
      }
      .tw-hab-toast[data-state="ended"] .tw-hab-toast-dot {
        display: inline-block;
        background: #00f593;
        box-shadow: 0 0 8px rgba(0, 245, 147, 0.9);
      }
      .tw-hab-popover {
        position: absolute;
        bottom: 58px;
        right: 14px;
        z-index: 10002;
        width: 312px;
        display: flex;
        flex-direction: column;
        max-height: min(460px, calc(100% - 72px));
        max-height: min(460px, calc(100dvh - 84px));
        padding: 14px;
        border-radius: 16px;
        background: rgba(15, 16, 22, 0.78);
        backdrop-filter: blur(22px) saturate(185%);
        -webkit-backdrop-filter: blur(22px) saturate(185%);
        border: 1px solid rgba(255, 255, 255, 0.16);
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.24), 0 20px 48px rgba(0, 0, 0, 0.65);
        color: #efeff1;
        font-family: Inter, Roobert, "Helvetica Neue", Helvetica, Arial, sans-serif;
        font-size: 12px;
        box-sizing: border-box;
        opacity: 0;
        transform: translateY(6px) scale(0.98);
        pointer-events: none;
        transition: opacity 0.18s ease, transform 0.18s ease;
      }
      .tw-hab-popover.is-open {
        opacity: 1;
        transform: translateY(0) scale(1);
        pointer-events: auto;
      }
      .tw-hab-pop-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-shrink: 0;
        margin-bottom: 10px;
        padding-bottom: 8px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.09);
      }
      .tw-hab-pop-title {
        display: flex;
        align-items: center;
        gap: 7px;
        font-size: 13px;
        font-weight: 700;
        color: #ffffff;
      }
      .tw-hab-ver {
        font-size: 10px;
        font-weight: 600;
        padding: 2px 6px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.1);
        border: 1px solid rgba(255, 255, 255, 0.14);
        color: #cfcfe0;
        line-height: 1.2;
      }
      .tw-hab-pop-close {
        background: transparent;
        border: 0;
        color: #adadb8;
        font-size: 16px;
        line-height: 1;
        cursor: pointer;
        padding: 2px 5px;
        border-radius: 6px;
      }
      .tw-hab-pop-close:hover { background: rgba(255,255,255,0.1); color: #fff; }
      .tw-hab-pop-body {
        flex: 1 1 auto;
        min-height: 0;
        overflow-y: auto;
        overscroll-behavior: contain;
        -webkit-overflow-scrolling: touch;
        touch-action: pan-y;
        padding-right: 4px;
        scrollbar-width: thin;
        scrollbar-color: rgba(255, 255, 255, 0.22) transparent;
      }
      .tw-hab-pop-body::-webkit-scrollbar { width: 4px; }
      .tw-hab-pop-body::-webkit-scrollbar-track { background: transparent; }
      .tw-hab-pop-body::-webkit-scrollbar-thumb {
        background: rgba(255, 255, 255, 0.22);
        border-radius: 999px;
      }
      .tw-hab-pop-foot {
        flex-shrink: 0;
        padding-top: 6px;
        border-top: 1px solid rgba(255, 255, 255, 0.08);
      }
      .tw-hab-status-card {
        display: grid;
        grid-template-columns: auto 1fr;
        gap: 5px 10px;
        padding: 9px 11px;
        margin-bottom: 10px;
        border-radius: 10px;
        background: linear-gradient(135deg, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0.03) 100%);
        border: 1px solid rgba(255, 255, 255, 0.12);
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14);
        font-size: 11px;
      }
      .tw-hab-status-k { color: #adadb8; }
      .tw-hab-status-v { color: #efeff1; font-weight: 600; text-align: right; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .tw-hab-status-mode-wrap {
        display: inline-flex;
        align-items: center;
        justify-content: flex-end;
        gap: 6px;
      }
      .tw-hab-status-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        flex-shrink: 0;
        background: #00f593;
        box-shadow: 0 0 6px rgba(0, 245, 147, 0.75);
      }
      .tw-hab-status-dot[data-state="backup"] {
        background: #bf94ff;
        box-shadow: 0 0 8px rgba(191, 148, 255, 0.9);
        animation: tw-hab-pulse 1.6s ease-in-out infinite;
      }
      .tw-hab-status-dot[data-state="proxy"] {
        background: #00f593;
        box-shadow: 0 0 8px rgba(0, 245, 147, 0.95);
      }
      .tw-hab-proxy-fields.is-hidden {
        display: none;
      }
      .tw-hab-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-bottom: 9px;
      }
      .tw-hab-label { font-size: 12px; color: #dedee3; font-weight: 500; }
      .tw-hab-switch {
        position: relative;
        width: 34px;
        height: 19px;
        flex-shrink: 0;
        display: inline-block;
      }
      .tw-hab-switch input { opacity: 0; width: 0; height: 0; }
      .tw-hab-slider {
        position: absolute;
        inset: 0;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.18);
        cursor: pointer;
        transition: background-color 0.18s ease;
      }
      .tw-hab-slider::before {
        content: "";
        position: absolute;
        width: 13px;
        height: 13px;
        left: 3px;
        top: 3px;
        border-radius: 50%;
        background: #ffffff;
        transition: transform 0.18s ease;
      }
      .tw-hab-switch input:checked + .tw-hab-slider { background: #9147ff; }
      .tw-hab-switch input:checked + .tw-hab-slider::before { transform: translateX(15px); }
      .tw-hab-field { margin-bottom: 8px; }
      .tw-hab-field label { display: block; font-size: 11px; color: #adadb8; margin-bottom: 3px; }
      .tw-hab-field input {
        width: 100%;
        box-sizing: border-box;
        padding: 6px 8px;
        border-radius: 6px;
        border: 1px solid rgba(255, 255, 255, 0.14);
        background: rgba(0, 0, 0, 0.35);
        color: #efeff1;
        font-size: 12px;
        outline: none;
      }
      .tw-hab-field input:focus { border-color: #9147ff; }
      .tw-hab-save {
        position: relative;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        text-align: center;
        width: 100%;
        margin-top: 6px;
        padding: 10px 16px;
        border: 1px solid rgba(255, 255, 255, 0.24);
        border-radius: 12px;
        background: linear-gradient(135deg, rgba(169, 112, 255, 0.36) 0%, rgba(145, 70, 255, 0.22) 100%);
        backdrop-filter: blur(16px) saturate(180%);
        -webkit-backdrop-filter: blur(16px) saturate(180%);
        box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.42), inset 0 -1px 2px rgba(145, 70, 255, 0.3), 0 6px 20px rgba(145, 70, 255, 0.28);
        color: #ffffff;
        font-size: 12px;
        font-weight: 600;
        letter-spacing: 0.01em;
        cursor: pointer;
        transition: background 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease, transform 0.15s ease;
      }
      .tw-hab-save::before {
        content: "";
        position: absolute;
        top: 0;
        left: -100%;
        width: 60%;
        height: 100%;
        background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.22), transparent);
        transform: skewX(-20deg);
        transition: left 0.45s ease;
        pointer-events: none;
      }
      .tw-hab-save:hover {
        background: linear-gradient(135deg, rgba(182, 134, 255, 0.46) 0%, rgba(145, 70, 255, 0.32) 100%);
        border-color: rgba(255, 255, 255, 0.36);
        box-shadow: inset 0 1px 1.5px rgba(255, 255, 255, 0.56), inset 0 -1px 2px rgba(145, 70, 255, 0.38), 0 8px 24px rgba(145, 70, 255, 0.42);
        transform: translateY(-1px);
      }
      .tw-hab-save:hover::before {
        left: 140%;
      }
      .tw-hab-save:active {
        transform: translateY(0) scale(0.985);
      }
      .tw-hab-feedback {
        min-height: 15px;
        margin-top: 6px;
        font-size: 11px;
        color: #00f593;
        text-align: center;
      }
      @media (max-width: 540px) {
        .tw-hab-popover {
          left: 12px;
          right: 12px;
          bottom: 54px;
          width: auto;
          max-height: calc(100dvh - 76px);
        }
        .tw-hab-pop-close {
          padding: 6px 10px;
          font-size: 18px;
        }
        .tw-hab-row {
          min-height: 30px;
        }
        .tw-hab-switch {
          width: 40px;
          height: 22px;
        }
        .tw-hab-slider::before {
          width: 16px;
          height: 16px;
        }
        .tw-hab-switch input:checked + .tw-hab-slider::before {
          transform: translateX(18px);
        }
        .tw-hab-save {
          padding: 12px 16px;
          font-size: 13px;
        }
      }
    `;
    host.appendChild(style);
  }

  function ensureShieldButton() {
    if (!shieldBtnEl) {
      shieldBtnEl = document.createElement('button');
      shieldBtnEl.type = 'button';
      shieldBtnEl.className = 'tw-hab-btn';
      shieldBtnEl.dataset.state = lastStatus.mode || 'idle';
      shieldBtnEl.title = t('btnTitle');
      shieldBtnEl.setAttribute('aria-label', t('btnAria'));
      shieldBtnEl.innerHTML = `${SHIELD_SVG}<span class="tw-hab-dot"></span>`;
      shieldBtnEl.addEventListener('click', (e) => {
        e.stopPropagation();
        togglePopover();
      });
    }

    const rightControls = document.querySelector('.player-controls__right-control-group');
    if (rightControls) {
      shieldBtnEl.classList.remove('tw-hab-btn--floating');
      if (shieldBtnEl.parentElement !== rightControls) {
        rightControls.insertBefore(shieldBtnEl, rightControls.firstChild);
      }
      return shieldBtnEl;
    }

    const container = getPlayerContainer();
    if (container) {
      shieldBtnEl.classList.add('tw-hab-btn--floating');
      if (shieldBtnEl.parentElement !== container) {
        container.appendChild(shieldBtnEl);
      }
    }
    return shieldBtnEl;
  }

  function ensureToastElement() {
    const targetParent = getPlayerContainer() || document.body;
    if (!targetParent) return null;

    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'tw-hab-toast';
      toastEl.dataset.state = 'idle';
      toastEl.innerHTML = `${SHIELD_SVG}<span class="tw-hab-toast-dot"></span><span data-role="toast-text"></span>`;
    }

    if (toastEl.parentElement !== targetParent) {
      targetParent.appendChild(toastEl);
    }
    return toastEl;
  }

  let priorityToastUntil = 0;

  function hideBanner(force = false) {
    if (!force && Date.now() < priorityToastUntil) {
      return;
    }
    if (force) {
      priorityToastUntil = 0;
    }
    if (toastTimer !== null) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    if (toastEl) {
      toastEl.classList.remove('is-visible');
    }
  }

  function showBanner(mode, text, autoHideMs = 0) {
    if (!CONFIG.SHOW_STATUS_BADGE || !text) return;
    const el = ensureToastElement();
    if (!el) return;

    el.dataset.state = mode;
    const labelEl = el.querySelector('[data-role="toast-text"]');
    if (labelEl) {
      labelEl.textContent = text;
    }

    el.classList.add('is-visible');
    if (toastTimer !== null) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    if (autoHideMs > 0) {
      toastTimer = setTimeout(() => {
        if (toastEl) {
          toastEl.classList.remove('is-visible');
        }
        toastTimer = null;
      }, autoHideMs);
    }
  }

  function refreshPopoverLiveStatus() {
    if (!popoverEl) return;
    const channelEl = popoverEl.querySelector('[data-role="st-channel"]');
    const modeEl = popoverEl.querySelector('[data-role="st-mode"]');
    const dotEl = popoverEl.querySelector('[data-role="st-dot"]');
    const resEl = popoverEl.querySelector('[data-role="st-res"]');

    const channel = getChannelFromLocation() || lastNavigatedChannel || '-';
    let modeText = t('ready');
    let dotState = 'idle';
    if (lastStatus.mode === 'proxy') {
      modeText = t('activeProxy');
      dotState = 'proxy';
    } else if (lastStatus.mode === 'backup' || lastStatus.mode === 'ad-masked') {
      modeText = t('activeBlocking');
      dotState = 'backup';
    }

    if (channelEl) channelEl.textContent = channel;
    if (modeEl) modeEl.textContent = modeText;
    if (dotEl) dotEl.dataset.state = dotState;
    if (resEl) resEl.textContent = lastBackupResolution || (lastStatus.mode === 'proxy' ? '1080p60' : '-');
  }

  function setPopoverFeedback(msg, isError) {
    if (!popoverEl) return;
    const fb = popoverEl.querySelector('[data-role="feedback"]');
    if (!fb) return;
    fb.style.color = isError ? '#ff6b6b' : '#00f593';
    fb.textContent = msg || '';
  }

  function ensurePopoverElement() {
    const targetParent = getPlayerContainer() || document.body;
    if (!targetParent) return null;

    if (!popoverEl) {
      popoverEl = document.createElement('div');
      popoverEl.className = 'tw-hab-popover';
      popoverEl.innerHTML = `
        <div class="tw-hab-pop-head">
          <div class="tw-hab-pop-title">${SHIELD_SVG}<span>Twitch Adblock</span><span class="tw-hab-ver">v1.2.6</span></div>
          <button type="button" class="tw-hab-pop-close" aria-label="${t('closeAria')}">&times;</button>
        </div>
        <div class="tw-hab-pop-body">
          <div class="tw-hab-status-card">
            <span class="tw-hab-status-k">${t('channel')}</span><span class="tw-hab-status-v" data-role="st-channel">-</span>
            <span class="tw-hab-status-k">${t('status')}</span><span class="tw-hab-status-v tw-hab-status-mode-wrap"><span class="tw-hab-status-dot" data-role="st-dot"></span><span data-role="st-mode">${t('ready')}</span></span>
            <span class="tw-hab-status-k">${t('quality')}</span><span class="tw-hab-status-v" data-role="st-res">-</span>
          </div>
          <div class="tw-hab-row">
            <span class="tw-hab-label">${t('proxyMode')}</span>
            <label class="tw-hab-switch"><input type="checkbox" data-role="in-proxy"><span class="tw-hab-slider"></span></label>
          </div>
          <div class="tw-hab-proxy-fields" data-role="proxy-fields">
            <div class="tw-hab-field">
              <label>${t('proxyUrl')}</label>
              <input type="text" data-role="in-url" placeholder="https://proxy.example.com">
            </div>
            <div class="tw-hab-field">
              <label>${t('apiKey')}</label>
              <input type="password" data-role="in-key" placeholder="${t('apiKeyPlaceholder')}">
            </div>
          </div>
          <div class="tw-hab-row">
            <span class="tw-hab-label">${t('showBanner')}</span>
            <label class="tw-hab-switch"><input type="checkbox" data-role="in-toast"><span class="tw-hab-slider"></span></label>
          </div>
          <div class="tw-hab-row">
            <span class="tw-hab-label">${t('strictMode')}</span>
            <label class="tw-hab-switch"><input type="checkbox" data-role="in-strict"><span class="tw-hab-slider"></span></label>
          </div>
          <div class="tw-hab-row">
            <span class="tw-hab-label">${t('hidePlayerPopups')}</span>
            <label class="tw-hab-switch"><input type="checkbox" data-role="in-popups"><span class="tw-hab-slider"></span></label>
          </div>
          <div class="tw-hab-row">
            <span class="tw-hab-label">${t('forceH264')}</span>
            <label class="tw-hab-switch"><input type="checkbox" data-role="in-h264"><span class="tw-hab-slider"></span></label>
          </div>
          <div class="tw-hab-row">
            <span class="tw-hab-label">${t('debugMode')}</span>
            <label class="tw-hab-switch"><input type="checkbox" data-role="in-debug"><span class="tw-hab-slider"></span></label>
          </div>
        </div>
        <div class="tw-hab-pop-foot">
          <button type="button" class="tw-hab-save" data-role="save-btn"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg><span>${t('saveReload')}</span></button>
          <div class="tw-hab-feedback" data-role="feedback"></div>
        </div>
      `;

      popoverEl.addEventListener('click', (e) => e.stopPropagation());
      popoverEl.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
      popoverEl.addEventListener('touchmove', (e) => e.stopPropagation(), { passive: true });
      popoverEl.querySelector('.tw-hab-pop-close').addEventListener('click', () => togglePopover(false));

      const inProxy = popoverEl.querySelector('[data-role="in-proxy"]');
      const proxyFieldsEl = popoverEl.querySelector('[data-role="proxy-fields"]');
      const inUrl = popoverEl.querySelector('[data-role="in-url"]');
      const inKey = popoverEl.querySelector('[data-role="in-key"]');
      const inToast = popoverEl.querySelector('[data-role="in-toast"]');
      const inStrict = popoverEl.querySelector('[data-role="in-strict"]');
      const inPopups = popoverEl.querySelector('[data-role="in-popups"]');
      const inH264 = popoverEl.querySelector('[data-role="in-h264"]');
      const inDebug = popoverEl.querySelector('[data-role="in-debug"]');

      inProxy.checked = CONFIG.PROXY_ENABLED;
      proxyFieldsEl.classList.toggle('is-hidden', !inProxy.checked);
      inUrl.value = CONFIG.PROXY_URL;
      inKey.value = CONFIG.API_KEY;
      inToast.checked = CONFIG.SHOW_STATUS_BADGE;
      inStrict.checked = CONFIG.STRICT_MODE;
      inPopups.checked = CONFIG.HIDE_PLAYER_POPUPS;
      inH264.checked = CONFIG.FORCE_H264_COMPAT;
      inDebug.checked = CONFIG.DEBUG_MODE;

      inProxy.addEventListener('change', () => {
        proxyFieldsEl.classList.toggle('is-hidden', !inProxy.checked);
      });

      inPopups.addEventListener('change', () => {
        CONFIG.HIDE_PLAYER_POPUPS = inPopups.checked;
        GM_setValue('hide_player_popups', inPopups.checked);
        syncPopupBlockerStyles();
        if (inPopups.checked) {
          hideInPlayerPromoPopups();
        } else {
          restoreHiddenPlayerPopups();
        }
        setPopoverFeedback(inPopups.checked ? t('popupsEnabled') : t('popupsDisabled'), false);
      });

      inH264.addEventListener('change', () => {
        setPopoverFeedback(t('forceH264ReloadHint'), false);
      });

      inToast.addEventListener('change', () => {
        CONFIG.SHOW_STATUS_BADGE = inToast.checked;
        GM_setValue('show_status_badge', inToast.checked);
        if (!inToast.checked) hideBanner();
        setPopoverFeedback(inToast.checked ? t('bannerEnabled') : t('bannerDisabled'), false);
      });

      popoverEl.querySelector('[data-role="save-btn"]').addEventListener('click', () => {
        const cleanedUrl = inUrl.value.trim().replace(/\/+$/, '');
        if (inProxy.checked && !cleanedUrl) {
          setPopoverFeedback(t('invalidProxyUrl'), true);
          return;
        }
        GM_setValue('proxy_enabled', inProxy.checked);
        GM_setValue('proxy_url', cleanedUrl);
        GM_setValue('api_key', inKey.value.trim());
        GM_setValue('show_status_badge', inToast.checked);
        GM_setValue('strict_mode', inStrict.checked);
        GM_setValue('hide_player_popups', inPopups.checked);
        GM_setValue('force_h264_compat', inH264.checked);
        GM_setValue('debug_mode', inDebug.checked);
        setPopoverFeedback(t('savedReloading'), false);
        setTimeout(() => pageWindow.location.reload(), 350);
      });

      document.addEventListener('click', () => {
        if (popoverOpen) togglePopover(false);
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && popoverOpen) togglePopover(false);
      });
    }

    if (popoverEl.parentElement !== targetParent) {
      targetParent.appendChild(popoverEl);
    }
    return popoverEl;
  }

  function togglePopover(forceState) {
    const el = ensurePopoverElement();
    if (!el) return;
    popoverOpen = typeof forceState === 'boolean' ? forceState : !popoverOpen;
    if (popoverOpen) {
      refreshPopoverLiveStatus();
      setPopoverFeedback('', false);
      el.classList.add('is-open');
    } else {
      el.classList.remove('is-open');
    }
  }

  let autoMutedActive = false;
  let savedUserMuted = false;

  function applyStrictMute(_shouldMute) {
    // Deaktiviert: Das Userscript schaltet den Stream-Ton niemals automatisch stumm.
  }

  function updateUiStatusDisplay(prevMode, nextMode, label) {
    if (shieldBtnEl) {
      shieldBtnEl.dataset.state = nextMode === 'ad-masked' ? 'backup' : nextMode;
    }
    if (nextMode === 'backup' && label) {
      const match = label.match(/Adblock:\s*(.+?)\s*Backup/i);
      if (match) lastBackupResolution = match[1];
    }
    refreshPopoverLiveStatus();

    document.documentElement.classList.toggle(
      'tw-hab-hide-pbp',
      CONFIG.HIDE_PLAYER_POPUPS && (nextMode === 'ad-masked' || nextMode === 'backup')
    );

    if (nextMode === 'backup' || nextMode === 'ad-masked') {
      showBanner('backup', t('bannerBlocking'), 0);
    } else if (nextMode === 'proxy' && prevMode !== 'proxy') {
      showBanner('proxy', t('bannerProxy'), 4000);
    } else if (nextMode === 'idle' && (prevMode === 'backup' || prevMode === 'ad-masked')) {
      showBanner('ended', t('adBreakEnded'), 3500);
    } else {
      hideBanner();
    }

    if (nextMode === 'idle' || nextMode === 'ad-masked') {
      hideInPlayerPromoPopups();
    }
  }

  function handlePlayerErrorOverlay() {
    const container = getPlayerContainer();
    if (!container) return false;

    const overlayText = container.textContent || '';
    let code = '';
    const errMatch = overlayText.match(/#(1000|2000|3000|4000)\b/);
    if (errMatch) {
      code = errMatch[1];
    } else if (/CHUNK_DEMUXER_ERROR_APPEND_FAILED/i.test(overlayText)) {
      code = '4000';
    } else {
      return false;
    }
    hideBanner(true);
    applyStrictMute(false);
    if (code === '4000' && !CONFIG.FORCE_H264_COMPAT && CONFIG.SHOW_STATUS_BADGE) {
      priorityToastUntil = Date.now() + 7000;
      showBanner('backup', t('error4000H264Hint'), 7000);
    }
    if (lastStatus.mode !== 'idle') {
      lastStatus = { mode: 'idle', label: '' };
      if (shieldBtnEl) {
        shieldBtnEl.dataset.state = 'idle';
      }
      refreshPopoverLiveStatus();
    }

    if (mainStatusChannel) {
      try {
        mainStatusChannel.postMessage({ type: 'player-error', code });
      } catch {
        // Ignorieren
      }
    }

    return code;
  }

  function syncPopupBlockerStyles() {
    const existing = document.getElementById('tw-hab-popup-styles');
    if (!CONFIG.HIDE_PLAYER_POPUPS) {
      if (existing) existing.remove();
      return;
    }
    if (existing) return;
    const host = document.head || document.documentElement;
    if (!host) return;

    const style = document.createElement('style');
    style.id = 'tw-hab-popup-styles';
    style.textContent = `
      .video-player__container [data-test-selector="stream-display-ad"],
      .video-player__container .stream-display-ad__container,
      .video-player__container [data-a-target="video-ad-label"],
      .video-player__container [data-a-target="video-ad-countdown"],
      .video-player__container [data-a-target="player-overlay-ad-banner"],
      .video-player__container .ad-banner,
      .video-player__container [data-test-selector="ad-banner-default-text"],
      [data-a-target="video-player"] [data-test-selector="stream-display-ad"],
      [data-a-target="video-player"] .stream-display-ad__container,
      [data-a-target="video-player"] [data-a-target="video-ad-label"],
      [data-a-target="video-player"] [data-a-target="video-ad-countdown"],
      [data-a-target="video-player"] [data-a-target="player-overlay-ad-banner"],
      [data-a-target="video-player"] .ad-banner,
      [data-a-target="video-player"] [data-test-selector="ad-banner-default-text"],
      .video-player__container [class*="channel-leaderboard"],
      .video-player__container [class*="ads-upsell"],
      [data-a-target="video-player"] [class*="channel-leaderboard"],
      [data-a-target="video-player"] [class*="ads-upsell"],
      [data-a-target="player-overlay-ad-banner"],
      [data-test-selector="ad-banner-default-text"],
      .video-player__container [data-a-target*="ad-notice"],
      .video-player__container [data-test-selector*="ad-notice"],
      .video-player__container [data-a-target*="learn-more"],
      .video-player__container [data-test-selector*="learn-more"],
      .video-player__container .video-player__overlay a[target="_blank"][rel*="noopener"],
      [data-a-target="video-player"] [data-a-target*="ad-notice"],
      [data-a-target="video-player"] [data-test-selector*="ad-notice"],
      [data-a-target="video-player"] [data-a-target*="learn-more"],
      [data-a-target="video-player"] [data-test-selector*="learn-more"],
      [data-a-target="video-player"] .video-player__overlay a[target="_blank"][rel*="noopener"],
      [data-a-target="picture-by-picture-player"],
      .picture-by-picture-player,
      .right-column [class*="picture-by-picture"],
      .channel-root__right-column [class*="picture-by-picture"],
      [data-a-target="right-column-chat-bar"] [class*="picture-by-picture"] {
        display: none !important;
      }
      .video-player__container video,
      [data-a-target="video-player"] video,
      .video-player__container [class*="stream-display-ad"] ~ div:not(.player-controls):not([class*="tw-hab-"]),
      .video-player__container [data-test-selector="stream-display-ad"] ~ div:not(.player-controls):not([class*="tw-hab-"]),
      [data-a-target="video-player"] [class*="stream-display-ad"] ~ div:not(.player-controls):not([class*="tw-hab-"]),
      [data-a-target="video-player"] [data-test-selector="stream-display-ad"] ~ div:not(.player-controls):not([class*="tw-hab-"]),
      .tw-hab-hide-pbp .video-player__container video,
      .tw-hab-hide-pbp [data-a-target="video-player"] video {
        width: 100% !important;
        height: 100% !important;
        max-width: 100% !important;
        max-height: 100% !important;
        top: 0 !important;
        left: 0 !important;
        right: 0 !important;
        bottom: 0 !important;
        margin: 0 !important;
        padding: 0 !important;
        transform: none !important;
        object-fit: contain !important;
      }
    `;
    host.appendChild(style);
  }

  function restoreHiddenPlayerPopups() {
    const hidden = document.querySelectorAll('[data-tw-hab-hidden="1"]');
    for (let i = 0; i < hidden.length; i += 1) {
      hidden[i].style.removeProperty('display');
      hidden[i].removeAttribute('data-tw-hab-hidden');
    }
  }

  function isProtectedPlayerElement(el, container) {
    if (!el || el === container || el === document.body) return true;
    if (el.classList && (el.classList.contains('video-player__overlay') || el.classList.contains('video-player__container'))) {
      return true;
    }
    if (el.id && (el.id.startsWith('tw-hab-') || el.id.startsWith('twitch-adblock-'))) return true;
    if (typeof el.className === 'string' && /(tw-hab-|twitch-adblock-)/.test(el.className)) return true;
    if (el.closest('.player-controls, .tw-hab-popover, .tw-hab-toast')) return true;
    if (el.querySelector('video, .player-controls, .tw-hab-popover, .tw-hab-toast')) return true;
    return false;
  }

  function hideInPlayerPromoPopups() {
    if (!CONFIG.HIDE_PLAYER_POPUPS) return;
    const container = getPlayerContainer();
    if (!container) return;

    const promoTextRegex =
      /\b(Verpass nie wieder|Never miss a moment|Abonniere|Abonnieren|Subscribe|Turbo|Werbefrei|Ad-free|Möchtest du mehr Emotes|Want more emotes|Prime Benefits|Prime-Vorteile|Hast du die Werbung satt|Tired of ads|Live ohne Werbung|Watch ad-free)\b/i;
    const candidates = new Set(
      container.querySelectorAll(
        '[data-a-target="subscribe-button"], [data-a-target*="promo"], a[href*="/turbo"], a[href*="/subscriptions"], button[aria-label*="Subscribe"], button[aria-label*="Abonnieren"]'
      )
    );

    // Zusätzlich gezielt nach Buttons/Links/Banner-Texten im Player-Container suchen
    const textNodes = container.querySelectorAll('button, a, p, span, h1, h2, h3, h4');
    for (let i = 0; i < textNodes.length; i += 1) {
      const node = textNodes[i];
      if (node.dataset && node.dataset.twHabHidden === '1') continue;
      const txt = (node.textContent || '').trim();
      if (txt && txt.length <= 180 && promoTextRegex.test(txt)) {
        candidates.add(node);
      }
    }

    candidates.forEach((node) => {
      if (!node || !node.isConnected) return;
      if (isProtectedPlayerElement(node, container)) return;
      if (node.closest('[data-tw-hab-hidden="1"]')) return;

      let target = node;
      let steps = 0;
      while (target.parentElement && target.parentElement !== container && steps < 6) {
        const parent = target.parentElement;
        if (isProtectedPlayerElement(parent, container)) break;
        const textLen = (parent.textContent || '').trim().length;
        if (textLen > 260) break;
        target = parent;
        steps += 1;
      }

      if (!isProtectedPlayerElement(target, container) && target.dataset.twHabHidden !== '1') {
        const text = (target.textContent || '').trim();
        if (text.length <= 260 && promoTextRegex.test(text)) {
          target.dataset.twHabHidden = '1';
          target.style.setProperty('display', 'none', 'important');
        }
      }
    });

    // Schwebende Ad-UI-Badges ("Werbung ⓘ", "Weitere Informationen" / "Learn More") im Player-Overlay ausblenden
    const adBadgeRegex = /^(Werbung|Ad|Anzeige|Weitere Informationen|Learn More)$/i;
    const badgeNodes = container.querySelectorAll('button, a, div, span');
    for (let i = 0; i < badgeNodes.length; i += 1) {
      const node = badgeNodes[i];
      if (!node || !node.isConnected) continue;
      if (node.dataset && node.dataset.twHabHidden === '1') continue;
      if (node.closest('[data-tw-hab-hidden="1"]')) continue;
      if (isProtectedPlayerElement(node, container)) continue;

      const txt = (node.textContent || '').trim();
      if (!txt || txt.length > 32 || !adBadgeRegex.test(txt)) continue;

      let target = node;
      let steps = 0;
      while (target.parentElement && target.parentElement !== container && steps < 3) {
        const parent = target.parentElement;
        if (isProtectedPlayerElement(parent, container)) break;
        const parentLen = (parent.textContent || '').trim().length;
        if (parentLen > 40) break;
        target = parent;
        steps += 1;
      }

      if (!isProtectedPlayerElement(target, container) && target.dataset.twHabHidden !== '1') {
        target.dataset.twHabHidden = '1';
        target.style.setProperty('display', 'none', 'important');
      }
    }

    // Inline-Style-Reset gegen L-Bar / Display-Ad-Verkleinerung des Video-Elements
    const video = container.querySelector('video');
    if (video) {
      const hasDisplayAd = Boolean(
        container.querySelector('[data-test-selector="stream-display-ad"], .stream-display-ad__container')
      );
      const vs = video.style;
      const hasShrinkingStyle = Boolean(
        (vs.width && vs.width !== '100%') ||
        (vs.height && vs.height !== '100%') ||
        (vs.transform && vs.transform !== 'none') ||
        (vs.top && vs.top !== '0px' && vs.top !== '0') ||
        (vs.left && vs.left !== '0px' && vs.left !== '0')
      );

      if (hasDisplayAd || hasShrinkingStyle) {
        let cur = video;
        let depth = 0;
        while (cur && cur !== container && depth < 6) {
          if (
            !cur.classList.contains('player-controls') &&
            !(typeof cur.className === 'string' && cur.className.includes('tw-hab-'))
          ) {
            cur.style.setProperty('width', '100%', 'important');
            cur.style.setProperty('height', '100%', 'important');
            cur.style.setProperty('max-width', '100%', 'important');
            cur.style.setProperty('max-height', '100%', 'important');
            cur.style.setProperty('top', '0', 'important');
            cur.style.setProperty('left', '0', 'important');
            cur.style.setProperty('right', '0', 'important');
            cur.style.setProperty('bottom', '0', 'important');
            cur.style.setProperty('margin', '0', 'important');
            cur.style.setProperty('padding', '0', 'important');
            cur.style.setProperty('transform', 'none', 'important');
          }
          cur = cur.parentElement;
          depth += 1;
        }
      }
    }
  }

  let lastReportedVideoHeight = 0;
  let lastReportedVideoChannel = '';
  let lastChannelVideoSrc = '';
  let channelSwitchedAt = 0;

  function detectAndBroadcastPlaybackQuality() {
    const channel = getChannelFromLocation() || lastNavigatedChannel || '';
    if (!channel || !mainStatusChannel) return;

    const video = document.querySelector('video');
    const currentSrc = (video && video.currentSrc) || '';
    if (lastReportedVideoChannel && channel !== lastReportedVideoChannel) {
      lastChannelVideoSrc = currentSrc;
    }
    const isStaleVideo =
      !video || video.readyState < 2 || (Boolean(lastChannelVideoSrc) && currentSrc === lastChannelVideoSrc);
    if (!isStaleVideo && lastChannelVideoSrc && currentSrc !== lastChannelVideoSrc) {
      lastChannelVideoSrc = '';
    }
    const inSwitchCooldown = Date.now() - channelSwitchedAt < 3500;
    const skip2kCheck = isStaleVideo || inSwitchCooldown;

    let videoHeight = !skip2kCheck && Number.isFinite(video.videoHeight) ? video.videoHeight : 0;
    let is2k = !skip2kCheck && videoHeight >= 1440;

    if (!skip2kCheck && !is2k) {
      const container = getPlayerContainer();
      const qualityEl = container
        ? container.querySelector('[data-a-target="player-settings-menu-item-quality"], [data-a-target="player-settings-button"]')
        : null;
      const qText = qualityEl ? qualityEl.textContent || '' : '';
      if (/\b(1440p|2160p)\b/i.test(qText)) {
        is2k = true;
        videoHeight = Math.max(videoHeight, 1440);
      }
    }

    if (channel === lastReportedVideoChannel && videoHeight === lastReportedVideoHeight) {
      return;
    }

    if (videoHeight > 0 || is2k || channel !== lastReportedVideoChannel) {
      lastReportedVideoChannel = channel;
      lastReportedVideoHeight = videoHeight;
      try {
        mainStatusChannel.postMessage({
          type: 'playback-quality',
          channel,
          is2k,
          videoHeight
        });
      } catch {
        // Ignorieren
      }
    }
  }

  function mountPlayerUi() {
    if (!document.body) return;
    injectUiStyles();
    syncPopupBlockerStyles();
    ensureShieldButton();
    ensureToastElement();
    if (popoverEl) {
      ensurePopoverElement();
    }
    hideInPlayerPromoPopups();
    detectAndBroadcastPlaybackQuality();
    if (lastStatus.mode === 'backup' || lastStatus.mode === 'ad-masked') {
      handlePlayerErrorOverlay();
    }
  }

  function initPlayerUiObserver() {
    const startObserver = () => {
      mountPlayerUi();
      setInterval(detectAndBroadcastPlaybackQuality, 1500);
      const observer = new MutationObserver((mutations) => {
        if (CONFIG.HIDE_PLAYER_POPUPS) {
          const container = getPlayerContainer();
          if (container) {
            for (let i = 0; i < mutations.length; i += 1) {
              const m = mutations[i];
              if (m.addedNodes && m.addedNodes.length > 0 && container.contains(m.target)) {
                hideInPlayerPromoPopups();
                break;
              }
            }
          }
        }
        if (uiMountQueued) return;
        uiMountQueued = true;
        requestAnimationFrame(() => {
          uiMountQueued = false;
          mountPlayerUi();
        });
      });
      observer.observe(document.body, { childList: true, subtree: true });
    };

    if (document.body) {
      startObserver();
    } else {
      document.addEventListener('DOMContentLoaded', startObserver, { once: true });
    }
  }

  initPlayerUiObserver();

  let watchdogTimer = null;
  function stopPostAdWatchdog() {
    if (watchdogTimer !== null) {
      clearInterval(watchdogTimer);
      watchdogTimer = null;
    }
  }

  function startPostAdWatchdog() {
    stopPostAdWatchdog();

    const deadline = Date.now() + 12000;
    let lastVideoTime = -1;
    let stalledSince = 0;
    let retries = 0;
    let bufferJumpTried = false;

    watchdogTimer = setInterval(() => {
      const now = Date.now();
      if (now >= deadline || retries >= 2) {
        stopPostAdWatchdog();
        return;
      }

      const video = document.querySelector('video');
      if (!video || video.paused || video.ended) {
        stalledSince = 0;
        return;
      }

      if (video.buffered && video.buffered.length > 0) {
        const bufStart = video.buffered.start(0);
        if (Number.isFinite(bufStart) && bufStart > video.currentTime + 0.35) {
          const jumpTarget = bufStart + 0.05;
          video.currentTime = jumpTarget;
          lastVideoTime = jumpTarget;
          stalledSince = 0;
          if (CONFIG.DEBUG_MODE) {
            console.warn(
              `[TwitchAdblock][Watchdog] Buffer-Lücke übersprungen – springe auf ${jumpTarget.toFixed(2)}s`
            );
          }
          return;
        }
      }

      if (lastVideoTime < 0 || Math.abs(video.currentTime - lastVideoTime) > 0.05) {
        lastVideoTime = video.currentTime;
        stalledSince = 0;
        return;
      }

      if (stalledSince === 0) {
        stalledSince = now;
        return;
      }

      if (now - stalledSince < 1500) {
        return;
      }

      retries += 1;
      stalledSince = now;

      let jumped = false;
      if (!bufferJumpTried && video.buffered && video.buffered.length > 0) {
        const bufferEnd = video.buffered.end(video.buffered.length - 1);
        const target = bufferEnd - 0.5;
        if (Number.isFinite(target) && target > video.currentTime + 0.1) {
          bufferJumpTried = true;
          video.currentTime = target;
          lastVideoTime = target;
          jumped = true;
          if (CONFIG.DEBUG_MODE) {
            console.warn(
              `[TwitchAdblock][Watchdog] Puffer-Hänger erkannt – springe auf ${target.toFixed(2)}s (Versuch ${retries}/2)`
            );
          }
        }
      }

      const errCode = handlePlayerErrorOverlay();
      if (errCode && retries < 2) {
        retries += 1;
        stalledSince = now;
        if (CONFIG.DEBUG_MODE) {
          console.warn(
            `[TwitchAdblock][Watchdog] Twitch Fehler #${errCode} erkannt (Versuch ${retries}/2)`
          );
        }
        try {
          const container = getPlayerContainer();
          const reloadBtn = container
            ? container.querySelector(
              'button[data-a-target="player-overlay-content-gate-reload"], button[aria-label*="Neu laden"], button[aria-label*="Reload"]'
            )
            : null;
          if (reloadBtn) {
            reloadBtn.click();
          } else if (errCode !== '4000' && video) {
            const keepMuted = autoMutedActive ? savedUserMuted : video.muted;
            video.pause();
            setTimeout(() => {
              video.muted = keepMuted;
              video.play().catch(() => { });
            }, 150);
          } else {
            stopPostAdWatchdog();
          }
        } catch {
          // Ignorieren
        }
        return;
      }

      if (!jumped) {
        if (CONFIG.DEBUG_MODE) {
          console.warn(
            `[TwitchAdblock][Watchdog] Stream hängt nach Werbepause – pause/play Recovery (Versuch ${retries}/2)`
          );
        }
        try {
          const keepMuted = autoMutedActive ? savedUserMuted : video.muted;
          video.pause();
          setTimeout(() => {
            video.muted = keepMuted;
            video.play().catch(() => { });
          }, 150);
        } catch {
          // Ignorieren
        }
      }
    }, 1000);
  }

  if (typeof BroadcastChannel === 'function') {
    try {
      mainStatusChannel = new BroadcastChannel(STATUS_CHANNEL_NAME);
      mainStatusChannel.onmessage = (event) => {
        const data = event && event.data;
        if (!data) return;
        if (data.type === '2k-no-backup-hint') {
          if (CONFIG.SHOW_STATUS_BADGE) {
            priorityToastUntil = Date.now() + 6000;
            showBanner('backup', t('no2kBackupHint'), 6000);
          }
          return;
        }
        if (data.type !== 'status') return;
        const previousMode = lastStatus.mode;
        const nextMode = data.mode || 'idle';
        lastStatus = { mode: nextMode, label: data.label || '' };
        updateUiStatusDisplay(previousMode, nextMode, lastStatus.label);

        if ((previousMode === 'backup' || previousMode === 'ad-masked') && nextMode === 'idle') {
          setTimeout(() => {
            const video = document.querySelector('video');
            if (video && !video.paused && !video.ended) {
              try {
                if (video.buffered && video.buffered.length > 0 && video.currentTime < video.buffered.start(0)) {
                  video.currentTime = video.buffered.start(0) + 0.05;
                }
                const keepMuted = video.muted;
                video.pause();
                setTimeout(() => {
                  video.muted = keepMuted;
                  video.play().catch(() => { });
                }, 60);
              } catch {
                // Ignorieren
              }
            }
          }, 400);
          startPostAdWatchdog();
        } else if (nextMode === 'ad-masked' && previousMode !== 'ad-masked') {
          startPostAdWatchdog();
        } else if (nextMode === 'backup') {
          stopPostAdWatchdog();
        }
      };
    } catch {
      // BroadcastChannel in eingeschränkten Kontexten ignorieren
    }

    // Main-Thread <-> Worker GM_xmlhttpRequest Bridge (anonym ohne Browser-Cookies)
    if (typeof GM_xmlhttpRequest === 'function') {
      try {
        const gmBridge = new BroadcastChannel(GM_BRIDGE_CHANNEL_NAME);
        const activeGmHandles = new Map();
        gmBridge.onmessage = (event) => {
          const req = event && event.data;
          if (!req || !req.id) return;

          if (req.type === 'gm-abort') {
            const handle = activeGmHandles.get(req.id);
            if (handle && typeof handle.abort === 'function') {
              activeGmHandles.delete(req.id);
              try {
                handle.abort();
              } catch {
                // Ignorieren
              }
            }
            return;
          }

          if (req.type !== 'gm-req' || !req.url) return;

          const handle = GM_xmlhttpRequest({
            method: req.method || 'GET',
            url: req.url,
            headers: req.headers || {},
            data: req.body || undefined,
            anonymous: true,
            timeout: req.timeout || 3200,
            onload: (res) => {
              activeGmHandles.delete(req.id);
              try {
                gmBridge.postMessage({
                  type: 'gm-res',
                  id: req.id,
                  ok: res.status >= 200 && res.status < 300,
                  status: res.status,
                  text: res.responseText || ''
                });
              } catch {
                // Ignorieren
              }
            },
            onerror: () => {
              activeGmHandles.delete(req.id);
              try {
                gmBridge.postMessage({
                  type: 'gm-res',
                  id: req.id,
                  ok: false,
                  status: 0,
                  error: 'GM_xmlhttpRequest Netzwerkfehler'
                });
              } catch {
                // Ignorieren
              }
            },
            ontimeout: () => {
              activeGmHandles.delete(req.id);
              try {
                gmBridge.postMessage({
                  type: 'gm-res',
                  id: req.id,
                  ok: false,
                  status: 0,
                  error: 'Timeout'
                });
              } catch {
                // Ignorieren
              }
            },
            onabort: () => {
              activeGmHandles.delete(req.id);
              try {
                gmBridge.postMessage({
                  type: 'gm-res',
                  id: req.id,
                  ok: false,
                  status: 0,
                  error: 'Abgebrochen'
                });
              } catch {
                // Ignorieren
              }
            }
          });
          if (handle) {
            activeGmHandles.set(req.id, handle);
          }
        };
      } catch {
        // Ignorieren
      }
    }
  }

  let lastNavigatedChannel = CONFIG.INITIAL_CHANNEL;
  function notifyChannelNavigation() {
    const nextChannel = getChannelFromLocation();
    if (!nextChannel || nextChannel === lastNavigatedChannel) return;
    lastNavigatedChannel = nextChannel;
    channelSwitchedAt = Date.now();
    lastReportedVideoHeight = 0;
    lastReportedVideoChannel = nextChannel;
    const curVideo = document.querySelector('video');
    lastChannelVideoSrc = (curVideo && curVideo.currentSrc) || '';
    CONFIG.INITIAL_CHANNEL = nextChannel;
    lastBackupResolution = '';
    refreshPopoverLiveStatus();
    if (mainStatusChannel) {
      try {
        mainStatusChannel.postMessage({ type: 'channel', channel: nextChannel });
      } catch {
        // Ignorieren
      }
    }
  }

  if (pageWindow.history) {
    const origPushState = pageWindow.history.pushState.bind(pageWindow.history);
    const origReplaceState = pageWindow.history.replaceState.bind(pageWindow.history);
    pageWindow.history.pushState = function patchedPushState(...args) {
      const res = origPushState(...args);
      notifyChannelNavigation();
      return res;
    };
    pageWindow.history.replaceState = function patchedReplaceState(...args) {
      const res = origReplaceState(...args);
      notifyChannelNavigation();
      return res;
    };
  }
  pageWindow.addEventListener('popstate', notifyChannelNavigation);

  // ============================================================================
  // HYBRID FETCH HOOK (läuft im Main-Thread & serialisiert im Player-Worker)
  // ============================================================================
  function installFetchHook(cfg, scopeLabel, targetGlobal) {
    const g = targetGlobal || self;
    if (typeof g === 'undefined' || typeof g.fetch !== 'function') {
      return;
    }
    if (g.__TWITCH_FETCH_HOOKED__) {
      return;
    }
    g.__TWITCH_FETCH_HOOKED__ = true;

    const originalFetch = g.fetch.bind(g);
    const USHER_CHANNEL_REGEX =
      /^https?:\/\/usher\.ttvnw\.net\/api\/(?:v\d+\/)?channel\/hls\/([^/?#.]+)(?:\.m3u8)?/i;
    const USHER_HOST_REGEX = /^https?:\/\/usher\.ttvnw\.net\//i;
    const EDGE_ADS_REGEX = /^https?:\/\/edge\.ads\.twitch\.tv\//i;
    const MEDIA_PLAYLIST_REGEX = /^https?:\/\/[^/]*\.ttvnw\.net\/(.*\.m3u8|v1\/playlist\/)/i;
    const SEGMENT_REGEX = /\.(ts|m4s|mp4)(\?|$)/i;
    const VOD_REGEX = /\/vod\//i;
    const AD_MARKER_REGEX =
      /(twitch-stitched-ad|stitched-ad|twitch-ad-quartile|AMAZON-AD|X-TV-TWITCH-AD|SCTE35-OUT|#EXTINF:[^,\r\n]*,[^\r\n]*Amazon)/i;
    const GQL_URL = 'https://gql.twitch.tv/gql';
    const GQL_QUERY =
      'query PlaybackAccessToken_Template($login: String!, $isLive: Boolean!, $vodID: ID!, $isVod: Boolean!, $playerType: String!, $platform: String!) {' +
      '  streamPlaybackAccessToken(channelName: $login, params: {platform: $platform, playerBackend: "mediaplayer", playerType: $playerType}) @include(if: $isLive) {' +
      '    value signature __typename' +
      '  }' +
      '  videoPlaybackAccessToken(id: $vodID, params: {platform: $platform, playerBackend: "mediaplayer", playerType: $playerType}) @include(if: $isVod) {' +
      '    value signature __typename' +
      '  }' +
      '}';

    const proxyBase = String(cfg.PROXY_URL || '').replace(/\/+$/, '');
    const proxyEnabled = Boolean(cfg.PROXY_ENABLED && proxyBase);

    let currentChannel = String(cfg.INITIAL_CHANNEL || '').toLowerCase();
    let channelOpenedAt = Date.now();
    let adActive = false;
    let wasServingBackup = false;
    let proxyFailedForChannel = false;
    let loggedFirstMediaPlaylist = false;
    let discontinuityAnchorUrl = '';
    let discontinuitySeqOffset = 0;
    let lastEmittedMediaSeq = -1;
    let mediaSeqOffset = 0;
    let backupSession = null; // { channel, mediaUrl, playerType, resolution, expiresAt }
    let warmBackupSessions = []; // [{ channel, profileLabel, playerType, mediaUrl, resolution, useGmFetch, extraHeaders, expiresAt }]
    let backupCooldownUntil = 0;
    let activeWaterfallController = null;
    let activeWaterfallPromise = null;
    let activeWaterfallChannel = '';
    const playlistCodecMap = new Map();
    const playlistResolutionMap = new Map();
    const failedBackupProfiles = new Set();
    const cleanSegmentMap = new Map(); // liveSeq:<n> / pdt:<iso> -> { url, expiresAt }
    const blockedAdSegmentUrls = new Map(); // segmentUrl -> expiresAt
    let activeVideoCodec = '';
    let highResVideoCodec = '';
    let activeStreamHeight = 0;
    let maxMasterHeight = 0;
    let channelHas2kVariant = false;
    let domPlaybackIs2k = false;
    let domPlaybackHeight = 0;
    let loggedDom2kGuard = false;
    let shown2kNoBackupHint = false;
    let lastActiveBackupProfile = '';
    let lastSupportedCodecs = 'av1,h265,h264';
    let lastTranscodeMode = '';
    let loggedAdMasked = false;
    let cleanPlaylistStreak = 0;
    let lastAdDetectedAt = 0;
    let preRollCutCount = 0;
    let sessionForceH264 = false;
    let statusChannel = null;

    function resetChannelState(nextChannel, sourceLabel) {
      if (!nextChannel || currentChannel === nextChannel) return;
      if (activeWaterfallController) {
        try {
          activeWaterfallController.abort();
        } catch {
          // Ignorieren
        }
        activeWaterfallController = null;
      }
      activeWaterfallPromise = null;
      activeWaterfallChannel = '';
      currentChannel = nextChannel;
      channelOpenedAt = Date.now();
      adActive = false;
      wasServingBackup = false;
      proxyFailedForChannel = false;
      loggedFirstMediaPlaylist = false;
      discontinuityAnchorUrl = '';
      discontinuitySeqOffset = 0;
      lastEmittedMediaSeq = -1;
      mediaSeqOffset = 0;
      backupSession = null;
      warmBackupSessions = [];
      backupCooldownUntil = 0;
      playlistCodecMap.clear();
      playlistResolutionMap.clear();
      failedBackupProfiles.clear();
      cleanSegmentMap.clear();
      blockedAdSegmentUrls.clear();
      activeVideoCodec = '';
      highResVideoCodec = '';
      activeStreamHeight = 0;
      maxMasterHeight = 0;
      channelHas2kVariant = false;
      domPlaybackIs2k = false;
      domPlaybackHeight = 0;
      loggedDom2kGuard = false;
      shown2kNoBackupHint = false;
      lastActiveBackupProfile = '';
      lastSupportedCodecs = 'av1,h265,h264';
      lastTranscodeMode = '';
      loggedAdMasked = false;
      cleanPlaylistStreak = 0;
      lastAdDetectedAt = 0;
      preRollCutCount = 0;
      postStatus('idle', '');
      logDebug('info', `Kanal erkannt (${sourceLabel}): "${nextChannel}"`);
    }

    let gmBridgeChannel = null;
    const pendingGmRequests = new Map();
    let gmReqSeq = 0;
    const tabId = cfg.TAB_ID || 'default';

    if (typeof BroadcastChannel === 'function') {
      try {
        statusChannel = new BroadcastChannel(`twitch-hybrid-adblock-status-${tabId}`);
        statusChannel.onmessage = (event) => {
          const data = event && event.data;
          if (!data) return;
          if (data.type === 'channel' && typeof data.channel === 'string') {
            resetChannelState(data.channel.toLowerCase(), 'SPA/Broadcast');
          } else if (data.type === 'master-meta' && data.channel === currentChannel) {
            if (typeof data.maxMasterHeight === 'number' && data.maxMasterHeight > maxMasterHeight) {
              maxMasterHeight = data.maxMasterHeight;
            }
            if (data.has2k) {
              channelHas2kVariant = true;
            }
            if (data.highResVideoCodec) {
              highResVideoCodec = data.highResVideoCodec;
            }
            if (Array.isArray(data.entries)) {
              for (let i = 0; i < data.entries.length; i += 1) {
                const entry = data.entries[i];
                if (!entry || !entry.url) continue;
                if (entry.codec) {
                  playlistCodecMap.set(entry.url, entry.codec);
                  playlistCodecMap.set(entry.normKey, entry.codec);
                }
                if (entry.height > 0) {
                  playlistResolutionMap.set(entry.url, entry.height);
                  playlistResolutionMap.set(entry.normKey, entry.height);
                }
              }
            }
          } else if (data.type === 'playback-quality' && (!data.channel || data.channel === currentChannel)) {
            const nextHeight = Number(data.videoHeight) || 0;
            const nextIs2k = Boolean(data.is2k) || nextHeight >= 1440;
            if (nextHeight > 0) {
              domPlaybackHeight = nextHeight;
            }
            if (nextIs2k && !domPlaybackIs2k) {
              domPlaybackIs2k = true;
              logDebug(
                'info',
                `2K-Wiedergabe im Player erkannt (${domPlaybackHeight}p) – 2K-Schutz für "${currentChannel}" aktiv`
              );
            } else if (!nextIs2k && nextHeight > 0 && nextHeight < 1440) {
              domPlaybackIs2k = false;
            }
          } else if (data.type === 'player-error') {
            if (data.code === '4000') {
              sessionForceH264 = true;
              if (lastActiveBackupProfile) {
                failedBackupProfiles.add(lastActiveBackupProfile);
                logDebug(
                  'warn',
                  `Profil "${lastActiveBackupProfile}" wegen Fehler #4000 für Kanal "${currentChannel}" gesperrt`
                );
              }
            }
            adActive = false;
            wasServingBackup = false;
            backupSession = null;
            postStatus('idle', '');
          }
        };
      } catch {
        statusChannel = null;
      }

      try {
        gmBridgeChannel = new BroadcastChannel(`twitch-adblock-gm-bridge-${tabId}`);
        gmBridgeChannel.onmessage = (event) => {
          const res = event && event.data;
          if (!res || res.type !== 'gm-res' || !res.id) return;
          const pending = pendingGmRequests.get(res.id);
          if (!pending) return;
          pendingGmRequests.delete(res.id);
          clearTimeout(pending.timer);
          if (pending.signal && pending.onAbort) {
            pending.signal.removeEventListener('abort', pending.onAbort);
          }
          if (res.error && !res.status) {
            pending.reject(new Error(res.error));
            return;
          }
          pending.resolve({
            ok: Boolean(res.ok),
            status: res.status || 0,
            text: async () => res.text || '',
            json: async () => JSON.parse(res.text || '{}')
          });
        };
      } catch {
        gmBridgeChannel = null;
      }
    }

    function generateDeviceId() {
      const chars = '0123456789abcdefghijklmnopqrstuvwxyz';
      let id = '';
      for (let i = 0; i < 32; i += 1) {
        id += chars[Math.floor(Math.random() * chars.length)];
      }
      return id;
    }

    function gmFetch(url, options = {}) {
      const signal = options.signal;
      if (!gmBridgeChannel) {
        return originalFetch(url, {
          method: options.method || 'GET',
          headers: options.headers,
          body: options.body,
          credentials: 'omit',
          cache: 'no-store',
          signal
        });
      }

      return new Promise((resolve, reject) => {
        if (signal && signal.aborted) {
          const err = new Error('Aborted');
          err.name = 'AbortError';
          reject(err);
          return;
        }

        gmReqSeq += 1;
        const id = `${scopeLabel}-${Date.now()}-${gmReqSeq}`;
        const timeoutMs = options.timeout || 4500;

        const cleanup = () => {
          pendingGmRequests.delete(id);
          clearTimeout(timer);
          if (signal) {
            signal.removeEventListener('abort', onAbort);
          }
        };

        const onAbort = () => {
          cleanup();
          try {
            gmBridgeChannel.postMessage({ type: 'gm-abort', id });
          } catch {
            // Ignorieren
          }
          const err = new Error('Aborted');
          err.name = 'AbortError';
          reject(err);
        };

        const timer = setTimeout(() => {
          cleanup();
          const err = new Error('Timeout');
          err.name = 'AbortError';
          reject(err);
        }, timeoutMs);

        if (signal) {
          signal.addEventListener('abort', onAbort, { once: true });
        }

        pendingGmRequests.set(id, { resolve, reject, timer, signal, onAbort });

        try {
          gmBridgeChannel.postMessage({
            type: 'gm-req',
            id,
            url,
            method: options.method || 'GET',
            headers: options.headers || {},
            body: options.body || null,
            timeout: timeoutMs
          });
        } catch {
          cleanup();
          originalFetch(url, {
            method: options.method || 'GET',
            headers: options.headers,
            body: options.body,
            credentials: 'omit',
            cache: 'no-store',
            signal
          }).then(resolve, reject);
        }
      });
    }

    function postStatus(mode, label, maskAd = false) {
      if (!statusChannel) return;
      try {
        statusChannel.postMessage({ type: 'status', mode, label, maskAd });
      } catch {
        // Ignorieren
      }
    }

    function logDebug(level, message, details) {
      if (!cfg.DEBUG_MODE) return;
      const prefix = `[TwitchAdblock][${scopeLabel}]`;
      const logger = typeof console[level] === 'function' ? console[level] : console.log;
      if (details !== undefined) {
        logger(prefix, message, details);
      } else {
        logger(prefix, message);
      }
    }

    function createSilentBlackTsSegment() {
      const ts = new Uint8Array(188 * 3);
      ts.fill(0xff);

      // 1. PAT (PID 0x0000 -> PMT PID 0x1000)
      const pat = [
        0x47, 0x40, 0x00, 0x10, 0x00,
        0x00, 0xb0, 0x0d, 0x00, 0x01, 0xc1, 0x00, 0x00,
        0x00, 0x01, 0xf0, 0x00,
        0x2a, 0xb1, 0x04, 0xb2
      ];
      ts.set(pat, 0);

      // 2. PMT (PID 0x1000 -> H.264 Stream Type 0x1B auf PID 0x0100)
      const pmt = [
        0x47, 0x50, 0x00, 0x10, 0x00,
        0x02, 0xb0, 0x12, 0x00, 0x01, 0xc1, 0x00, 0x00,
        0xe1, 0x00, 0xf0, 0x00,
        0x1b, 0xe1, 0x00, 0xf0, 0x00,
        0x2e, 0x70, 0x19, 0x05
      ];
      ts.set(pmt, 188);

      // 3. PES + H.264 AUD/SPS(320x180 Baseline)/PPS/IDR-Black-Frame (PID 0x0100)
      const videoPes = [
        0x47, 0x41, 0x00, 0x30,
        0x07, 0x10, 0x00, 0x00, 0x00, 0x00, 0x7e, 0x00,
        0x00, 0x00, 0x01, 0xe0, 0x00, 0x00, 0x80, 0x80, 0x05,
        0x21, 0x00, 0x01, 0x00, 0x01,
        0x00, 0x00, 0x00, 0x01, 0x09, 0xf0,
        0x00, 0x00, 0x00, 0x01, 0x67, 0x42, 0xc0, 0x0d, 0xd9, 0x01, 0x41, 0xfa, 0x10,
        0x00, 0x00, 0x03, 0x00, 0x10, 0x00, 0x00, 0x03, 0x03, 0xc0, 0xf1, 0x42, 0x99, 0x60,
        0x00, 0x00, 0x00, 0x01, 0x68, 0xce, 0x3c, 0x80,
        0x00, 0x00, 0x00, 0x01, 0x65, 0x88, 0x84, 0x21, 0xa0
      ];
      ts.set(videoPes, 376);

      return ts;
    }

    const SILENT_BLACK_TS = createSilentBlackTsSegment();

    function extractRequestUrl(input) {
      if (typeof input === 'string') return input;
      if (input && typeof input.url === 'string') return input.url;
      return String(input || '');
    }

    function hasAdMarkers(playlistText) {
      if (!playlistText) return false;
      const lines = playlistText.split(/\r?\n/);
      let inAdBlock = false;
      for (let i = 0; i < lines.length; i += 1) {
        const trimmed = lines[i].trim();
        if (!trimmed) continue;

        if (trimmed.startsWith('#EXT-X-DATERANGE:')) {
          if (
            /(CLASS="twitch-stitched-ad"|ID="stitched-ad|twitch-ad-quartile|X-TV-TWITCH-AD|SCTE35-OUT)/i.test(
              trimmed
            )
          ) {
            inAdBlock = true;
          }
          continue;
        }
        if (trimmed.startsWith('#EXT-X-DISCONTINUITY')) {
          inAdBlock = false;
          continue;
        }
        if (trimmed.startsWith('#EXTINF:')) {
          if (inAdBlock || /(stitched-ad|twitch-stitched-ad|Amazon)/i.test(trimmed)) {
            return true;
          }
        }
      }
      return false;
    }

    function buildProxyUrl(channel, originalUrl) {
      const target = new URL(`${proxyBase}/playlist/${encodeURIComponent(channel)}.m3u8`);
      if (cfg.API_KEY) {
        target.searchParams.set('key', cfg.API_KEY);
      }
      try {
        const parsedOriginal = new URL(originalUrl);
        const codecs = parsedOriginal.searchParams.get('supported_codecs');
        if (codecs) {
          target.searchParams.set('supported_codecs', codecs);
        }
      } catch {
        // Ignorieren
      }
      return target.toString();
    }

    async function fetchViaProxyWithFallback(input, init, channel, originalUrl) {
      const startedAt = performance.now();
      const proxyUrl = buildProxyUrl(channel, originalUrl);
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), cfg.TIMEOUT_MS);

      try {
        const proxyResponse = await originalFetch(proxyUrl, {
          method: 'GET',
          mode: 'cors',
          credentials: 'omit',
          cache: 'no-store',
          signal: controller.signal
        });

        if (!proxyResponse.ok) {
          throw new Error(`HTTP ${proxyResponse.status}`);
        }

        const manifestText = await proxyResponse.text();
        if (!manifestText || !manifestText.includes('#EXTM3U')) {
          throw new Error('Ungültiges #EXTM3U-Manifest vom Proxy');
        }

        const elapsedMs = Math.round(performance.now() - startedAt);
        const cacheState = proxyResponse.headers.get('X-Cache') || 'UNKNOWN';
        proxyFailedForChannel = false;
        logDebug('info', `Stufe 1 (1080p Proxy) aktiv für "${channel}" (${elapsedMs} ms, Cache: ${cacheState})`);
        postStatus('proxy', 'Adblock: 1080p Proxy');

        return new Response(manifestText, {
          status: 200,
          statusText: 'OK',
          headers: { 'Content-Type': 'application/vnd.apple.mpegurl; charset=utf-8' }
        });
      } catch (err) {
        const elapsedMs = Math.round(performance.now() - startedAt);
        const reason =
          err && err.name === 'AbortError'
            ? `Timeout nach ${cfg.TIMEOUT_MS} ms`
            : (err && err.message) || 'Netzwerkfehler';

        proxyFailedForChannel = true;
        logDebug('warn', `Stufe 1 fehlgeschlagen (${reason}, ${elapsedMs} ms) → Fallback auf Stufe 2 (Lokal)`);
        postStatus('idle', '');
        return originalFetch(input, init);
      } finally {
        clearTimeout(timeoutId);
      }
    }

    function profileFetch(url, options, useGmFetch, omitCredentials = false) {
      if (useGmFetch === false) {
        const fetchInit = {
          method: options.method || 'GET',
          headers: options.headers,
          body: options.body,
          cache: 'no-store',
          signal: options.signal
        };
        if (omitCredentials) {
          fetchInit.credentials = 'omit';
        }
        return originalFetch(url, fetchInit);
      }
      return gmFetch(url, Object.assign({ timeout: 3200 }, options));
    }

    function buildProfileHeaders(profile) {
      const headers = {};
      if (profile.playerType === 'embed') {
        headers.Origin = 'https://player.twitch.tv';
        headers.Referer = 'https://player.twitch.tv/';
      }
      if (profile.tag === 'android-app' || profile.platform === 'android') {
        headers['User-Agent'] =
          'Dalvik/2.1.0 (Linux; U; Android 14; Pixel 8 Build/UQ1A.240205.002) tv.twitch.android.app/21.4.0/2104000';
      }
      return headers;
    }

    async function fetchAnonymousToken(channel, clientId, playerType, platform, extraHeaders, useGmFetch, signal, omitCredentials = false) {
      const deviceId = generateDeviceId();
      const res = await profileFetch(
        GQL_URL,
        {
          method: 'POST',
          signal,
          headers: Object.assign(
            {
              'Client-ID': clientId || cfg.TWITCH_CLIENT_ID || 'kimne78kx3ncx6brgo4mv6wki5h1ko',
              'Device-ID': deviceId,
              'X-Device-Id': deviceId,
              'Content-Type': 'application/json'
            },
            extraHeaders || {}
          ),
          body: JSON.stringify({
            operationName: 'PlaybackAccessToken_Template',
            query: GQL_QUERY,
            variables: {
              isLive: true,
              login: channel,
              isVod: false,
              vodID: '',
              playerType,
              platform: platform || 'web'
            }
          })
        },
        useGmFetch,
        omitCredentials
      );

      if (!res.ok) {
        throw new Error(`GQL HTTP ${res.status}`);
      }
      const json = await res.json();
      const token = json && json.data && json.data.streamPlaybackAccessToken;
      if (!token || !token.value || !token.signature) {
        throw new Error('Kein Token');
      }
      return token;
    }

    function detectVideoCodecFamily(infLine) {
      const match = infLine.match(/CODECS="([^"]+)"/i);
      if (!match) return '';
      const codecs = match[1].toLowerCase();
      if (codecs.includes('avc1')) return 'h264';
      if (codecs.includes('hvc1') || codecs.includes('hev1')) return 'hevc';
      if (codecs.includes('av01')) return 'av1';
      return '';
    }

    function normalizeMediaUrlKey(rawUrl) {
      try {
        const parsed = new URL(rawUrl);
        return `${parsed.origin}${parsed.pathname}`;
      } catch {
        return rawUrl;
      }
    }

    function recordMasterPlaylistCodecs(masterText, channel) {
      if (!masterText || !masterText.includes('#EXT-X-STREAM-INF:')) return;
      const lines = masterText.split(/\r?\n/);
      const entries = [];
      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i].trim();
        if (!line.startsWith('#EXT-X-STREAM-INF:')) continue;
        const codec = detectVideoCodecFamily(line);
        const resMatch = line.match(/RESOLUTION=\d+x(\d+)/i);
        const height = resMatch ? Number.parseInt(resMatch[1], 10) : 0;
        const nextUrl = (lines[i + 1] || '').trim();
        if (!nextUrl || nextUrl.startsWith('#')) continue;
        const normKey = normalizeMediaUrlKey(nextUrl);
        if (codec) {
          playlistCodecMap.set(nextUrl, codec);
          playlistCodecMap.set(normKey, codec);
        }
        if (height > 0) {
          playlistResolutionMap.set(nextUrl, height);
          playlistResolutionMap.set(normKey, height);
          if (height > maxMasterHeight) {
            maxMasterHeight = height;
          }
          if (height >= 1440) {
            channelHas2kVariant = true;
            if (codec) {
              highResVideoCodec = codec;
            }
          }
        }
        if (codec || height > 0) {
          entries.push({ url: nextUrl, normKey, codec, height });
        }
      }

      if (statusChannel && entries.length > 0) {
        try {
          statusChannel.postMessage({
            type: 'master-meta',
            channel: channel || currentChannel,
            maxMasterHeight,
            has2k: channelHas2kVariant,
            highResVideoCodec,
            entries
          });
        } catch {
          // Ignorieren
        }
      }
    }

    function selectCandidateVariantsFromMaster(masterText, requiredCodec, currentHeight, has2k) {
      const lines = masterText.split(/\r?\n/);
      const variants = [];
      const is2kStream = (currentHeight >= 1440 || Boolean(has2k)) && !cfg.FORCE_H264_COMPAT;

      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i].trim();
        if (!line.startsWith('#EXT-X-STREAM-INF:')) continue;

        const nextUrl = (lines[i + 1] || '').trim();
        if (!nextUrl || nextUrl.startsWith('#')) continue;
        if (/VIDEO="audio_only"/i.test(line)) continue;

        const codec = detectVideoCodecFamily(line);
        if (requiredCodec && ((codec && codec !== requiredCodec) || (is2kStream && !codec))) {
          continue;
        }

        const bwMatch = line.match(/BANDWIDTH=(\d+)/i);
        const resMatch = line.match(/RESOLUTION=(\d+)x(\d+)/i);
        const bandwidth = bwMatch ? Number.parseInt(bwMatch[1], 10) : 0;
        const height = resMatch ? Number.parseInt(resMatch[2], 10) : 0;

        if (is2kStream && (height < 1440 || codec === 'h264')) {
          continue;
        }

        variants.push({
          url: nextUrl,
          bandwidth,
          height,
          codec,
          label: height ? `${height}p` : 'Backup'
        });
      }

      if (variants.length === 0) return [];

      // Varianten unter 360p (z. B. 160p) herausfiltern, solange >= 360p existiert
      const hdOrSdVariants = variants.filter((v) => v.height === 0 || v.height >= 360);
      const pool = hdOrSdVariants.length > 0 ? hdOrSdVariants : variants;
      pool.sort((a, b) => b.height - a.height || b.bandwidth - a.bandwidth);

      const candidates = [pool[0]];
      const mid480 = pool.find((v) => v.height > 0 && v.height <= 480);
      if (mid480 && !candidates.some((c) => c.url === mid480.url)) {
        candidates.push(mid480);
      } else {
        const lowest = pool[pool.length - 1];
        if (lowest && !candidates.some((c) => c.url === lowest.url)) {
          candidates.push(lowest);
        }
      }

      return candidates.slice(0, 2);
    }

    function extractFirstSegmentUrl(m3u8Text) {
      const lines = m3u8Text.split(/\r?\n/);
      for (let i = 0; i < lines.length; i += 1) {
        if (!lines[i].trim().startsWith('#EXTINF:')) continue;
        for (let j = i + 1; j < lines.length; j += 1) {
          const candidate = lines[j].trim();
          if (!candidate || candidate.startsWith('#')) continue;
          return candidate;
        }
      }
      return '';
    }

    function applyHlsContinuity(m3u8Text, isTransition) {
      if (isTransition) {
        const nextAnchor = extractFirstSegmentUrl(m3u8Text);
        if (nextAnchor) {
          discontinuityAnchorUrl = nextAnchor;
        }
      }

      const lines = m3u8Text.split(/\r?\n/);

      // 1. #EXT-X-MEDIA-SEQUENCE monoton halten (nie rückwärts springen)
      let mediaSeqIdx = -1;
      let targetDurationIdx = -1;
      let discSeqIdx = -1;

      for (let i = 0; i < lines.length; i += 1) {
        const trimmed = lines[i].trim();
        if (trimmed.startsWith('#EXT-X-MEDIA-SEQUENCE:')) {
          mediaSeqIdx = i;
          const rawSeq = Number.parseInt(trimmed.slice('#EXT-X-MEDIA-SEQUENCE:'.length), 10);
          if (Number.isFinite(rawSeq)) {
            let adjustedSeq = rawSeq + mediaSeqOffset;
            if (lastEmittedMediaSeq >= 0 && adjustedSeq < lastEmittedMediaSeq) {
              mediaSeqOffset += lastEmittedMediaSeq - adjustedSeq;
              adjustedSeq = lastEmittedMediaSeq;
            }
            lastEmittedMediaSeq = adjustedSeq;
            lines[i] = `#EXT-X-MEDIA-SEQUENCE:${adjustedSeq}`;
          }
        } else if (trimmed.startsWith('#EXT-X-TARGETDURATION:')) {
          targetDurationIdx = i;
        } else if (trimmed.startsWith('#EXT-X-DISCONTINUITY-SEQUENCE:')) {
          discSeqIdx = i;
        }
      }

      // 2. Sliding-Window Discontinuity-Anker pflegen
      if (discontinuityAnchorUrl) {
        let anchorIndex = -1;
        for (let i = 0; i < lines.length; i += 1) {
          if (lines[i].trim() === discontinuityAnchorUrl) {
            anchorIndex = i;
            break;
          }
        }

        if (anchorIndex >= 0) {
          // Vor die zugehörigen Segment-Tags (#EXTINF / #EXT-X-PROGRAM-DATE-TIME / #EXT-X-BYTERANGE) springen
          let insertIdx = anchorIndex;
          while (insertIdx > 0) {
            const prevTrimmed = lines[insertIdx - 1].trim();
            if (
              prevTrimmed.startsWith('#EXTINF:') ||
              prevTrimmed.startsWith('#EXT-X-PROGRAM-DATE-TIME:') ||
              prevTrimmed.startsWith('#EXT-X-BYTERANGE:')
            ) {
              insertIdx -= 1;
            } else {
              break;
            }
          }
          const beforeTag = insertIdx > 0 ? lines[insertIdx - 1].trim() : '';
          if (beforeTag !== '#EXT-X-DISCONTINUITY') {
            lines.splice(insertIdx, 0, '#EXT-X-DISCONTINUITY');
            if (mediaSeqIdx >= insertIdx) mediaSeqIdx += 1;
            if (targetDurationIdx >= insertIdx) targetDurationIdx += 1;
            if (discSeqIdx >= insertIdx) discSeqIdx += 1;
          }
        } else {
          // Anker-Segment ist aus dem Sliding Window gerutscht → Discontinuity-Sequenz erhöhen
          discontinuityAnchorUrl = '';
          discontinuitySeqOffset += 1;
        }
      }

      // 3. #EXT-X-DISCONTINUITY-SEQUENCE entsprechend anpassen
      if (discontinuitySeqOffset > 0) {
        if (discSeqIdx >= 0) {
          const rawDisc = Number.parseInt(
            lines[discSeqIdx].trim().slice('#EXT-X-DISCONTINUITY-SEQUENCE:'.length),
            10
          );
          const nextDisc = (Number.isFinite(rawDisc) ? rawDisc : 0) + discontinuitySeqOffset;
          lines[discSeqIdx] = `#EXT-X-DISCONTINUITY-SEQUENCE:${nextDisc}`;
        } else {
          const anchorHeaderIdx = mediaSeqIdx >= 0 ? mediaSeqIdx : targetDurationIdx;
          if (anchorHeaderIdx >= 0) {
            lines.splice(anchorHeaderIdx + 1, 0, `#EXT-X-DISCONTINUITY-SEQUENCE:${discontinuitySeqOffset}`);
          }
        }
      }

      return lines.join('\n');
    }

    function createPlaylistResponse(m3u8Text, status = 200, statusText = 'OK') {
      return new Response(m3u8Text, {
        status,
        statusText,
        headers: { 'Content-Type': 'application/vnd.apple.mpegurl; charset=utf-8' }
      });
    }

    function collectCleanSegmentsFromPlaylist(m3u8Text) {
      if (!m3u8Text || !m3u8Text.includes('#EXTINF:')) return;
      const lines = m3u8Text.split(/\r?\n/);
      const now = Date.now();
      const expiresAt = now + 60_000;

      // Abgelaufene Einträge kurz bereinigen
      if (cleanSegmentMap.size > 120) {
        for (const [k, v] of cleanSegmentMap.entries()) {
          if (v.expiresAt <= now) cleanSegmentMap.delete(k);
        }
      }

      let inAdBlock = false;
      let pendingPdt = '';
      let pendingLiveSeq = '';
      let pendingIsAd = false;

      for (let i = 0; i < lines.length; i += 1) {
        const trimmed = lines[i].trim();
        if (!trimmed) continue;

        if (trimmed.startsWith('#EXT-X-DATERANGE:')) {
          if (
            /(CLASS="twitch-stitched-ad"|ID="stitched-ad|twitch-ad-quartile|X-TV-TWITCH-AD|SCTE35-OUT)/i.test(
              trimmed
            )
          ) {
            inAdBlock = true;
          }
          continue;
        }
        if (trimmed.startsWith('#EXT-X-DISCONTINUITY')) {
          inAdBlock = false;
          continue;
        }
        if (trimmed.startsWith('#EXT-X-PROGRAM-DATE-TIME:')) {
          pendingPdt = trimmed.slice('#EXT-X-PROGRAM-DATE-TIME:'.length).trim();
          continue;
        }
        if (trimmed.startsWith('#EXT-X-TWITCH-LIVE-SEQUENCE:')) {
          pendingLiveSeq = trimmed.slice('#EXT-X-TWITCH-LIVE-SEQUENCE:'.length).trim();
          continue;
        }
        if (trimmed.startsWith('#EXTINF:')) {
          pendingIsAd = inAdBlock || /(stitched-ad|twitch-stitched-ad|Amazon)/i.test(trimmed);
          continue;
        }
        if (!trimmed.startsWith('#')) {
          if (!pendingIsAd && (pendingLiveSeq || pendingPdt)) {
            if (pendingLiveSeq) {
              cleanSegmentMap.set(`seq:${pendingLiveSeq}`, { url: trimmed, expiresAt });
            }
            if (pendingPdt) {
              cleanSegmentMap.set(`pdt:${pendingPdt}`, { url: trimmed, expiresAt });
            }
          }
          pendingPdt = '';
          pendingLiveSeq = '';
          pendingIsAd = false;
        }
      }
    }

    function swapAdSegmentsInPlaylist(m3u8Text, stripUnreplaced = false, playlistUrl = '') {
      const lines = m3u8Text.split(/\r?\n/);
      const now = Date.now();
      let inAdBlock = false;
      let pendingPdt = '';
      let pendingLiveSeq = '';
      let pendingIsAd = false;
      let swappedCount = 0;
      const remainingAdUrls = [];

      for (let i = 0; i < lines.length; i += 1) {
        const trimmed = lines[i].trim();
        if (!trimmed) continue;

        if (trimmed.startsWith('#EXT-X-DATERANGE:')) {
          if (
            /(CLASS="twitch-stitched-ad"|ID="stitched-ad|twitch-ad-quartile|X-TV-TWITCH-AD|SCTE35-OUT)/i.test(
              trimmed
            )
          ) {
            inAdBlock = true;
          }
          continue;
        }
        if (trimmed.startsWith('#EXT-X-DISCONTINUITY')) {
          inAdBlock = false;
          continue;
        }
        if (trimmed.startsWith('#EXT-X-PROGRAM-DATE-TIME:')) {
          pendingPdt = trimmed.slice('#EXT-X-PROGRAM-DATE-TIME:'.length).trim();
          continue;
        }
        if (trimmed.startsWith('#EXT-X-TWITCH-LIVE-SEQUENCE:')) {
          pendingLiveSeq = trimmed.slice('#EXT-X-TWITCH-LIVE-SEQUENCE:'.length).trim();
          continue;
        }
        if (trimmed.startsWith('#EXTINF:')) {
          pendingIsAd = inAdBlock || /(stitched-ad|twitch-stitched-ad|Amazon)/i.test(trimmed);
          continue;
        }
        if (!trimmed.startsWith('#')) {
          if (pendingIsAd) {
            const seqHit = pendingLiveSeq ? cleanSegmentMap.get(`seq:${pendingLiveSeq}`) : null;
            const pdtHit = pendingPdt ? cleanSegmentMap.get(`pdt:${pendingPdt}`) : null;
            const replacement =
              (seqHit && seqHit.expiresAt > now && seqHit.url) ||
              (pdtHit && pdtHit.expiresAt > now && pdtHit.url) ||
              '';
            if (replacement) {
              lines[i] = replacement;
              swappedCount += 1;
            } else {
              remainingAdUrls.push(trimmed);
            }
          }
          pendingPdt = '';
          pendingLiveSeq = '';
          pendingIsAd = false;
        }
      }

      if (stripUnreplaced && remainingAdUrls.length > 0) {
        const unreplacedSet = new Set(remainingAdUrls);
        const strippedLines = [];
        let stripInAdBlock = false;
        let pendingSegIsAd = false;
        let pendingMeta = [];
        let strippedCount = 0;
        let keptRegularSegments = 0;
        let lastDroppedAdBlock = null;
        let lastDroppedAdUrl = '';
        let needsDiscontinuityAfterStrip = false;

        for (let i = 0; i < lines.length; i += 1) {
          const rawLine = lines[i];
          const trimmed = rawLine.trim();

          if (trimmed.startsWith('#EXT-X-DATERANGE:')) {
            if (
              /(CLASS="twitch-stitched-ad"|ID="stitched-ad|twitch-ad-quartile|X-TV-TWITCH-AD|SCTE35-OUT)/i.test(
                trimmed
              )
            ) {
              stripInAdBlock = true;
              continue;
            }
            strippedLines.push(rawLine);
            continue;
          }

          if (trimmed.startsWith('#EXT-X-DISCONTINUITY')) {
            if (stripInAdBlock) {
              stripInAdBlock = false;
              continue;
            }
            strippedLines.push(rawLine);
            continue;
          }

          if (trimmed.startsWith('#EXT-X-PROGRAM-DATE-TIME:') || trimmed.startsWith('#EXT-X-TWITCH-LIVE-SEQUENCE:')) {
            pendingMeta.push(rawLine);
            continue;
          }

          if (trimmed.startsWith('#EXTINF:')) {
            pendingSegIsAd = stripInAdBlock || /(stitched-ad|twitch-stitched-ad|Amazon)/i.test(trimmed);
            pendingMeta.push(rawLine);
            continue;
          }

          if (trimmed && !trimmed.startsWith('#')) {
            if ((stripInAdBlock || pendingSegIsAd) && unreplacedSet.has(trimmed)) {
              lastDroppedAdBlock = [...pendingMeta, rawLine];
              lastDroppedAdUrl = trimmed;
              strippedCount += 1;
              needsDiscontinuityAfterStrip = true;
              pendingMeta = [];
              pendingSegIsAd = false;
              continue;
            }
            if (needsDiscontinuityAfterStrip) {
              const lastLine = strippedLines.length > 0 ? strippedLines[strippedLines.length - 1].trim() : '';
              if (!lastLine.startsWith('#EXT-X-DISCONTINUITY')) {
                strippedLines.push('#EXT-X-DISCONTINUITY');
              }
              needsDiscontinuityAfterStrip = false;
            }
            if (pendingMeta.length > 0) {
              strippedLines.push(...pendingMeta);
              pendingMeta = [];
            }
            pendingSegIsAd = false;
            strippedLines.push(rawLine);
            keptRegularSegments += 1;
            continue;
          }

          if (pendingMeta.length > 0) {
            strippedLines.push(...pendingMeta);
            pendingMeta = [];
          }
          pendingSegIsAd = false;
          strippedLines.push(rawLine);
        }

        if (keptRegularSegments >= 1) {
          return {
            text: strippedLines.join('\n'),
            swappedCount,
            strippedCount,
            remainingAdUrls: []
          };
        }
        if (lastDroppedAdBlock && lastDroppedAdUrl) {
          let dummySegmentUrl = lastDroppedAdUrl;
          try {
            if (playlistUrl) {
              dummySegmentUrl = new URL('__tw_hab_silent_black.ts', playlistUrl).toString();
            }
          } catch {
            // Fallback auf lastDroppedAdUrl
          }
          lastDroppedAdBlock[lastDroppedAdBlock.length - 1] = dummySegmentUrl;
          strippedLines.push(...lastDroppedAdBlock);
          return {
            text: strippedLines.join('\n'),
            swappedCount,
            strippedCount: Math.max(0, strippedCount - 1),
            remainingAdUrls: []
          };
        }
      }

      return {
        text: lines.join('\n'),
        swappedCount,
        strippedCount: 0,
        remainingAdUrls
      };
    }

    function markAdSegmentUrlsBlocked(urls) {
      if (!Array.isArray(urls) || urls.length === 0) return;
      const now = Date.now();
      const expiresAt = now + 60_000;
      for (const [k, exp] of blockedAdSegmentUrls.entries()) {
        if (exp <= now) blockedAdSegmentUrls.delete(k);
      }
      for (let i = 0; i < urls.length; i += 1) {
        blockedAdSegmentUrls.set(urls[i], expiresAt);
      }
    }

    function rememberWarmBackupSession(channel, entry) {
      if (!entry || !entry.mediaUrl) return;
      const now = Date.now();
      warmBackupSessions = warmBackupSessions.filter(
        (s) => s.channel === channel && s.expiresAt > now && s.mediaUrl !== entry.mediaUrl
      );
      warmBackupSessions.unshift({
        channel,
        profileLabel: entry.profileLabel,
        playerType: entry.playerType,
        mediaUrl: entry.mediaUrl,
        resolution: entry.resolution,
        useGmFetch: entry.useGmFetch,
        extraHeaders: entry.extraHeaders,
        expiresAt: now + 60_000
      });
      if (warmBackupSessions.length > 3) {
        warmBackupSessions.length = 3;
      }
    }

    // Pro Kanal: 2K-Wasserfall überspringen, nachdem ein kompletter Durchlauf kein >=1440p-Backup fand.
    // Kanalgebunden gespeichert, damit ein Kanalwechsel das Flag automatisch zurücksetzt.
    let skip2kWaterfallForChannel = false;
    let skip2kWaterfallChannelName = '';

    function isSkip2kWaterfallActive(channel) {
      if (skip2kWaterfallChannelName !== channel) {
        skip2kWaterfallForChannel = false;
        skip2kWaterfallChannelName = channel;
      }
      return skip2kWaterfallForChannel;
    }

    function is2kPlaybackActive() {
      if (cfg.FORCE_H264_COMPAT || sessionForceH264) return false;
      if (isSkip2kWaterfallActive(currentChannel)) return false;
      if (!channelHas2kVariant && activeVideoCodec === 'h264') return false;
      if (domPlaybackIs2k || domPlaybackHeight >= 1440 || activeStreamHeight >= 1440) {
        return true;
      }
      if (channelHas2kVariant) {
        const userForcedLower = domPlaybackHeight > 0 && domPlaybackHeight < 1440;
        return !userForcedLower;
      }
      return false;
    }

    async function fetchBackupForProfile(channel, profile, signal) {
      const tag = profile.tag || 'web';
      const clientId = profile.clientId || cfg.TWITCH_CLIENT_ID || 'kimne78kx3ncx6brgo4mv6wki5h1ko';
      const playerType = profile.playerType;
      const platform = profile.platform || 'web';
      const allowSource = profile.allowSource === false ? 'false' : 'true';
      const useGmFetch = profile.useGmFetch !== false;
      const omitCredentials = Boolean(profile.omitCredentials);
      const extraHeaders = useGmFetch ? buildProfileHeaders(profile) : {};
      const label = `${tag}:${playerType}/${platform}${allowSource === 'false' ? '(no-src)' : ''}`;

      try {
        const token = await fetchAnonymousToken(
          channel,
          clientId,
          playerType,
          platform,
          extraHeaders,
          useGmFetch,
          signal,
          omitCredentials
        );

        const skip2k = isSkip2kWaterfallActive(channel);
        const is2kActive = skip2k ? false : is2kPlaybackActive();
        const forceH264 = Boolean(cfg.FORCE_H264_COMPAT) || sessionForceH264;
        const backupCodecs = forceH264
          ? 'h264'
          : skip2k || (!is2kActive && activeVideoCodec === 'h264')
            ? 'h264,av1,h265'
            : lastSupportedCodecs || 'av1,h265,h264';

        const params = new URLSearchParams({
          allow_source: allowSource,
          allow_audio_only: 'true',
          fast_bread: 'true',
          player_backend: 'mediaplayer',
          cdm: 'wv',
          player: platform === 'android' ? 'twitchandroid' : 'twitchweb',
          supported_codecs: backupCodecs,
          p: String(Math.floor(Math.random() * 9_999_999)),
          sig: token.signature,
          token: token.value
        });

        const masterUrl = `https://usher.ttvnw.net/api/channel/hls/${encodeURIComponent(channel)}.m3u8?${params.toString()}`;
        const masterRes = await profileFetch(masterUrl, { signal, headers: extraHeaders }, useGmFetch, omitCredentials);
        if (!masterRes.ok) throw new Error(`Usher HTTP ${masterRes.status}`);

        const masterText = await masterRes.text();
        if (!masterText.includes('#EXTM3U')) throw new Error('Ungültiges Master-Manifest');

        const requiredCodec = forceH264
          ? 'h264'
          : is2kActive
            ? highResVideoCodec ||
            (activeVideoCodec === 'hevc' || activeVideoCodec === 'av1' ? activeVideoCodec : '')
            : '';
        const effectiveHeight = Math.max(activeStreamHeight, domPlaybackHeight);
        const candidates = selectCandidateVariantsFromMaster(
          masterText,
          requiredCodec,
          effectiveHeight,
          is2kActive
        );
        if (candidates.length === 0) {
          if (is2kActive) {
            logDebug(
              'info',
              `2K-Schutz (${label}, Player: ${effectiveHeight || '?'}p): keine kompatible >=1440p-Variante – übersprungen`
            );
          }
          throw new Error(
            requiredCodec ? `Keine ${requiredCodec.toUpperCase()}-Variante gefunden` : 'Keine Variante gefunden'
          );
        }

        // Alle Kandidaten prüfen und die höchste werbefreie Auflösung wählen
        const settled = await Promise.allSettled(
          candidates.map(async (variant) => {
            const mediaRes = await profileFetch(variant.url, { signal, headers: extraHeaders }, useGmFetch, omitCredentials);
            if (!mediaRes.ok) throw new Error(`Media HTTP ${mediaRes.status}`);

            const mediaText = await mediaRes.text();
            if (!mediaText.includes('#EXTM3U')) throw new Error('Ungültige Media-Playlist');
            if (hasAdMarkers(mediaText)) {
              collectCleanSegmentsFromPlaylist(mediaText);
              if (omitCredentials || playerType === 'picture-by-picture' || playerType === 'autoplay') {
                rememberWarmBackupSession(channel, {
                  profileLabel: label,
                  playerType,
                  mediaUrl: variant.url,
                  resolution: variant.label,
                  useGmFetch,
                  extraHeaders
                });
              }
              throw new Error(`${variant.label} enthält selbst Werbung`);
            }

            return {
              mediaUrl: variant.url,
              resolution: variant.label,
              height: variant.height || 0,
              bandwidth: variant.bandwidth || 0,
              text: mediaText
            };
          })
        );

        const fulfilled = settled
          .filter((r) => r.status === 'fulfilled')
          .map((r) => r.value)
          .sort((a, b) => b.height - a.height || b.bandwidth - a.bandwidth);

        if (fulfilled.length === 0) {
          const reasons = settled
            .map((r) => (r.reason && r.reason.message) || 'Fehler')
            .join(', ');
          throw new Error(reasons || 'Keine werbefreie Variante');
        }

        const winnerVariant = fulfilled[0];

        return {
          profileLabel: label,
          playerType,
          platform,
          mediaUrl: winnerVariant.mediaUrl,
          resolution: winnerVariant.resolution,
          text: winnerVariant.text
        };
      } catch (err) {
        let msg = 'Fehler';
        if (err && err.name === 'AbortError') {
          msg = 'Timeout';
        } else if (err && Array.isArray(err.errors) && err.errors.length > 0) {
          msg = err.errors.map((e) => (e && e.message) || 'Fehler').join(', ');
        } else if (err && err.message) {
          msg = err.message;
        }
        throw new Error(`${label}: ${msg}`);
      }
    }

    async function pollWarmBackupSessions(channel) {
      const now = Date.now();
      warmBackupSessions = warmBackupSessions.filter(
        (s) => s.channel === channel && s.expiresAt > now && !failedBackupProfiles.has(s.profileLabel)
      );
      if (warmBackupSessions.length === 0) return null;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2000);
      try {
        const hit = await Promise.any(
          warmBackupSessions.map(async (session) => {
            const res = await profileFetch(
              session.mediaUrl,
              { signal: controller.signal, headers: session.extraHeaders || {} },
              session.useGmFetch
            );
            if (!res.ok) throw new Error('HTTP ' + res.status);
            const text = await res.text();
            if (!text.includes('#EXTM3U') || hasAdMarkers(text)) {
              throw new Error('noch Werbung');
            }
            return { session, text };
          })
        );
        controller.abort();
        lastActiveBackupProfile = hit.session.profileLabel || '';
        backupSession = {
          channel,
          profileLabel: hit.session.profileLabel || '',
          mediaUrl: hit.session.mediaUrl,
          playerType: hit.session.playerType,
          resolution: hit.session.resolution,
          expiresAt: Date.now() + 60_000
        };
        logDebug(
          'info',
          `Laufende Backup-Session "${hit.session.profileLabel}" (${hit.session.resolution}) jetzt werbefrei!`
        );
        return { text: hit.text, resolution: hit.session.resolution };
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    }

    async function tryFetchBackupPlaylist(channel) {
      const now = Date.now();

      // 1. Gecachte Backup-Session wiederverwenden, solange gültig, nicht gesperrt & werbefrei
      if (
        backupSession &&
        backupSession.channel === channel &&
        backupSession.expiresAt > now &&
        !failedBackupProfiles.has(backupSession.profileLabel)
      ) {
        const cacheController = new AbortController();
        const cacheTimer = setTimeout(() => cacheController.abort(), 2000);
        try {
          const cachedRes = await gmFetch(backupSession.mediaUrl, {
            signal: cacheController.signal,
            timeout: 2000
          });
          if (cachedRes.ok) {
            const cachedText = await cachedRes.text();
            if (cachedText.includes('#EXTM3U') && !hasAdMarkers(cachedText)) {
              lastActiveBackupProfile = backupSession.profileLabel || '';
              return { text: cachedText, resolution: backupSession.resolution };
            }
          }
        } catch {
          // Cache verwerfen und Wasserfall starten
        } finally {
          clearTimeout(cacheTimer);
        }
        backupSession = null;
      }

      // 2. Laufende Backup-Sessions (z. B. PbP / Autoplay) weiter pollen, bevor neues Token gezogen wird
      const warmHit = await pollWarmBackupSessions(channel);
      if (warmHit) {
        return warmHit;
      }

      if (activeWaterfallPromise && activeWaterfallChannel === channel) {
        return activeWaterfallPromise;
      }

      if (now < backupCooldownUntil) {
        return null;
      }

      const playback2k = is2kPlaybackActive();
      const waterfallBudgetMs = playback2k ? 1400 : 3200;

      // 3. Ein-Phasen-Turbo-Wasserfall über alle aktiven Profile parallel
      let allProfiles = Array.isArray(cfg.BACKUP_PROFILES)
        ? cfg.BACKUP_PROFILES.slice()
        : [
          { tag: 'android-mobile-feed', clientId: 'kd1unb4b3q4t58fwlpcbzcbnm76a8fp', platform: 'android', playerType: 'mobile_feed', allowSource: true, useGmFetch: true },
          { tag: 'web-popout', clientId: 'kimne78kx3ncx6brgo4mv6wki5h1ko', platform: 'web', playerType: 'popout', allowSource: true, useGmFetch: false, omitCredentials: true },
          { tag: 'web-mobile', clientId: 'kimne78kx3ncx6brgo4mv6wki5h1ko', platform: 'web', playerType: 'mobile_web', allowSource: true, useGmFetch: false, omitCredentials: true },
          { tag: 'web-pbp-auth', clientId: 'kimne78kx3ncx6brgo4mv6wki5h1ko', platform: 'web', playerType: 'picture-by-picture', allowSource: true, useGmFetch: false },
          { tag: 'web-pbp-anon', clientId: 'kimne78kx3ncx6brgo4mv6wki5h1ko', platform: 'web', playerType: 'picture-by-picture', allowSource: true, useGmFetch: false, omitCredentials: true },
          { tag: 'android-app', clientId: 'kd1unb4b3q4t58fwlpcbzcbnm76a8fp', platform: 'android', playerType: 'picture-by-picture', allowSource: true, useGmFetch: true },
          { tag: 'android-app', clientId: 'kd1unb4b3q4t58fwlpcbzcbnm76a8fp', platform: 'android', playerType: 'site', allowSource: true, useGmFetch: true },
          { tag: 'tv-client', clientId: 'ue6666qo983tsx6so1t0vnawi233wa', platform: 'web', playerType: 'embed', allowSource: false, useGmFetch: true },
          { tag: 'web', clientId: 'kimne78kx3ncx6brgo4mv6wki5h1ko', platform: 'web', playerType: 'autoplay', allowSource: false, useGmFetch: true },
          { tag: 'web', clientId: 'kimne78kx3ncx6brgo4mv6wki5h1ko', platform: 'web', playerType: 'frontpage', allowSource: true, useGmFetch: false, omitCredentials: true },
          { tag: 'web', clientId: 'kimne78kx3ncx6brgo4mv6wki5h1ko', platform: 'web', playerType: 'embed', allowSource: false, useGmFetch: true },
          { tag: 'web', clientId: 'kimne78kx3ncx6brgo4mv6wki5h1ko', platform: 'web', playerType: 'channel_home_live', allowSource: true, useGmFetch: false, omitCredentials: true }
        ];

      // PS4-Pre-Roll-Profil immer ganz nach vorne setzen
      if (!allProfiles.some((p) => p.tag === 'ps4')) {
        allProfiles.unshift({
          tag: 'ps4',
          clientId: 'kimne78kx3ncx6brgo4mv6wki5h1ko',
          platform: 'ps4',
          playerType: 'site',
          allowSource: true,
          useGmFetch: true
        });
      }

      const getProfileKey = (p) =>
        `${p.tag || 'web'}:${p.playerType}/${p.platform || 'web'}${p.allowSource === false ? '(no-src)' : ''}`;
      const activeProfiles = allProfiles.filter((p) => {
        const key = getProfileKey(p);
        if (failedBackupProfiles.has(key)) {
          logDebug('info', `Überspringe gesperrtes Profil "${key}" für Kanal "${channel}"`);
          return false;
        }
        return true;
      });

      const masterController = new AbortController();
      activeWaterfallController = masterController;
      activeWaterfallChannel = channel;

      async function runWaterfallPhase(profilesList, budgetMs) {
        if (!profilesList || profilesList.length === 0) return { winner: null, errors: [] };
        const phaseController = new AbortController();
        const onMasterAbort = () => phaseController.abort();
        masterController.signal.addEventListener('abort', onMasterAbort, { once: true });
        const phaseTimer = setTimeout(() => phaseController.abort(), budgetMs);

        try {
          const winner = await Promise.any(
            profilesList.map((profile) => fetchBackupForProfile(channel, profile, phaseController.signal))
          );
          phaseController.abort();
          return { winner, errors: [] };
        } catch (aggErr) {
          const errors =
            aggErr && Array.isArray(aggErr.errors)
              ? aggErr.errors.map((e) => (e && e.message) || String(e))
              : [(aggErr && aggErr.message) || 'Unbekannt'];
          return { winner: null, errors };
        } finally {
          clearTimeout(phaseTimer);
          masterController.signal.removeEventListener('abort', onMasterAbort);
        }
      }

      activeWaterfallPromise = (async () => {
        try {
          const allErrors = [];
          let winner = null;

          if (activeProfiles.length > 0 && !masterController.signal.aborted) {
            const p = await runWaterfallPhase(activeProfiles, waterfallBudgetMs);
            winner = p.winner;
            allErrors.push(...p.errors);
          }

          if (!winner && playback2k && channel === currentChannel && !masterController.signal.aborted) {
            isSkip2kWaterfallActive(channel);
            skip2kWaterfallForChannel = true;
            logDebug(
              'info',
              `2K: kein >=1440p-Backup für "${channel}" – starte sofort 1080p-Backup-Fallback`
            );
            const pFallback = await runWaterfallPhase(activeProfiles, 2200);
            winner = pFallback.winner;
            allErrors.push(...pFallback.errors);
          }

          if (channel !== currentChannel) {
            return null;
          }

          if (winner) {
            backupCooldownUntil = 0;
            lastActiveBackupProfile = winner.profileLabel || '';
            backupSession = {
              channel,
              profileLabel: winner.profileLabel || '',
              mediaUrl: winner.mediaUrl,
              playerType: winner.playerType,
              resolution: winner.resolution,
              expiresAt: Date.now() + 60_000
            };

            logDebug(
              'info',
              `Backup-Treffer via "${winner.profileLabel}" (${winner.resolution}) für Kanal "${channel}"`
            );

            return { text: winner.text, resolution: winner.resolution };
          }

          const cooldownMs = Date.now() - channelOpenedAt < 15_000 ? 700 : 2500;
          backupCooldownUntil = Date.now() + cooldownMs;
          if (cfg.DEBUG_MODE) {
            logDebug('warn', `Backup-Varianten fehlgeschlagen (${cooldownMs}ms Cooldown): ${allErrors.join(' | ')}`);
          }
          return null;
        } finally {
          if (activeWaterfallController === masterController) {
            activeWaterfallController = null;
            activeWaterfallPromise = null;
            activeWaterfallChannel = '';
          }
        }
      })();

      return activeWaterfallPromise;
    }

    async function handleMediaPlaylist(input, init, url) {
      const normUrl = normalizeMediaUrlKey(url);
      const detectedCodec = playlistCodecMap.get(url) || playlistCodecMap.get(normUrl) || '';
      if (detectedCodec) {
        activeVideoCodec = detectedCodec;
      }
      const detectedHeight = playlistResolutionMap.get(url) || playlistResolutionMap.get(normUrl) || 0;
      if (detectedHeight > 0) {
        activeStreamHeight = detectedHeight;
      } else if (activeStreamHeight === 0 && maxMasterHeight >= 1440 && activeVideoCodec !== 'h264') {
        activeStreamHeight = maxMasterHeight;
      }

      if (!loggedFirstMediaPlaylist) {
        loggedFirstMediaPlaylist = true;
        logDebug(
          'info',
          `Erste Media-Playlist abgefangen für "${currentChannel || 'unbekannt'}" (Codec: ${activeVideoCodec || 'unbekannt'}, Höhe: ${activeStreamHeight || '?'}p): ${url}`
        );
      }

      const requestChannel = currentChannel;
      const originalResponse = await originalFetch(input, init);
      if (!originalResponse.ok) {
        return originalResponse;
      }

      const originalText = await originalResponse.text();
      if (requestChannel && requestChannel !== currentChannel) {
        return createPlaylistResponse(originalText, originalResponse.status, originalResponse.statusText);
      }

      if (!hasAdMarkers(originalText)) {
        if (adActive || wasServingBackup) {
          cleanPlaylistStreak += 1;
          const adBreakEnded = cleanPlaylistStreak >= 2 && Date.now() - lastAdDetectedAt >= 4000;
          if (!adBreakEnded) {
            return createPlaylistResponse(
              applyHlsContinuity(originalText, false),
              originalResponse.status,
              originalResponse.statusText
            );
          }
          loggedAdMasked = false;
          cleanPlaylistStreak = 0;
          const isTransitionBack = wasServingBackup || adActive;
          backupCooldownUntil = 0;
          wasServingBackup = false;
          adActive = false;
          logDebug('info', `Werbepause beendet – zurück auf regulären 1080p60-Stream ("${currentChannel}")`);
          postStatus('idle', '');
          const finalText = applyHlsContinuity(originalText, isTransitionBack);
          return createPlaylistResponse(finalText, originalResponse.status, originalResponse.statusText);
        }
        loggedAdMasked = false;
        cleanPlaylistStreak = 0;
        backupCooldownUntil = 0;
        const finalText = applyHlsContinuity(originalText, false);
        return createPlaylistResponse(finalText, originalResponse.status, originalResponse.statusText);
      }

      if (!currentChannel) {
        return createPlaylistResponse(originalText, originalResponse.status, originalResponse.statusText);
      }

      cleanPlaylistStreak = 0;
      lastAdDetectedAt = Date.now();
      if (!adActive) {
        adActive = true;
        if (is2kPlaybackActive() && (domPlaybackIs2k || domPlaybackHeight >= 1440) && !loggedDom2kGuard) {
          loggedDom2kGuard = true;
          logDebug(
            'info',
            `2K-Schutz über Player-Auflösung (${domPlaybackHeight}p) aktiv – blockiere inkompatible 1080p/H.264-Backups`
          );
        }
        logDebug('warn', `Werbung im Manifest erkannt ("${currentChannel}") – starte Backup-Wasserfall`);
      }

      const activeChannel = currentChannel;
      const backup = await tryFetchBackupPlaylist(activeChannel);
      if (activeChannel !== currentChannel) {
        return createPlaylistResponse(originalText, originalResponse.status, originalResponse.statusText);
      }

      if (backup) {
        loggedAdMasked = false;
        const isTransitionToBackup = !wasServingBackup;
        wasServingBackup = true;
        const backupText = applyHlsContinuity(backup.text, isTransitionToBackup);
        postStatus('backup', `Adblock: ${backup.resolution} Backup aktiv`, false);
        return createPlaylistResponse(backupText, 200, 'OK');
      }

      const isFallbackTransition = wasServingBackup;
      const swapResult = swapAdSegmentsInPlaylist(originalText, Boolean(cfg.STRICT_MODE), url);

      if (swapResult.swappedCount > 0 && swapResult.remainingAdUrls.length === 0 && swapResult.strippedCount === 0) {
        loggedAdMasked = false;
        wasServingBackup = true;
        logDebug('info', `Segment-Swap erfolgreich (${swapResult.swappedCount} Werbesegmente ersetzt)`);
        postStatus('backup', 'Adblock: Segment-Swap Backup aktiv', false);
        return createPlaylistResponse(
          applyHlsContinuity(swapResult.text, isFallbackTransition),
          200,
          'OK'
        );
      }

      wasServingBackup = false;

      if (cfg.STRICT_MODE) {
        if (swapResult.remainingAdUrls.length > 0) {
          markAdSegmentUrlsBlocked(swapResult.remainingAdUrls);
        }
        if (swapResult.remainingAdUrls.length > 0 || swapResult.strippedCount > 0) {
          backupCooldownUntil =
            Date.now() + (Date.now() - channelOpenedAt < 15_000 ? 700 : warmBackupSessions.length > 0 ? 800 : 1800);
        }
        if (!loggedAdMasked) {
          loggedAdMasked = true;
          logDebug(
            'warn',
            `Strikter Modus: ${swapResult.strippedCount} Werbesegmente entfernt, ${swapResult.remainingAdUrls.length} hart blockiert`
          );
        }
        postStatus('ad-masked', 'Werbung wird blockiert', true);
        return createPlaylistResponse(
          applyHlsContinuity(swapResult.text, isFallbackTransition),
          originalResponse.status,
          originalResponse.statusText
        );
      }

      postStatus('idle', '', false);
      logDebug('warn', 'Alle Backup-Varianten fehlgeschlagen – stiller Fallback auf Original-Manifest');
      return createPlaylistResponse(
        applyHlsContinuity(originalText, isFallbackTransition),
        originalResponse.status,
        originalResponse.statusText
      );
    }

    async function handleUsherMasterPlaylist(input, init, channel, url) {
      let fetchTarget = input;
      try {
        const parsed = new URL(url);
        const origCodecs = parsed.searchParams.get('supported_codecs');
        if (origCodecs) {
          lastSupportedCodecs = origCodecs;
        }
        const origTranscode = parsed.searchParams.get('transcode_mode');
        if (origTranscode) {
          lastTranscodeMode = origTranscode;
        }
        if ((cfg.FORCE_H264_COMPAT || sessionForceH264) && parsed.searchParams.has('supported_codecs')) {
          parsed.searchParams.set('supported_codecs', 'h264');
          const rewrittenUrl = parsed.toString();
          fetchTarget = typeof input === 'string' ? rewrittenUrl : new Request(rewrittenUrl, input);
        }
      } catch {
        // Original-Input beibehalten
      }

      const res = proxyEnabled
        ? await fetchViaProxyWithFallback(fetchTarget, init, channel, url)
        : await originalFetch(fetchTarget, init);

      if (!res.ok) return res;
      const masterText = await res.text();
      recordMasterPlaylistCodecs(masterText, channel);
      if ((!proxyEnabled || proxyFailedForChannel) && channel) {
        tryFetchBackupPlaylist(channel).catch(() => { });
      }
      return createPlaylistResponse(masterText, res.status, res.statusText);
    }

    g.fetch = function hookedFetch(input, init) {
      const url = extractRequestUrl(input);

      // 0. Client-Side-Ads (edge.ads.twitch.tv) stumm abfangen
      if (EDGE_ADS_REGEX.test(url)) {
        return Promise.resolve(
          new Response('', {
            status: 200,
            statusText: 'OK',
            headers: { 'Content-Type': 'application/json' }
          })
        );
      }

      // 0b. Hart blockierte Werbesegment-URLs & Same-Origin-Dummy-TS aus dem Strikten Modus abfangen
      if (/\/__tw_hab_silent_black\.ts(?:\?|$)/i.test(url)) {
        return Promise.resolve(
          new Response(SILENT_BLACK_TS, {
            status: 200,
            statusText: 'OK',
            headers: { 'Content-Type': 'video/mp2t' }
          })
        );
      }
      const blockedExp = blockedAdSegmentUrls.get(url);
      if (blockedExp) {
        if (blockedExp > Date.now()) {
          return Promise.resolve(
            new Response(SILENT_BLACK_TS, {
              status: 200,
              statusText: 'OK',
              headers: { 'Content-Type': 'video/mp2t' }
            })
          );
        }
        blockedAdSegmentUrls.delete(url);
      }

      // 1. Master-Manifest (usher.ttvnw.net/api/channel/hls/<channel>.m3u8)
      const usherMatch = url.match(USHER_CHANNEL_REGEX);
      if (usherMatch) {
        const channel = decodeURIComponent(usherMatch[1]).toLowerCase();
        if (currentChannel !== channel) {
          resetChannelState(channel, 'Usher');
          if (statusChannel) {
            try {
              statusChannel.postMessage({ type: 'channel', channel });
            } catch {
              // Ignorieren
            }
          }
        }

        return handleUsherMasterPlaylist(input, init, channel, url);
      }

      // 2. Media-Playlists im lokalen Modus (oder nach Proxy-Fallback) auf Ad-Marker prüfen
      if (
        (!proxyEnabled || proxyFailedForChannel) &&
        !USHER_HOST_REGEX.test(url) &&
        MEDIA_PLAYLIST_REGEX.test(url) &&
        !VOD_REGEX.test(url) &&
        !SEGMENT_REGEX.test(url)
      ) {
        return handleMediaPlaylist(input, init, url);
      }

      return originalFetch(input, init);
    };

    logDebug(
      'log',
      `Hybrid-Hook aktiv (Modus: ${proxyEnabled ? 'Stufe 1: 1080p Proxy + Lokal-Fallback' : 'Stufe 2: Lokal'})`
    );
  }

  // Main-Thread Fallback-Hook direkt auf pageWindow
  installFetchHook(CONFIG, 'Main', pageWindow);

  // Client-Side-Ads (edge.ads.twitch.tv) auch per XMLHttpRequest auf pageWindow blocken
  if (typeof pageWindow.XMLHttpRequest === 'function') {
    const origXhrOpen = pageWindow.XMLHttpRequest.prototype.open;
    const origXhrSend = pageWindow.XMLHttpRequest.prototype.send;
    pageWindow.XMLHttpRequest.prototype.open = function patchedXhrOpen(method, url, ...rest) {
      this.__twBlockEdgeAds = /^https?:\/\/edge\.ads\.twitch\.tv\//i.test(String(url || ''));
      return origXhrOpen.call(this, method, url, ...rest);
    };
    pageWindow.XMLHttpRequest.prototype.send = function patchedXhrSend(body) {
      if (this.__twBlockEdgeAds) {
        try {
          Object.defineProperty(this, 'readyState', { value: 4, configurable: true });
          Object.defineProperty(this, 'status', { value: 200, configurable: true });
          Object.defineProperty(this, 'responseText', { value: '', configurable: true });
          Object.defineProperty(this, 'response', { value: '', configurable: true });
        } catch {
          // Ignorieren
        }
        queueMicrotask(() => {
          if (typeof this.onreadystatechange === 'function') this.onreadystatechange();
          if (typeof this.onload === 'function') this.onload();
          this.dispatchEvent(new Event('load'));
          this.dispatchEvent(new Event('loadend'));
        });
        return;
      }
      return origXhrSend.call(this, body);
    };
  }

  // ============================================================================
  // WORKER-INTERCEPTION über unsafeWindow.Worker
  // ============================================================================
  const OriginalURL = pageWindow.URL;
  const originalRevokeObjectURL = OriginalURL.revokeObjectURL.bind(OriginalURL);
  const protectedWorkerBlobUrls = new Set();

  OriginalURL.revokeObjectURL = function patchedRevokeObjectURL(url) {
    if (protectedWorkerBlobUrls.has(url)) {
      setTimeout(() => {
        protectedWorkerBlobUrls.delete(url);
        try {
          originalRevokeObjectURL(url);
        } catch {
          // Ignorieren
        }
      }, 10000);
      return;
    }
    try {
      return originalRevokeObjectURL(url);
    } catch {
      return undefined;
    }
  };

  const OriginalWorker = pageWindow.Worker;
  if (typeof OriginalWorker !== 'function') {
    return;
  }

  function isTargetPlayerWorker(urlStr) {
    return (
      urlStr.startsWith('blob:') ||
      urlStr.startsWith('/') ||
      /amazon-ivs|wasmworker|twitch.*worker|hls.*worker/i.test(urlStr) ||
      /^https?:\/\/[^/]*(twitch\.tv|twitchcdn\.net|ttvnw\.net|jtvnw\.net|cloudfront\.net)\//i.test(urlStr)
    );
  }

  function buildWorkerBootstrapSource(originalUrl, isModuleWorker) {
    CONFIG.INITIAL_CHANNEL = getChannelFromLocation() || CONFIG.INITIAL_CHANNEL;
    const configJson = JSON.stringify(CONFIG);
    const serializedHook = installFetchHook.toString();
    const safeUrlJson = JSON.stringify(originalUrl);

    if (isModuleWorker) {
      return `
${serializedHook}
installFetchHook(${configJson}, 'Worker');
import(${safeUrlJson}).catch(function (err) {
  console.error('[TwitchAdblock][Worker] Modul-Import fehlgeschlagen:', err);
});
`;
    }

    return `
${serializedHook}
installFetchHook(${configJson}, 'Worker');
try {
  importScripts(${safeUrlJson});
} catch (err) {
  try {
    var xhr = new XMLHttpRequest();
    xhr.open('GET', ${safeUrlJson}, false);
    xhr.send();
    if (xhr.status >= 200 && xhr.status < 300 && xhr.responseText) {
      (0, eval)(xhr.responseText);
    } else {
      console.warn('[TwitchAdblock][Worker] importScripts & XHR-Fallback fehlgeschlagen:', err, xhr.status);
    }
  } catch (xhrErr) {
    console.warn('[TwitchAdblock][Worker] importScripts & XHR-Fallback fehlgeschlagen:', err, xhrErr);
  }
}
`;
  }

  function PatchedWorker(scriptURL, options) {
    const urlStr = typeof scriptURL === 'string' ? scriptURL : String(scriptURL);

    if (!isTargetPlayerWorker(urlStr)) {
      return new OriginalWorker(scriptURL, options);
    }

    const isModuleWorker = Boolean(options && options.type === 'module');
    if (urlStr.startsWith('blob:')) {
      protectedWorkerBlobUrls.add(urlStr);
    }

    try {
      const bootstrapCode = buildWorkerBootstrapSource(urlStr, isModuleWorker);
      const blob = new Blob([bootstrapCode], { type: 'application/javascript' });
      const injectedBlobUrl = OriginalURL.createObjectURL(blob);

      if (CONFIG.DEBUG_MODE) {
        console.log('[TwitchAdblock][Main] Player-Worker abgefangen & Hybrid-Hook injiziert:', urlStr);
      }

      const worker = new OriginalWorker(injectedBlobUrl, options);

      setTimeout(() => {
        try {
          originalRevokeObjectURL(injectedBlobUrl);
        } catch {
          // Ignorieren
        }
      }, 10000);

      return worker;
    } catch (err) {
      if (CONFIG.DEBUG_MODE) {
        console.warn('[TwitchAdblock][Main] Worker-Injektion fehlgeschlagen, starte Original-Worker:', err);
      }
      return new OriginalWorker(scriptURL, options);
    }
  }

  PatchedWorker.prototype = OriginalWorker.prototype;
  Object.setPrototypeOf(PatchedWorker, OriginalWorker);
  pageWindow.Worker = PatchedWorker;
})();
