// ==UserScript==
// @name         Last.fm Artwork Upload Helper
// @namespace    https://github.com/chr1sx/Last.fm-Artwork-Upload-Helper
// @version      2.1.2
// @description  A userscript that streamlines the process of uploading album artwork to Last.fm with visual missing artwork detection and batch mode support
// @author       chr1sx
// @match        https://www.last.fm/*
// @match        https://covers.musichoarders.xyz/*
// @grant        GM_xmlhttpRequest
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        unsafeWindow
// @connect      covers.musichoarders.xyz
// @connect      *
// @run-at       document-idle
// @inject-into  content
// @license      MIT
// @icon         https://raw.githubusercontent.com/chr1sx/Last.fm-Artwork-Upload-Helper/refs/heads/main/Images/logo-128.png
// @downloadURL https://update.greasyfork.org/scripts/554242/Lastfm%20Artwork%20Upload%20Helper.user.js
// @updateURL https://update.greasyfork.org/scripts/554242/Lastfm%20Artwork%20Upload%20Helper.meta.js
// ==/UserScript==

(function () {
    'use strict';

    if (document.documentElement.hasAttribute('data-mh-helper-loaded')) {
        console.warn('[MH] Another copy of Last.fm Artwork Upload Helper is already running on this page (userscript and extension both enabled?). Disable one of them.');
        return;
    }
    document.documentElement.setAttribute('data-mh-helper-loaded', '2.1.2');
    const mhDebug = (e) => console.debug('[MH]', e);

    const BUILTIN_SOURCES = [
        'Amazon Music', 'Bandcamp', 'Beatport', 'BOOTH', 'Bugs', 'Deezer', 'Discogs', 'FLO',
        'Gaana', 'iTunes', 'KuGou', 'LINE MUSIC', 'Melon', 'MusicBrainz', 'OTOTOY',
        'Qobuz', 'SoundCloud', 'THWiki', 'TIDAL'
    ];
    const DEFAULT_BUILTIN_SOURCES = [
        'Amazon Music', 'Bandcamp', 'Beatport', 'Deezer', 'Discogs', 'iTunes', 'Qobuz', 'TIDAL'
    ];
    const DEFAULT_WEBSITE_SOURCES = [
        'Bandcamp', 'Deezer', 'Discogs', 'iTunes', 'KuGou', 'Qobuz', 'Spotify'
    ];

    const DEFAULT_CONFIG = {
        theme: 'auto',
        resolution: '0',
        sources: DEFAULT_BUILTIN_SOURCES.slice(),
        builtinSources: DEFAULT_BUILTIN_SOURCES.slice(),
        websiteSources: DEFAULT_WEBSITE_SOURCES.slice(),
        country: 'us',
        remoteAgent: 'lastfm-mh-integration/3.4',
        searchEngine: 'builtin',
        showMissingIndicators: true,
        openInNewTab: true,
        openCovInstead: true,
        compressImages: true,
        animate: true,
        batchOnlyMissing: true,
        hideUploadedNextRun: true,
        batchPages: 6,
        showBatchPanel: true,
        startCollapsedBatch: true
    };

    let MH_CONFIG = {};

    const BATCH_STATE_KEY = 'mh_batch_state';

    function isBuiltinFrameEvent(event) {
        return !!BUILTIN.iframe && event.source === BUILTIN.iframe.contentWindow;
    }

    const BUILTIN = {
        iframe: null,
        overlay: null,
        busy: false,
        ready: false,
        readyTimer: null,
    };

    const BUILTIN_URL_PREFIX = 'mh-builtin-search:?';
    const BUILTIN_SEARCH_HTML = "<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\" />\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\" />\n<title>Built-in Search</title>\n<meta name=\"referrer\" content=\"same-origin\" />\n<style>\n:root {\n  --bg-back: #17171a;\n  --bg-front: #28282ce6;\n  --bg-control: #454545cc;\n  --fg-primary: #fafafa;\n  --fg-secondary: #fafafa;\n  --color-border: #494c50;\n  --color-icons: #ffffff;\n  --color-highlight: #ebff0a;\n  --color-placeholder: #626262;\n  --header-height: 56px;\n  --radius: 6px;\n  color-scheme: dark;\n}\n[data-theme=\"light\"] {\n  color-scheme: light;\n  --bg-back: #ececec;\n  --bg-front: #f3f3f3dd;\n  --bg-control: #ffffffcc;\n  --fg-primary: #1c1c1c;\n  --fg-secondary: #888888;\n  --color-border: #ced4da;\n  --color-icons: #333333;\n  --color-highlight: #0caeff;\n  --color-placeholder: #cfd7dd;\n}\n\n* { box-sizing: border-box; }\nbody {\n  margin: 0;\n  background-color: var(--bg-back);\n  color: var(--fg-primary);\n  font-family: Roboto, \"Helvetica Neue\", Arial, sans-serif;\n  overflow-x: hidden;\n  overflow-y: scroll;\n  -webkit-font-smoothing: antialiased;\n  user-select: none;\n  -moz-user-select: none;\n  -webkit-user-select: none;\n}\n[data-theme=\"dark\"] { background-color: var(--bg-back); color: var(--fg-primary); }\n[data-theme=\"light\"] { background-color: var(--bg-back); color: var(--fg-primary); }\n\n\na { color: inherit; outline: none; text-decoration: none; }\na[href]:hover, a[href]:focus { text-decoration: underline; }\n\n.wrapper { width: 100%; max-width: 820px; margin: 0 auto; padding: 0 24px; }\nmain > .wrapper { padding-top: 0; padding-bottom: 24px; }\n\n.topbar {\n  position: relative;\n  z-index: 90;\n  background-color: var(--bg-front);\n  backdrop-filter: blur(12px) saturate(210%);\n  -webkit-backdrop-filter: blur(12px) saturate(210%);\n  box-shadow: #0000000f 0 1px 2px, #0000000f 0 1px 1px;\n  font-size: 14px;\n  transition: box-shadow 0.1s linear;\n}\nbody.sticky-header .topbar { position: sticky; top: 0; }\n@media (min-height: 700px) { .topbar { position: sticky; top: 0; } }\n.toolbar-row {\n  max-width: 820px;\n  margin: 0 auto;\n  padding: 8px 25px;\n  min-height: 26px;\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n}\n.toolbar { display: flex; align-items: center; font-size: 8px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; color: var(--fg-secondary); white-space: nowrap; }\n.toolbar a { color: var(--fg-secondary); text-decoration: none; }\n.toolbar a:hover, .toolbar a:focus { text-decoration: underline; }\n.toolbar a.active { color: var(--fg-primary); text-decoration: underline; }\n.toolbar .sep { margin: 0 8px; color: var(--fg-secondary); }\n\n.search {\n  display: grid;\n  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 96px 192px 42px;\n  grid-template-areas: \"artist album resolution country submit\";\n  grid-template-rows: 36px;\n  align-items: stretch;\n  background-color: var(--bg-control);\n  backdrop-filter: blur(12px) saturate(210%);\n  -webkit-backdrop-filter: blur(12px) saturate(210%);\n  border: 1px solid var(--color-border);\n  border-radius: 6px;\n  margin: 0 auto;\n  padding: 0;\n  width: calc(100% - 48px);\n  max-width: 772px;\n  height: 38px;\n  position: relative;\n  z-index: 100;\n}\n.search label[for=\"artist\"] { grid-area: artist; }\n.search label[for=\"album\"] { grid-area: album; }\n.search label[for=\"resolution\"] { grid-area: resolution; }\n.search label[for=\"country\"] { grid-area: country; }\n.search button[type=\"submit\"] { grid-area: submit; }\n\n.search label {\n  position: relative;\n  display: flex;\n  align-items: center;\n  background-color: transparent;\n  border: none;\n  border-radius: 6px;\n  height: 36px;\n}\n.search label:focus-within { z-index: 110; box-shadow: 0 0 0 3px var(--color-highlight); }\n.search input, .search select {\n  width: 100%;\n  height: 36px;\n  padding: 8px 12px 8px 34px;\n  background-color: transparent;\n  border: none;\n  border-radius: 6px;\n  color: var(--fg-primary);\n  font-size: 14px;\n  font-family: inherit;\n  outline: none;\n}\n.search input:focus, .search select:focus { outline: none; }\n.search input::placeholder { color: var(--fg-secondary); }\n.search input[type=\"number\"] { padding-left: 34px; -moz-appearance: textfield; appearance: textfield; }\n.search input[type=\"number\"]::-webkit-outer-spin-button, .search input[type=\"number\"]::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }\n.search select {\n  appearance: none;\n  -webkit-appearance: none;\n  background-image: url('data:image/svg+xml,%3csvg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 16 16\"%3e%3cpath fill=\"none\" stroke=\"black\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M2 5l6 6 6-6\"/%3e%3c/svg%3e');\n  background-position: right 12px center;\n  background-size: 16px 12px;\n  background-repeat: no-repeat;\n  padding-right: 28px;\n}\n[data-theme=\"dark\"] .search select { background-image: url('data:image/svg+xml,%3csvg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 16 16\"%3e%3cpath fill=\"none\" stroke=\"white\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M2 5l6 6 6-6\"/%3e%3c/svg%3e'); }\n\n.search label .f-icon { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); color: var(--fg-secondary); pointer-events: none; }\n.search label { position: relative; }\n.search button.submit .submit-icon { color: var(--fg-primary); }\n\n.search button.submit {\n  grid-area: submit;\n  position: relative;\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  height: 36px;\n  background-color: transparent;\n  border: none;\n  border-left: 1px solid var(--color-border);\n  border-radius: 6px;\n  color: var(--fg-primary);\n  cursor: pointer;\n}\n.search button.submit:hover { background-color: var(--bg-back); }\n.search button.submit:focus-visible, .search button.submit:active { z-index: 10; box-shadow: 0 0 0 3px var(--color-highlight); }\n.search button.submit .submit-icon { position: static; transform: none; }\n\n.sources { display: flex; flex-wrap: wrap; justify-content: center; gap: 2px; max-width: 820px; margin: 0 auto; padding: 10px 24px 12px; list-style: none; }\n.sources li { display: inline-flex; list-style: none; }\n.sources label { position: relative; display: inline-flex; align-items: center; gap: 6px; padding: 4px 8px; margin: 2px; border-radius: 6px; font-size: 12px; font-weight: 700; color: var(--fg-secondary); background: transparent; border: none; cursor: pointer; user-select: none; }\n.sources input { accent-color: var(--color-highlight); width: 12px; height: 12px; position: absolute; opacity: 0; margin: 0; pointer-events: none; }\n.sources label:has(input:focus-visible) { box-shadow: 0 0 0 3px var(--color-highlight); }\n.sources label:has(input:checked) { background-color: var(--fg-primary); color: var(--bg-back); }\n[data-theme=\"dark\"] .sources label:has(input:disabled) { color: #555; }\n[data-theme=\"light\"] .sources label:has(input:disabled) { color: #d0d0d0; }\n\n.results { display: flex; position: relative; color: var(--fg-secondary); flex-direction: column; font-size: 12px; line-height: 1.5; }\n\n.source-group { position: relative; margin-top: 16px; margin-bottom: 0; }\n.source-group > summary::before { content: \"\"; position: absolute; left: 0; right: 0; top: 50%; height: 1px; background: var(--color-border); pointer-events: none; z-index: -1; }\n.source-group > summary {\n  position: relative;\n  z-index: 80;\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  padding: 2px 8px;\n  font-weight: 500;\n  list-style: none;\n  cursor: pointer;\n  color: var(--fg-primary);\n  background-color: transparent;\n  border-radius: 6px;\n  isolation: isolate;\n}\n.source-group > summary::-webkit-details-marker { display: none; }\n.source-group .sum-left {\n  display: flex;\n  align-items: center;\n  gap: 0;\n  min-width: 0;\n  position: relative;\n  z-index: 1;\n  background-color: var(--bg-back);\n  border-radius: 8px;\n  padding: 0 4px;\n}\n.source-group .chip { padding-right: 0; background-color: var(--bg-back); border-radius: 8px; pointer-events: all; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.source-group .status-icon { width: 14px; height: 14px; flex: none; margin-right: 6px; color: var(--fg-secondary); }\n.source-group .status-icon.loading svg { animation: cov-spin 0.7s linear infinite; transform-origin: center; }\n.source-group .status-icon.error { color: #fa5858; }\n.source-group .status-icon.ok { color: var(--color-highlight); }\n.source-group .sum-country { color: var(--fg-secondary); font-weight: 400; white-space: pre; }\n.source-group .sum-right { display: flex; align-items: center; gap: 8px; color: var(--fg-secondary); font-weight: 400; font-size: 12px; position: relative; z-index: 1; background-color: var(--bg-back); border-radius: 8px; padding: 0 4px; }\n.source-group .chev { transition: transform 0.15s linear; color: var(--fg-secondary); }\n.source-group[open] > summary .chev { transform: rotate(180deg); }\n.source-group .grid {\n  display: grid;\n  grid-gap: 24px;\n  grid-template-columns: repeat(auto-fill, minmax(min(160px, calc(50% - 12px)), 1fr));\n}\n.source-group .grid:not(:empty) { margin-top: 24px; margin-bottom: 0; }\n\narticle.cover { text-align: center; transition: opacity 0.1s linear, filter 0.1s linear; }\narticle.cover.filtered { opacity: 0.3; filter: blur(6px); pointer-events: none; }\narticle.cover .media {\n  isolation: isolate;\n  position: relative;\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  border-radius: 6px;\n  transition: box-shadow 0.1s linear;\n  aspect-ratio: 1;\n}\narticle.cover .art {\n  position: relative;\n  display: block;\n  width: 100%;\n  height: 100%;\n  padding: 0;\n  line-height: 0;\n  border-radius: 6px;\n}\narticle.cover .art img {\n  display: block;\n  width: 100%;\n  height: 100%;\n  object-fit: cover;\n  border-radius: 6px;\n}\narticle.cover .art::after {\n  content: \"\";\n  position: absolute;\n  inset: -5px;\n  border: 5px solid var(--color-highlight);\n  border-radius: 10px;\n  opacity: 0;\n  pointer-events: none;\n  transition: opacity 0.1s linear;\n}\narticle.cover .media:hover .art::after,\narticle.cover .media:focus .art::after,\narticle.cover .media:focus-within .art::after {\n  opacity: 1;\n}\narticle.cover .media .image {\n  display: flex;\n  width: 100%;\n  height: 100%;\n  border-radius: 6px;\n  justify-content: center;\n  align-items: center;\n  background-color: transparent;\n  transition: background-color 0.3s linear;\n}\narticle.cover .media .image:not([data-loaded]) { width: 100%; aspect-ratio: 1; background-color: var(--color-placeholder); }\narticle.cover .media img { max-width: 100%; max-height: 100%; background-color: var(--color-placeholder); box-shadow: #0000001f 0 1px 6px, #0000001f 0 1px 4px; border-radius: 6px; animation: fade 0.1s linear; }\narticle.cover .details { position: absolute; left: 0; bottom: 0; width: 100%; padding: 7px 8px; background-color: #0008; border-radius: 6px; box-shadow: #0000001f 0 -1px 6px, #0000001f 0 -1px 4px; color: #fff; font-size: 11px; text-align: left; text-shadow: 1px 1px #000000; opacity: 0; transition: opacity 0.1s linear; pointer-events: none; line-height: 1.3; }\narticle.cover .details:empty { display: none; }\narticle.cover:hover .details, article.cover:focus-within .details, article.cover .details:focus { opacity: 1; }\narticle.cover .detail-row { display: flex; align-items: center; gap: 6px; line-height: 1.35; }\narticle.cover .detail-row + .detail-row { margin-top: 1px; }\narticle.cover .detail-row .d-icon { flex: none; opacity: 0.8; width: 11px; height: 11px; }\narticle.cover .detail-row .d-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }\narticle.cover .caption { display: inline-block; margin-top: 6px; font-size: 12px; font-weight: 600; color: inherit; text-align: center; text-decoration: none; max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\narticle.cover .caption:hover, article.cover .caption:focus { text-decoration: underline; }\n\n.autocomplete { position: absolute; top: calc(100% + 4px); left: 0; right: 0; z-index: 95; display: none; background-color: var(--bg-back); border: 1px solid var(--color-border); border-radius: 6px; padding: 4px; box-shadow: #00000026 0 8px 24px; }\n.autocomplete.open { display: block; }\n.autocomplete .ac-item { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 4px; cursor: pointer; }\n.autocomplete .ac-item:hover, .autocomplete .ac-item.active { background-color: #ffffff1f; }\n[data-theme=\"light\"] .autocomplete .ac-item:hover, [data-theme=\"light\"] .autocomplete .ac-item.active { background-color: #0000001a; }\n.autocomplete img { width: 28px; height: 28px; border-radius: 4px; object-fit: cover; flex: none; }\n.autocomplete .ac-text { min-width: 0; }\n.autocomplete .ac-title { font-size: 12px; font-weight: 600; color: var(--fg-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.autocomplete .ac-sub { font-size: 11px; color: var(--fg-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n\n.panel-overlay { position: fixed; inset: 0; z-index: 2000; background: #00000066; display: flex; align-items: center; justify-content: center; padding: 16px; }\n.panel-overlay[hidden] { display: none; }\n.panel { position: relative; width: min(560px, 100%); max-height: 80vh; overflow: auto; background-color: var(--bg-back); border: 1px solid var(--color-border); border-radius: 12px; padding: 24px; }\n.panel h2 { margin: 0 0 12px; font-size: 18px; font-weight: 700; color: var(--fg-primary); }\n.panel p { color: var(--fg-secondary); font-size: 14px; line-height: 1.65; margin: 0 0 10px; }\n.panel-close { position: absolute; top: 8px; right: 12px; background: none; border: none; color: var(--fg-secondary); font-size: 24px; line-height: 1; cursor: pointer; padding: 4px; }\n\n.status { color: var(--fg-secondary); font-size: 13px; padding: 8px 0; }\n.empty { color: var(--fg-secondary); padding: 30px; text-align: center; }\n\n.system-error {\n  display: flex;\n  align-items: flex-start;\n  gap: 10px;\n  margin: 12px 0;\n  padding: 10px 12px;\n  border: 1px solid rgba(250, 88, 88, 0.35);\n  border-left: 3px solid #fa5858;\n  border-radius: var(--radius);\n  background: rgba(250, 88, 88, 0.08);\n  color: var(--fg-primary);\n  font-size: 12px;\n}\n.system-error .sys-badge {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  flex: none;\n  color: #fa5858;\n  font-size: 10px;\n  font-weight: 700;\n  letter-spacing: 0.08em;\n  text-transform: uppercase;\n}\n.system-error .sys-badge svg { display: block; }\n.system-error .sys-msg { color: var(--fg-secondary); line-height: 1.45; word-break: break-word; }\n.source-group .system-error { grid-column: 1 / -1; margin: 16px 0 0; }\n\n.source-group .more {\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  height: 36px;\n  margin-top: 12px;\n  margin-bottom: 0;\n  font-weight: 500;\n}\n.source-group .more button {\n  display: flex;\n  align-items: center;\n  gap: 2px;\n  padding: 4px 8px;\n  border: none;\n  background: transparent;\n  color: var(--fg-secondary);\n  font: inherit;\n  cursor: pointer;\n}\n.source-group .more button:hover:not(:disabled),\n.source-group .more button:focus-visible {\n  color: var(--color-highlight);\n}\n.source-group .more button:disabled {\n  cursor: default;\n  opacity: 0.7;\n}\n.source-group .more button.loading svg {\n  animation: cov-spin 0.7s linear infinite;\n  transform-origin: center;\n}\n.source-group .more .icon {\n  width: 12px;\n  height: 12px;\n  fill: currentColor;\n}\n\n@keyframes fade { 0% { opacity: 0.3 } 100% { opacity: 1 } }\n@keyframes cov-spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }\n\n@media (prefers-reduced-motion: reduce) {\n  *, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; }\n}\n\n@media (max-width: 400px) { .source-group { font-size: 11px; } }\n\n@media (max-width: 840px) {\n  .search {\n    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);\n    grid-template-rows: auto auto auto;\n    grid-template-areas:\n      \"artist album\"\n      \"resolution country\"\n      \"submit submit\";\n    height: auto;\n    row-gap: 8px;\n  }\n}\n@media (max-width: 640px) {\n  .search {\n    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);\n    grid-template-rows: auto auto auto auto;\n    grid-template-areas:\n      \"artist artist\"\n      \"album album\"\n      \"resolution country\"\n      \"submit submit\";\n    height: auto;\n    row-gap: 8px;\n  }\n  .search label[for=\"artist\"] { grid-area: artist; }\n  .search label[for=\"album\"] { grid-area: album; }\n  .search label[for=\"resolution\"] { grid-area: resolution; }\n  .search label[for=\"country\"] { grid-area: country; }\n  .search button[type=\"submit\"] { grid-area: submit; }\n}\n@media (max-width: 600px) {\n  .topbar .toolbar-row { flex-direction: column; align-items: flex-start; gap: 2px; }\n}\n\n\n\n.page-close { position: fixed; top: 8px; right: 12px; z-index: 130; }\n.builtin-fabs {\n  position: fixed; right: 10px; bottom: 24px; z-index: 120;\n  display: flex; flex-direction: column; align-items: flex-end; gap: 12px;\n}\n.builtin-fabs[hidden] { display: none !important; }\n.builtin-fabs .fab {\n  display: flex; flex-direction: row-reverse; align-items: center;\n  box-sizing: border-box; height: 48px; min-width: 48px; padding: 0;\n  border: none; border-radius: 24px; color: #fff; cursor: pointer;\n  overflow: hidden; animation: fab-pop .25s ease-out;\n  transition: filter .15s ease, opacity .15s ease;\n  font: 600 13px system-ui, -apple-system, \"Segoe UI\", Roboto, Arial, sans-serif;\n}\n.builtin-fabs .fab:hover, .builtin-fabs .fab:focus-visible { filter: brightness(1.08); }\n.builtin-fabs .fab:disabled { opacity: .5; cursor: default; pointer-events: none; }\n.builtin-fabs .fab[hidden] { display: none !important; }\n.builtin-fabs .fab .icon {\n  display: flex; flex: 0 0 48px; align-items: center; justify-content: center;\n  width: 48px; height: 48px;\n}\n.builtin-fabs .fab .icon svg {\n  width: 22px; height: 22px; fill: none; stroke: #fff;\n  stroke-width: 2; stroke-linecap: round; stroke-linejoin: round;\n}\n.builtin-fabs .fab .label {\n  max-width: 0; opacity: 0; overflow: hidden; white-space: nowrap;\n  transition: max-width .2s ease, opacity .15s ease, padding .2s ease;\n}\n.builtin-fabs .fab:hover .label, .builtin-fabs .fab:focus-visible .label {\n  max-width: 150px; opacity: 1; padding-left: 18px;\n}\n.builtin-fabs .fab-skip {\n  background: linear-gradient(135deg, rgba(255,138,0,.96) 0%, rgba(230,81,0,.97) 100%);\n  box-shadow: inset 0 1px 0 rgba(255,255,255,.3);\n}\n.builtin-fabs .fab-file {\n  background: linear-gradient(135deg, rgba(59,130,246,.96) 0%, rgba(30,64,175,.97) 100%);\n  box-shadow: inset 0 1px 0 rgba(255,255,255,.3);\n}\n@keyframes fab-pop { from { transform: scale(.6); opacity: 0; } to { transform: scale(1); opacity: 1; } }\n@media (prefers-reduced-motion: reduce) { .builtin-fabs .fab { animation: none !important; } }\n\narticle.cover .art { background-color: var(--color-placeholder); }\narticle.cover .art img { animation: none; transition: opacity 0.2s ease-out; }\narticle.cover .art img.is-loading { opacity: 0; }\narticle.cover[hidden] { display: none !important; }\n\n</style>\n<script>\nwindow.__LS_SEARCH__ = \"__MH_LS_QUERY__\";\n(function () {\n  var PARENT_ORIGIN = 'https://www.last.fm';\n  var memory = {};\n  var store = {\n    getItem: function (k) { return Object.prototype.hasOwnProperty.call(memory, k) ? memory[k] : null; },\n    setItem: function (k, v) { memory[k] = String(v); },\n    removeItem: function (k) { delete memory[k]; },\n    clear: function () { memory = {}; },\n    key: function (i) { return Object.keys(memory)[i] || null; }\n  };\n  try { Object.defineProperty(window, 'localStorage', { value: store, configurable: true }); } catch (e) {}\n  try { Object.defineProperty(window, 'sessionStorage', { value: store, configurable: true }); } catch (e) {}\n\n  var pending = new Map();\n  var seq = 0;\n\n  function normalizeHeaders(h) {\n    var out = {};\n    if (!h) return out;\n    if (typeof Headers !== 'undefined' && h instanceof Headers) {\n      h.forEach(function (v, k) { out[k] = v; });\n      return out;\n    }\n    if (Array.isArray(h)) {\n      h.forEach(function (p) { out[p[0]] = p[1]; });\n      return out;\n    }\n    Object.keys(h).forEach(function (k) { out[k] = h[k]; });\n    return out;\n  }\n\n  function hasHeader(headers, name) {\n    return Object.keys(headers).some(function (k) { return k.toLowerCase() === name; });\n  }\n\n  function parseHeaders(raw) {\n    var list = [];\n    var cookies = [];\n    String(raw || '').split(/\\r?\\n/).forEach(function (line) {\n      var i = line.indexOf(':');\n      if (i <= 0) return;\n      var name = line.slice(0, i).trim();\n      var value = line.slice(i + 1).trim();\n      if (/^set-cookie2?$/i.test(name)) cookies.push(value);\n      else list.push([name, value]);\n    });\n    return { list: list, cookies: cookies };\n  }\n\n  function makeResponse(d) {\n    var parsed = parseHeaders(d.headers);\n    var headers = new Headers();\n    parsed.list.forEach(function (p) {\n      try { headers.append(p[0], p[1]); } catch (e) {}\n    });\n    var status = d.status;\n    var nullBody = status === 204 || status === 205 || status === 304;\n    var res = new Response(nullBody ? null : d.body, { status: status, statusText: d.statusText || '', headers: headers });\n    headers.getSetCookie = function () { return parsed.cookies.slice(); };\n    try { Object.defineProperty(res, 'headers', { value: headers, configurable: true }); } catch (e) {}\n    try { Object.defineProperty(res, 'url', { value: d.finalUrl || '', configurable: true }); } catch (e) {}\n    return res;\n  }\n\n  window.addEventListener('message', function (ev) {\n    if (ev.source !== window.parent) return;\n    var d = ev.data;\n    if (!d || d.type !== 'MH_LS_XHR_RESULT') return;\n    var p = pending.get(d.id);\n    if (!p) return;\n    pending.delete(d.id);\n    if (p.signal) p.signal.removeEventListener('abort', p.onAbort);\n    if (!d.ok) {\n      p.reject(new TypeError(d.error || 'Network request failed'));\n      return;\n    }\n    try {\n      p.resolve(makeResponse(d));\n    } catch (e) {\n      p.reject(e);\n    }\n  });\n\n  window.fetch = function (input, init) {\n    init = init || {};\n    var isReq = typeof Request !== 'undefined' && input instanceof Request;\n    var url;\n    try {\n      url = new URL(isReq ? input.url : String(input), 'https://builtinsearch.invalid/').href;\n    } catch (e) {\n      return Promise.reject(new TypeError('Invalid URL'));\n    }\n    var method = String(init.method || (isReq ? input.method : 'GET')).toUpperCase();\n    var headers = Object.assign({}, isReq ? normalizeHeaders(input.headers) : {}, normalizeHeaders(init.headers));\n    var signal = init.signal || (isReq ? input.signal : null);\n    var credentials = init.credentials || (isReq ? input.credentials : 'same-origin');\n    var body = init.body;\n    var bodyPromise = Promise.resolve(null);\n    if (method !== 'GET' && method !== 'HEAD') {\n      if (typeof body === 'string') {\n        bodyPromise = Promise.resolve(body);\n      } else if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) {\n        bodyPromise = Promise.resolve(body.toString());\n        if (!hasHeader(headers, 'content-type')) headers['content-type'] = 'application/x-www-form-urlencoded;charset=UTF-8';\n      } else if (body != null) {\n        bodyPromise = new Response(body).text();\n      } else if (isReq) {\n        bodyPromise = input.clone().text();\n      }\n    }\n    if (signal && signal.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));\n    return bodyPromise.then(function (data) {\n      return new Promise(function (resolve, reject) {\n        if (signal && signal.aborted) {\n          reject(new DOMException('Aborted', 'AbortError'));\n          return;\n        }\n        var id = ++seq;\n        var onAbort = function () {\n          pending.delete(id);\n          try { window.parent.postMessage({ type: 'MH_LS_XHR_ABORT', id: id }, PARENT_ORIGIN); } catch (e) {}\n          reject(new DOMException('Aborted', 'AbortError'));\n        };\n        if (signal) signal.addEventListener('abort', onAbort, { once: true });\n        pending.set(id, { resolve: resolve, reject: reject, signal: signal, onAbort: onAbort });\n        window.parent.postMessage({\n          type: 'MH_LS_XHR',\n          id: id,\n          url: url,\n          method: method,\n          headers: headers,\n          data: data,\n          anonymous: credentials !== 'include',\n          redirect: init.redirect || (isReq ? input.redirect : 'follow')\n        }, PARENT_ORIGIN);\n      });\n    });\n  };\n})();\n\n</script>\n</head>\n<body>\n<header class=\"topbar\" id=\"topbar\">\n  <div class=\"toolbar-row\">\n    <div class=\"toolbar toolbar-left\">\n      <a href=\"#\" id=\"help-link\">Help</a>\n      <span class=\"sep\">|</span>\n      <a href=\"#\" id=\"theme-link\">Theme</a>\n    </div>\n    <div class=\"toolbar toolbar-right\">\n      <a href=\"#\" id=\"privacy-link\">Privacy Policy</a>\n    </div>\n  </div>\n  <form id=\"search-form\" class=\"search\">\n    <label class=\"field\" for=\"artist\">\n      <svg class=\"f-icon\" viewBox=\"0 0 448 512\" width=\"14\" height=\"14\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M224 256c70.7 0 128-57.31 128-128s-57.3-128-128-128C153.3 0 96 57.31 96 128S153.3 256 224 256zM274.7 304H173.3C77.61 304 0 381.6 0 477.3c0 19.14 15.52 34.67 34.66 34.67h378.7C432.5 512 448 496.5 448 477.3C448 381.6 370.4 304 274.7 304z\"/></svg>\n      <input type=\"text\" id=\"artist\" name=\"artist\" placeholder=\"Artist...\" autocomplete=\"off\" maxlength=\"128\" />\n    </label>\n    <label class=\"field\" for=\"album\">\n      <svg class=\"f-icon\" viewBox=\"0 0 512 512\" width=\"14\" height=\"14\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M256 0C114.6 0 0 114.6 0 256s114.6 256 256 256s256-114.6 256-256S397.4 0 256 0zM80.72 256H79.63c-9.078 0 16.4-8.011-15.56-17.34C72.36 146 146.5 72.06 239.3 64.06C248.3 63.28 256 70.75 256 80.09c0 8.35-6.215 15.28-14.27 15.99C164.7 102.9 103.1 164.3 96.15 241.4C95.4 249.6 88.77 256 80.72 256zM256 351.1c-53.02 0-96-43-96-95.1s42.98-96 96-96s96 43 96 96S309 351.1 256 351.1zM256 224C238.3 224 224 238.2 224 256s14.3 32 32 32c17.7 0 32-14.25 32-32S273.7 224 256 224z\"/></svg>\n      <input type=\"text\" id=\"album\" name=\"album\" placeholder=\"Album...\" autocomplete=\"off\" maxlength=\"128\" />\n    </label>\n    <label class=\"field\" for=\"resolution\">\n      <svg class=\"f-icon\" viewBox=\"0 0 512 512\" width=\"14\" height=\"14\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M447.1 32h-384C28.64 32-.01 60.65-.01 96v320c0 35.35 28.65 64 63.1 64h384c35.35 0 64-28.65 64-64V96c.01-35.35-27.79-64-63.99-64zm-336 64c26.51 0 48 21.49 48 48s-20.6 48-48 48-48-21.49-48-48 22.38-48 48-48zm335 311.6c-2.8 5.2-8.2 8.4-14.1 8.4H82.01a15.993 15.993 0 0 1-14.26-8.75 16 16 0 0 1 1.334-16.68l70-96C142.1 290.4 146.9 288 152 288s9.916 2.441 12.93 6.574l32.46 44.51 93.3-139.1C293.7 194.7 298.7 192 304 192s10.35 2.672 13.31 7.125l128 192c3.29 4.875 3.59 11.175.79 16.475z\"/></svg>\n      <input type=\"number\" id=\"resolution\" name=\"resolution\" placeholder=\"Pixels...\" min=\"0\" max=\"10000\" inputmode=\"numeric\" />\n    </label>\n    <label class=\"field\" for=\"country\">\n      <svg class=\"f-icon\" viewBox=\"0 0 384 512\" width=\"14\" height=\"14\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M168.3 499.2C116.1 435 0 279.4 0 192C0 85.96 85.96 0 192 0C298 0 384 85.96 384 192C384 279.4 267 435 215.7 499.2C203.4 514.5 180.6 514.5 168.3 499.2H168.3zM192 256C227.3 256 256 227.3 256 192C256 156.7 227.3 128 192 128C156.7 128 128 156.7 128 192C128 227.3 156.7 256 192 256z\"/></svg>\n      <select id=\"country\" name=\"country\"></select>\n    </label>\n    <button type=\"submit\" id=\"search-submit\" class=\"submit\" title=\"Search\" aria-label=\"Search\">\n      <svg class=\"submit-icon\" viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"11\" cy=\"11\" r=\"7\" /><path d=\"M20 20l-4.5-4.5\" /></svg>\n    </button>\n  </form>\n  <ol id=\"sources\" class=\"sources\" aria-label=\"Sources\"></ol>\n</header>\n\n<button type=\"button\" id=\"builtin-close\" class=\"panel-close page-close\" aria-label=\"Close\" hidden>&times;</button>\n\n\n<main>\n  <div class=\"wrapper\">\n    <section id=\"results\" class=\"results\"></section>\n  </div>\n</main>\n\n<div id=\"builtin-controls\" class=\"builtin-fabs\" hidden>\n  <button type=\"button\" id=\"builtin-skip\" class=\"fab fab-skip\" title=\"No suitable artwork? Skip this album and continue with the next one\" hidden>\n    <span class=\"icon\"><svg viewBox=\"0 0 24 24\"><polygon points=\"5 4 15 12 5 20 5 4\"/><line x1=\"19\" y1=\"5\" x2=\"19\" y2=\"19\"/></svg></span>\n    <span class=\"label\">Skip</span>\n  </button>\n  <button type=\"button\" id=\"builtin-upload\" class=\"fab fab-file\" title=\"Use an image file from your computer\" hidden>\n    <span class=\"icon\"><svg viewBox=\"0 0 24 24\"><path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\"/><polyline points=\"17 8 12 3 7 8\"/><line x1=\"12\" y1=\"3\" x2=\"12\" y2=\"15\"/></svg></span>\n    <span class=\"label\">Upload</span>\n  </button>\n  <input type=\"file\" id=\"builtin-upload-input\" accept=\"image/*\" hidden />\n</div>\n\n<div class=\"panel-overlay\" id=\"panel-overlay\" hidden>\n  <div class=\"panel\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"panel-title\">\n    <button class=\"panel-close\" id=\"panel-close\" type=\"button\" aria-label=\"Close\">&times;</button>\n    <h2 id=\"panel-title\">Help</h2>\n    <div id=\"panel-body\"></div>\n  </div>\n</div>\n\n<script>\nvar BuiltinSearchEngineLoader = (() => {\n  var __defProp = Object.defineProperty;\n  var __getOwnPropNames = Object.getOwnPropertyNames;\n  var __esm = (fn, res, err) => function __init() {\n    if (err) throw err[0];\n    try {\n      return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;\n    } catch (e) {\n      throw err = [e], e;\n    }\n  };\n  var __commonJS = (cb, mod) => function __require() {\n    try {\n      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;\n    } catch (e) {\n      throw mod = 0, e;\n    }\n  };\n  var __export = (target, all) => {\n    for (var name in all)\n      __defProp(target, name, { get: all[name], enumerable: true });\n  };\n\n  var SOURCES, DEFAULT_SOURCES, SOURCE_MAP;\n  var init_sources = __esm({\n    \"src/builtinsearch/engine/sources.js\"() {\n      SOURCES = [\n        { id: \"itunes\", label: \"iTunes\", type: \"store\", countries: [\"au\", \"br\", \"ca\", \"cn\", \"fr\", \"de\", \"in\", \"it\", \"jp\", \"kr\", \"es\", \"tw\", \"gb\", \"us\"], pagination: true, pageLimit: 15, queries: [\"search\"] },\n        { id: \"deezer\", label: \"Deezer\", type: \"streaming\", countries: [\"xw\"], pagination: true, pageLimit: 15, queries: [\"search\", \"barcode\"] },\n        { id: \"spotify\", label: \"Spotify\", type: \"streaming\", countries: [\"au\", \"br\", \"ca\", \"fr\", \"de\", \"in\", \"it\", \"jp\", \"kr\", \"es\", \"tw\", \"gb\", \"us\"], pagination: true, pageLimit: 15, queries: [\"search\", \"barcode\"] },\n        { id: \"soundcloud\", label: \"SoundCloud\", type: \"streaming\", countries: [\"xw\"], pagination: true, pageLimit: 15, queries: [\"search\"] },\n        { id: \"musicbrainz\", label: \"MusicBrainz\", type: \"database\", countries: [\"xw\"], pagination: true, pageLimit: 15, queries: [\"search\", \"barcode\", \"catalog\", \"toc\"] },\n        { id: \"bandcamp\", label: \"Bandcamp\", type: \"store\", countries: [\"xw\"], pagination: true, pageLimit: 15, queries: [\"search\"] },\n        { id: \"discogs\", label: \"Discogs\", type: \"database\", countries: [\"xw\"], pagination: true, pageLimit: 15, queries: [\"search\", \"barcode\", \"catalog\", \"toc\"] },\n        { id: \"lastfm\", label: \"Last.fm\", type: \"database\", countries: [\"xw\"], pagination: true, pageLimit: 15, queries: [\"search\"] },\n        { id: \"qobuz\", label: \"Qobuz\", type: \"store\", countries: [\"au\", \"br\", \"ca\", \"fr\", \"de\", \"it\", \"jp\", \"es\", \"gb\", \"us\"], pagination: true, pageLimit: 15, queries: [\"search\", \"barcode\"] },\n        { id: \"tidal\", label: \"TIDAL\", type: \"store\", countries: [\"au\", \"br\", \"ca\", \"fr\", \"de\", \"in\", \"jp\", \"it\", \"kr\", \"es\", \"gb\", \"us\"], pagination: true, pageLimit: 15, queries: [\"search\"] },\n        { id: \"beatport\", label: \"Beatport\", type: \"store\", countries: [\"xw\"], pagination: true, pageLimit: 15, queries: [\"search\"] },\n        { id: \"booth\", label: \"BOOTH\", type: \"store\", countries: [\"xw\"], pagination: true, pageLimit: 15, queries: [\"search\"] },\n        { id: \"bugs\", label: \"Bugs\", type: \"streaming\", countries: [\"kr\"], pagination: true, pageLimit: 15, queries: [\"search\"] },\n        { id: \"flo\", label: \"FLO\", type: \"streaming\", countries: [\"kr\"], pagination: true, pageLimit: 15, queries: [\"search\"] },\n        { id: \"gaana\", label: \"Gaana\", type: \"streaming\", countries: [\"in\"], pagination: false, pageLimit: 15, queries: [\"search\"] },\n        { id: \"kugou\", label: \"KuGou\", type: \"streaming\", countries: [\"cn\"], pagination: true, pageLimit: 15, queries: [\"search\"] },\n        { id: \"linemusic\", label: \"LINE MUSIC\", type: \"streaming\", countries: [\"jp\"], pagination: true, pageLimit: 15, queries: [\"search\"] },\n        { id: \"melon\", label: \"Melon\", type: \"store\", countries: [\"kr\"], pagination: false, pageLimit: 15, queries: [\"search\"] },\n        { id: \"netease\", label: \"NetEase\", type: \"streaming\", countries: [\"cn\"], pagination: true, pageLimit: 15, queries: [\"search\"] },\n        { id: \"ototoy\", label: \"OTOTOY\", type: \"store\", countries: [\"jp\"], pagination: true, pageLimit: 15, queries: [\"search\"] },\n        { id: \"thwiki\", label: \"THWiki\", type: \"database\", countries: [\"jp\"], pagination: true, pageLimit: 15, queries: [\"search\"] },\n        { id: \"amazon\", label: \"Amazon Music\", type: \"store\", countries: [\"au\", \"br\", \"ca\", \"fr\", \"de\", \"in\", \"it\", \"jp\", \"es\", \"gb\", \"us\"], pagination: false, pageLimit: 15, queries: [\"search\"] }\n      ];\n      DEFAULT_SOURCES = [\n        \"itunes\",\n        \"deezer\",\n        \"musicbrainz\"\n      ];\n      SOURCE_MAP = Object.fromEntries(SOURCES.map((s) => [s.id, s]));\n    }\n  });\n\n  function consumer(env) {\n    return {\n      key: env && env.DISCOGS_CONSUMER_KEY || DEFAULT_CONSUMER_KEY,\n      secret: env && env.DISCOGS_CONSUMER_SECRET || DEFAULT_CONSUMER_SECRET\n    };\n  }\n  function enc(s) {\n    return encodeURIComponent(s).replace(/[!*'()]/g, (c) => \"%\" + c.charCodeAt(0).toString(16).toUpperCase());\n  }\n  function randomNonce() {\n    const b = new Uint8Array(16);\n    crypto.getRandomValues(b);\n    return Array.from(b, (x) => x.toString(16).padStart(2, \"0\")).join(\"\");\n  }\n  async function hmacSha1Base64(keyStr, dataStr) {\n    const te = new TextEncoder();\n    const key = await crypto.subtle.importKey(\n      \"raw\",\n      te.encode(keyStr),\n      { name: \"HMAC\", hash: \"SHA-1\" },\n      false,\n      [\"sign\"]\n    );\n    const sig = await crypto.subtle.sign(\"HMAC\", key, te.encode(dataStr));\n    let bin = \"\";\n    for (const b of new Uint8Array(sig)) bin += String.fromCharCode(b);\n    return btoa(bin);\n  }\n  async function signHeader({ method, url, consumerKey, consumerSecret, token, tokenSecret }) {\n    const u = new URL(url);\n    const oauth = {\n      oauth_consumer_key: consumerKey,\n      oauth_nonce: randomNonce(),\n      oauth_signature_method: \"HMAC-SHA1\",\n      oauth_timestamp: String(Math.floor(Date.now() / 1e3)),\n      oauth_version: \"1.0\"\n    };\n    if (token) oauth.oauth_token = token;\n    const all = {};\n    for (const [k, v] of u.searchParams.entries()) all[k] = v;\n    Object.assign(all, oauth);\n    const norm = Object.keys(all).sort().map((k) => `${enc(k)}=${enc(all[k])}`).join(\"&\");\n    const base = [method.toUpperCase(), enc(u.origin + u.pathname), enc(norm)].join(\"&\");\n    oauth.oauth_signature = await hmacSha1Base64(\n      `${enc(consumerSecret)}&${enc(tokenSecret || \"\")}`,\n      base\n    );\n    return \"OAuth \" + Object.keys(oauth).sort().map((k) => `${enc(k)}=\"${enc(oauth[k])}\"`).join(\", \");\n  }\n  async function storedToken(env) {\n    if (!env || !env.BUILTIN_KV) return null;\n    try {\n      const raw = await env.BUILTIN_KV.get(TOKEN_KEY, \"json\");\n      if (raw && raw.token && raw.secret) return raw;\n    } catch {\n    }\n    return null;\n  }\n  async function connected(env) {\n    if (env && env.DISCOGS_TOKEN) return true;\n    return !!await storedToken(env);\n  }\n  async function apiGet(env, url, attempt = 0) {\n    const { key, secret } = consumer(env);\n    let requestUrl = url;\n    const headers = { \"user-agent\": UA, accept: \"application/json\" };\n    const stored = await storedToken(env);\n    if (stored) {\n      headers.authorization = await signHeader({\n        method: \"GET\",\n        url,\n        consumerKey: key,\n        consumerSecret: secret,\n        token: stored.token,\n        tokenSecret: stored.secret\n      });\n    } else if (env && env.DISCOGS_TOKEN) {\n      const u = new URL(url);\n      u.searchParams.set(\"token\", env.DISCOGS_TOKEN);\n      requestUrl = u.toString();\n    } else {\n      headers.authorization = await signHeader({\n        method: \"GET\",\n        url,\n        consumerKey: key,\n        consumerSecret: secret,\n        token: \"\",\n        tokenSecret: \"\"\n      });\n    }\n    let res;\n    if (env && env.DISCOGS_PROXY_URL) {\n      const sep = env.DISCOGS_PROXY_URL.includes(\"?\") ? \"&\" : \"?\";\n      const relayUrl = `${env.DISCOGS_PROXY_URL}${sep}url=${encodeURIComponent(requestUrl)}`;\n      const relayHeaders = { ...headers };\n      if (env.DISCOGS_PROXY_SECRET) relayHeaders[\"x-cov-proxy-secret\"] = env.DISCOGS_PROXY_SECRET;\n      res = await fetch(relayUrl, { headers: relayHeaders });\n    } else {\n      res = await fetch(requestUrl, { headers });\n    }\n    if (res.status === 429) {\n      if (attempt < 1) {\n        const ra = Number(res.headers.get(\"retry-after\"));\n        const wait = ra ? ra * 1e3 : 800;\n        await new Promise((r) => setTimeout(r, Math.min(wait, 1500)));\n        return apiGet(env, url, attempt + 1);\n      }\n      const limit = res.headers.get(\"x-discogs-ratelimit\") || \"?\";\n      const used = res.headers.get(\"x-discogs-ratelimit-used\") || \"?\";\n      const rem = res.headers.get(\"x-discogs-ratelimit-remaining\") || \"?\";\n      throw new Error(`Discogs HTTP 429 (limit=${limit} used=${used} remaining=${rem})`);\n    }\n    if (res.status >= 500 && attempt < 2) {\n      const ra = Number(res.headers.get(\"retry-after\"));\n      const wait = ra ? ra * 1e3 : 500 * Math.pow(2, attempt);\n      await new Promise((r) => setTimeout(r, Math.min(wait, 2e3)));\n      return apiGet(env, url, attempt + 1);\n    }\n    if (!res.ok) throw new Error(`Discogs HTTP ${res.status}`);\n    return res.json();\n  }\n  var DEFAULT_CONSUMER_KEY, DEFAULT_CONSUMER_SECRET, UA, TOKEN_KEY;\n  var init_discogs = __esm({\n    \"src/builtinsearch/engine/discogs.js\"() {\n      DEFAULT_CONSUMER_KEY = \"TnbcTfVQzBgXWGeAPZYX\";\n      DEFAULT_CONSUMER_SECRET = \"xZFgVbwFphynYRTxsFhxhHnbMeWVrylX\";\n      UA = \"BuiltinSearch/1.0 +https://builtin-search\";\n      TOKEN_KEY = \"builtinsearch:discogs:token\";\n    }\n  });\n\n  var fetchers_exports = {};\n  __export(fetchers_exports, {\n    amazon: () => amazon,\n    bandcamp: () => bandcamp,\n    beatport: () => beatport,\n    booth: () => booth,\n    bugs: () => bugs,\n    deezer: () => deezer,\n    discogs: () => discogs,\n    flo: () => flo,\n    gaana: () => gaana,\n    itunes: () => itunes,\n    kugou: () => kugou,\n    lastfm: () => lastfm,\n    linemusic: () => linemusic,\n    melon: () => melon,\n    musicbrainz: () => musicbrainz,\n    netease: () => netease,\n    ototoy: () => ototoy,\n    qobuz: () => qobuz,\n    soundcloud: () => soundcloud,\n    spotify: () => spotify,\n    thwiki: () => thwiki,\n    tidal: () => tidal\n  });\n  function normCountry(c) {\n    const map = {\n      us: \"us\",\n      gb: \"uk\",\n      uk: \"uk\",\n      de: \"de\",\n      fr: \"fr\",\n      jp: \"jp\",\n      cn: \"cn\",\n      kr: \"kr\",\n      tw: \"tw\",\n      it: \"it\",\n      es: \"es\",\n      br: \"br\",\n      ca: \"ca\",\n      au: \"au\",\n      in: \"in\"\n    };\n    return map[(c || \"us\").toLowerCase()] || \"us\";\n  }\n  async function fetchJson(url, headers = {}, attempt = 0, init) {\n    const res = await fetch(url, { ...init || {}, headers: { \"user-agent\": UA2, accept: \"application/json\", ...headers } });\n    if (res.status === 429 || res.status === 403 || res.status >= 500) {\n      if (attempt < 2) {\n        const ra = Number(res.headers.get(\"retry-after\"));\n        const wait = (ra ? ra * 1e3 : 400 * Math.pow(2, attempt)) + Math.random() * 250;\n        await new Promise((r) => setTimeout(r, Math.min(wait, 1500)));\n        return fetchJson(url, headers, attempt + 1, init);\n      }\n      throw new Error(`HTTP ${res.status}`);\n    }\n    if (!res.ok) throw new Error(`HTTP ${res.status}`);\n    return res.json();\n  }\n  async function fetchText(url, headers = {}, attempt = 0) {\n    const res = await fetch(url, {\n      headers: { \"user-agent\": UA2, accept: \"text/html,application/xhtml+xml\", ...headers }\n    });\n    if (res.status === 429 || res.status === 403 || res.status >= 500) {\n      if (attempt < 2) {\n        const ra = Number(res.headers.get(\"retry-after\"));\n        const wait = (ra ? ra * 1e3 : 400 * Math.pow(2, attempt)) + Math.random() * 250;\n        await new Promise((r) => setTimeout(r, Math.min(wait, 1500)));\n        return fetchText(url, headers, attempt + 1);\n      }\n      throw new Error(`HTTP ${res.status}`);\n    }\n    if (!res.ok) throw new Error(`HTTP ${res.status}`);\n    return res.text();\n  }\n  async function mapLimit(items, limit, fn) {\n    const out = new Array(items.length);\n    let next = 0;\n    const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {\n      while (true) {\n        const idx = next++;\n        if (idx >= items.length) return;\n        out[idx] = await fn(items[idx], idx);\n      }\n    });\n    await Promise.all(workers);\n    return out;\n  }\n  function lsFold(str) {\n    return String(str == null ? \"\" : str).normalize(\"NFKD\").replace(/[\\u0300-\\u036f]/g, \"\").toLowerCase();\n  }\n  function lsNorm(str) {\n    const w = lsFold(str).replace(/&/g, \" and \").split(/[^\\p{L}\\p{N}]+/u).filter(Boolean);\n    if (w.length > 1 && w[0] === \"the\") w.shift();\n    return w.join(\" \");\n  }\n  const LS_EDITION = [\"edition\", \"remaster\", \"deluxe\", \"anniversary\", \"expanded\", \"bonus\", \"reissue\", \"version\", \"special\", \"collector\", \"explicit\", \"clean\", \"mono\", \"stereo\", \"hi-res\", \"24-bit\", \"24bit\", \"flac\", \"vinyl\", \"cd\", \"lp\", \"ep\", \"single\", \"digital\"];\n  function lsBase(title) {\n    let out = String(title == null ? \"\" : title).trim();\n    for (;;) {\n      const m = out.match(/^(.*\\S)\\s*[\\(\\[]([^()\\[\\]]*)[\\)\\]]$/);\n      if (!m) break;\n      const inner = m[2].toLowerCase();\n      const words = inner.split(/[^a-z0-9-]+/).filter(Boolean);\n      const isEdition = /^\\d+$/.test(inner.trim()) || words.some((w) => LS_EDITION.some((k) => k.length <= 3 ? w === k : w === k || w.startsWith(k)));\n      if (!isEdition) break;\n      out = m[1].replace(/[\\s\\-:\\u2013\\u2014]+$/, \"\");\n    }\n    return out.replace(/\\s[-\\u2013\\u2014]\\s*(?:single|ep|(?:\\d{4}\\s+)?remaster(?:ed)?\\b.*|[^-\\u2013\\u2014]*\\b(?:edition|version|deluxe)\\b.*)$/i, \"\");\n  }\n  function lsTitleKey(title) {\n    const w = lsNorm(lsBase(title)).split(\" \").filter(Boolean);\n    while (w.length > 1 && (w[w.length - 1] === \"ep\" || w[w.length - 1] === \"single\")) w.pop();\n    return w.join(\" \");\n  }\n  function lsLev(a, b) {\n    if (a === b) return 0;\n    const x = Array.from(a), y = Array.from(b);\n    if (!x.length) return y.length;\n    if (!y.length) return x.length;\n    let prev = Array.from({ length: y.length + 1 }, (_, i) => i);\n    for (let i = 1; i <= x.length; i++) {\n      const cur = [i];\n      for (let j = 1; j <= y.length; j++) {\n        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));\n      }\n      prev = cur;\n    }\n    return prev[y.length];\n  }\n  function lsDistKeys(a, b) {\n    if (!a && !b) return 0;\n    if (!a || !b) return 1;\n    if (a === b) return 0;\n    const ca = a.replace(/ /g, \"\"), cb = b.replace(/ /g, \"\");\n    const d = lsLev(ca, cb) / Math.max(Array.from(ca).length, Array.from(cb).length);\n    const ta = a.split(\" \"), tb = b.split(\" \");\n    const [sh, lg] = ta.length <= tb.length ? [ta, tb] : [tb, ta];\n    const sj = sh.join(\" \"), lj = lg.join(\" \");\n    if (sh.length < lg.length && sj.length >= 6 && (lj.startsWith(sj + \" \") || lj.endsWith(\" \" + sj))) return Math.min(d, 0.2);\n    return d;\n  }\n  const LS_SPLIT = /\\s*(?:&|,|;|\\+|\\/|\\band\\b|\\bfeat\\.?|\\bfeaturing\\b|\\bft\\.?|\\bx\\b|\\bvs\\.?|\\bwith\\b|\\bet\\b|\\bund\\b)\\s*/i;\n  const LS_VA =  new Set([\"various artists\", \"various\", \"va\", \"verschiedene interpreten\"]);\n  function lsArtistKeys(list) {\n    const keys =  new Set();\n    for (const raw of [].concat(list || [])) {\n      const s = String(raw == null ? \"\" : raw).replace(/\\s*\\(\\d+\\)\\s*$/, \"\");\n      const whole = lsNorm(s);\n      if (whole) keys.add(whole);\n      const noGuest = s.replace(/\\s+[(\\[]?(?:feat|ft|featuring)\\.?\\s+\\S.*$/i, \"\");\n      const wholeNoGuest = lsNorm(noGuest);\n      if (wholeNoGuest) keys.add(wholeNoGuest);\n      for (const part of noGuest.split(LS_SPLIT)) {\n        const k = lsNorm(part);\n        if (k.length >= 3) keys.add(k);\n      }\n    }\n    return [...keys];\n  }\n  const lsLatin = (k) => /[a-z]/.test(k);\n  function lsRate(query, info) {\n    const qAlbum = lsTitleKey(query && query.album);\n    const qArtist = String(query && query.artist || \"\").trim();\n    let album = null, artist = null;\n    if (qAlbum) {\n      const rKey = lsTitleKey(info.title);\n      if (!(lsLatin(qAlbum) !== lsLatin(rKey))) {\n        album = Math.min(lsDistKeys(qAlbum, rKey), lsDistKeys(lsNorm(query.album), lsNorm(info.title)));\n      }\n    }\n    if (qArtist) {\n      const qKeys = lsArtistKeys([qArtist]);\n      if (qKeys.some((k) => LS_VA.has(k))) {\n        artist = 0;\n      } else {\n        const rKeys = lsArtistKeys(info.artists);\n        if (rKeys.length) {\n          if (qKeys.some(lsLatin) === rKeys.some(lsLatin)) {\n            let best = 1;\n            for (const q of qKeys) for (const r of rKeys) best = Math.min(best, lsDistKeys(q, r));\n            artist = best;\n          }\n        } else if (info.slug) {\n          const words = new Set(lsNorm(info.slug).split(\" \"));\n          artist = qKeys.some((k) => k.split(\" \").every((w) => words.has(w))) ? 0.1 : 1;\n        }\n      }\n    }\n    const parts = [[album, 3], [artist, 3]].filter(([d]) => d != null);\n    const total = parts.length ? parts.reduce((s, [d, w]) => s + d * w, 0) / parts.reduce((s, [, w]) => s + w, 0) : 0;\n    const ok = total <= 0.2 && (album == null || album <= 0.3) && (artist == null || artist <= 0.3);\n    const near = total <= 0.35 && (album == null || album <= 0.5) && (artist == null || artist <= 0.5);\n    return { ok, near, total, album, artist };\n  }\n  function lsApply(list, label) {\n    const byScore = (x, y) => x._d - y._d;\n    const ok = list.filter((x) => x._ok).sort(byScore);\n    const out = ok.length ? ok : list.filter((x) => x._n).sort(byScore).slice(0, 3);\n    try {\n      const dropped = list.filter((x) => !out.includes(x));\n      if (dropped.length) {\n        console.debug(`[builtinsearch] ${label}: hid ${dropped.length} of ${list.length}`, dropped.map((x) => `${x.releaseInfo && x.releaseInfo.artist} - ${x.releaseInfo && x.releaseInfo.title} (${x._d.toFixed(2)})`));\n      }\n    } catch {\n    }\n    const skipped = out.length < list.length;\n    out.forEach((x) => { delete x._ok; delete x._n; delete x._d; });\n    return { list: out, skipped };\n  }\n  function lsTerms(query) {\n    const out = [];\n    const add = (str) => {\n      const t = String(str || \"\").replace(/\\s+/g, \" \").trim();\n      if (t && !out.some((o) => o.toLowerCase() === t.toLowerCase())) out.push(t);\n    };\n    const full = [query && query.artist, query && query.album].filter(Boolean).join(\" \");\n    add(full);\n    add(full.replace(/[&+\\/]/g, \" \").replace(/\\b(?:feat|ft|featuring)\\b\\.?/gi, \" \"));\n    const first = String(query && query.artist || \"\").replace(/\\s+[(\\[]?(?:feat|ft|featuring)\\.?\\s+\\S.*$/i, \"\").split(LS_SPLIT).map((x) => x.trim()).find(Boolean) || \"\";\n    add([first, lsBase(query && query.album) || (query && query.album)].filter(Boolean).join(\" \"));\n    return out;\n  }\n  async function itunes(query, env) {\n    const term = [query.artist, query.album].filter(Boolean).join(\" \");\n    if (!term) return { releases: [], total: 0, accuracy: \"exact\", absolute: false, next: false };\n    const country = normCountry(query.country);\n    const page = Math.max(1, parseInt(query.page, 10) || 1);\n    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(\n      term\n    )}&media=music&entity=album&limit=200&offset=0&country=${country}`;\n    const qKey = `itunes:${[query.artist, query.album, query.country].filter(Boolean).join(\"|\").toLowerCase()}:p${page}`;\n    const cacheKey2 = `builtinsearch:s:itunes:${qKey}`;\n    const staleKey = `${cacheKey2}:stale`;\n    const cbKey = `builtinsearch:cb:itunes:${qKey}`;\n    const kv = env && env.BUILTIN_KV ? env.BUILTIN_KV : null;\n    const cb = (kv ? await kv.get(cbKey, \"json\") : null) || { failures: 0, until: 0 };\n    if (cb.until > Date.now()) {\n      const stale = kv ? await kv.get(staleKey, \"json\") : null;\n      if (stale) return stale;\n      return { releases: [], total: 0, accuracy: \"exact\", absolute: false, next: false };\n    }\n    try {\n      const data = await fetchJson(url);\n      const all = Array.isArray(data.results) ? data.results : [];\n      const start = (page - 1) * PAGE_SIZE;\n      const results = all.slice(start, start + PAGE_SIZE).map((r) => {\n        const art = r.artworkUrl600 || r.artworkUrl100 || r.artworkUrl60 || r.artworkUrl || null;\n        const toTransform = (u, t) => u ? u.replace(/\\/\\d+x\\d+bb\\.(?:jpg|png)$/, \"/\" + t) : null;\n        const smallUrl = toTransform(art, \"600x600bb.jpg\");\n        const big = toTransform(art, \"10000x0w-999.png\");\n        return {\n          smallCoverUrl: smallUrl || art,\n          bigCoverUrl: big || art,\n          releaseInfo: {\n            title: r.collectionName || r.trackName || \"\",\n            artist: r.artistName || \"\",\n            date: (r.releaseDate || \"\").slice(0, 10),\n            tracks: r.trackCount,\n            url: r.collectionViewUrl\n          }\n        };\n      });\n      const out = {\n        releases: results,\n        total: all.length,\n        accuracy: \"exact\",\n        absolute: true,\n        next: start + results.length < all.length\n      };\n      if (kv) {\n        await kv.put(cacheKey2, JSON.stringify(out), { expirationTtl: 86400 });\n        await kv.put(staleKey, JSON.stringify(out), { expirationTtl: 30 * 24 * 3600 });\n        await kv.delete(cbKey);\n      }\n      return out;\n    } catch (e) {\n      if (kv) {\n        const stale = await kv.get(staleKey, \"json\");\n        if (stale) {\n          const failures2 = (cb.failures || 0) + 1;\n          const until2 = failures2 >= 2 ? Date.now() + 60 * 1e3 : cb.until;\n          await kv.put(cbKey, JSON.stringify({ failures: failures2, until: until2 }), { expirationTtl: 90 });\n          return stale;\n        }\n        const failures = (cb.failures || 0) + 1;\n        const until = failures >= 2 ? Date.now() + 60 * 1e3 : cb.until;\n        await kv.put(cbKey, JSON.stringify({ failures, until }), { expirationTtl: 90 });\n      }\n      throw e;\n    }\n  }\n  async function deezer(query, env) {\n    const term = [query.artist, query.album].filter(Boolean).join(\" \");\n    if (!term) return { releases: [], total: 0, accuracy: \"exact\", absolute: false, next: false };\n    const url = `https://api.deezer.com/search/album?q=${encodeURIComponent(term)}&limit=15&index=${(Math.max(1, parseInt(query.page, 10) || 1) - 1) * 15}`;\n    const data = await fetchJson(url);\n    const items = data.data || [];\n    const releases = items.map((r) => {\n      const big = r.cover_xl ? r.cover_xl.replace(/\\/\\d+x\\d+-[^/]+$/, \"/1400x0-000000-100-0-0.jpg\") : r.cover_big || r.cover;\n      return {\n        smallCoverUrl: r.cover_medium || r.cover,\n        bigCoverUrl: big,\n        releaseInfo: {\n          title: r.title || \"\",\n          artist: r.artist && r.artist.name || \"\",\n          tracks: r.nb_tracks,\n          url: r.link\n        }\n      };\n    });\n    return {\n      releases,\n      total: data.total != null ? data.total : releases.length,\n      accuracy: \"exact\",\n      absolute: true,\n      next: !!data.next\n    };\n  }\n  async function spotifyToken(env) {\n    const kv = env && env.BUILTIN_KV;\n    if (kv) {\n      const cached = await kv.get(\"builtinsearch:spotify:token\");\n      if (cached) return cached;\n    }\n    const id = env && env.SPOTIFY_CLIENT_ID;\n    const secret = env && env.SPOTIFY_CLIENT_SECRET;\n    if (!id || !secret) return null;\n    const res = await fetch(\"https://accounts.spotify.com/api/token\", {\n      method: \"POST\",\n      headers: {\n        authorization: `Basic ${btoa(`${id}:${secret}`)}`,\n        \"content-type\": \"application/x-www-form-urlencoded\"\n      },\n      body: \"grant_type=client_credentials\"\n    });\n    if (!res.ok) return null;\n    const data = await res.json();\n    if (kv && data.access_token) {\n      await kv.put(\"builtinsearch:spotify:token\", data.access_token, {\n        expirationTtl: Math.max(60, (data.expires_in || 3600) - 60)\n      });\n    }\n    return data.access_token || null;\n  }\n  async function spotify(query, env) {\n    const term = [query.artist, query.album].filter(Boolean).join(\" \");\n    if (!term) return { releases: [], total: 0, accuracy: \"exact\", absolute: false, next: false };\n    const token = await spotifyToken(env);\n    if (!token) return { releases: [], total: 0, accuracy: \"exact\", absolute: false, next: false };\n    const url = `https://api.spotify.com/v1/search?q=${encodeURIComponent(term)}&type=album&limit=15&offset=${(Math.max(1, parseInt(query.page, 10) || 1) - 1) * 15}`;\n    const data = await fetchJson(url, { authorization: `Bearer ${token}` });\n    const items = data.albums && data.albums.items || [];\n    const results = items.map((a) => {\n      const imgs = a.images || [];\n      const big = imgs[0] ? imgs[0].url : null;\n      const small = imgs[1] ? imgs[1].url : imgs[0] ? imgs[0].url : null;\n      return {\n        smallCoverUrl: small,\n        bigCoverUrl: big,\n        releaseInfo: {\n          title: a.name || \"\",\n          artist: (a.artists || []).map((x) => x.name).join(\", \"),\n          date: a.release_date || \"\",\n          tracks: a.total_tracks,\n          url: a.external_urls && a.external_urls.spotify || \"\"\n        }\n      };\n    }).filter((x) => x.bigCoverUrl);\n    return {\n      releases: results,\n      total: data.albums && data.albums.total || results.length,\n      accuracy: \"exact\",\n      absolute: true,\n      next: !!(data.albums && data.albums.next)\n    };\n  }\n  async function soundcloudClientId(env) {\n    const kv = env && env.BUILTIN_KV;\n    if (kv) {\n      const cached = await kv.get(\"builtinsearch:soundcloud:client_id\");\n      if (cached) return cached;\n    }\n    try {\n      const home = await fetch(\"https://soundcloud.com/\", {\n        headers: { \"user-agent\": UA2, accept: \"text/html,application/xhtml+xml\" }\n      });\n      if (!home.ok) return null;\n      const html = await home.text();\n      const scripts = [...html.matchAll(/<script[^>]+src=\"([^\"]+)\"/g)].map((m) => m[1]).filter((s) => s.includes(\"sndcdn.com/assets\")).reverse();\n      for (const s of scripts) {\n        const url = s.startsWith(\"http\") ? s : `https://soundcloud.com${s}`;\n        let js;\n        try {\n          const res = await fetch(url, { headers: { \"user-agent\": UA2 } });\n          if (!res.ok) continue;\n          js = await res.text();\n        } catch {\n          continue;\n        }\n        const m = js.match(/client_id[\"']?\\s*[:=]\\s*[\"']([A-Za-z0-9]{20,})[\"']/);\n        if (m) {\n          if (kv) await kv.put(\"builtinsearch:soundcloud:client_id\", m[1], { expirationTtl: 60 * 60 * 24 * 7 });\n          return m[1];\n        }\n      }\n    } catch {\n    }\n    return null;\n  }\n  function soundcloudArt(url) {\n    if (!url) return { big: null, small: null };\n    const base = String(url).replace(/-(large|t\\d+x\\d+|original|mini|tiny|badge)\\.(jpg|png|webp)$/i, \"\");\n    return {\n      big: `${base}-original.jpg`,\n      small: `${base}-t500x500.jpg`\n    };\n  }\n  async function soundcloud(query, env) {\n    const term = [query.artist, query.album].filter(Boolean).join(\" \");\n    if (!term) return { releases: [], total: 0, accuracy: \"exact\", absolute: false, next: false };\n    const SC_PAGE = 15;\n    const SC_WINDOW = 200;\n    const page = Math.max(1, parseInt(query.page, 10) || 1);\n    const start = (page - 1) * SC_PAGE;\n    const search2 = (cid2) => fetch(\n      `https://api-v2.soundcloud.com/search?q=${encodeURIComponent(term)}&client_id=${encodeURIComponent(cid2)}&limit=${SC_WINDOW}&offset=0`,\n      { headers: { \"user-agent\": UA2, accept: \"application/json\" } }\n    );\n    let cid = await soundcloudClientId(env);\n    if (!cid) return { releases: [], total: 0, accuracy: \"exact\", absolute: false, next: false };\n    let res = await search2(cid);\n    if (res.status === 401 || res.status === 403) {\n      if (env && env.BUILTIN_KV) await env.BUILTIN_KV.delete(\"builtinsearch:soundcloud:client_id\");\n      cid = await soundcloudClientId(env);\n      if (!cid) return { releases: [], total: 0, accuracy: \"exact\", absolute: false, next: false };\n      res = await search2(cid);\n    }\n    if (!res.ok) throw new Error(`HTTP ${res.status}`);\n    const data = await res.json();\n    const items = data.collection || [];\n    const results = items.filter((it) => (it.kind === \"playlist\" || it.kind === \"track\") && it.artwork_url).map((it) => {\n      const { big, small } = soundcloudArt(it.artwork_url);\n      const date = it.release_date || it.display_date || it.created_at || \"\";\n      return {\n        smallCoverUrl: small || big,\n        bigCoverUrl: big,\n        releaseInfo: {\n          title: it.title || \"\",\n          artist: it.user && it.user.username || \"\",\n          date: date ? String(date).slice(0, 10) : \"\",\n          tracks: it.track_count,\n          url: it.permalink_url || \"\"\n        }\n      };\n    }).filter((x) => x.bigCoverUrl);\n    const totalResults = data.total_results != null ? data.total_results : results.length;\n    const seen =  new Set();\n    const uniq = results.filter((x) => {\n      const key = x.bigCoverUrl || x.smallCoverUrl;\n      if (seen.has(key)) return false;\n      seen.add(key);\n      return true;\n    });\n    const pageItems = uniq.slice(start, start + SC_PAGE);\n    return {\n      releases: pageItems,\n      total: totalResults,\n      accuracy: \"exact\",\n      absolute: false,\n      next: start + pageItems.length < uniq.length\n    };\n  }\n  async function amazonSession() {\n    const jar =  new Map();\n    const eat = (res) => {\n      const list = res.headers.getSetCookie ? res.headers.getSetCookie() : [];\n      for (const c of list) {\n        const pair = c.split(\";\")[0];\n        const eq = pair.indexOf(\"=\");\n        if (eq > 0) jar.set(pair.slice(0, eq), pair.slice(eq + 1));\n      }\n    };\n    const boot = await fetch(\"https://music.amazon.com/\", {\n      headers: { \"user-agent\": UA2, accept: \"text/html,application/xhtml+xml\" }\n    });\n    eat(boot);\n    const cfgRes = await fetch(\"https://music.amazon.com/config.json\", {\n      method: \"POST\",\n      headers: {\n        \"user-agent\": UA2,\n        accept: \"application/json\",\n        origin: \"https://music.amazon.com\",\n        referer: \"https://music.amazon.com/\"\n      }\n    });\n    eat(cfgRes);\n    const cfg = await cfgRes.json();\n    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join(\"; \");\n    return { cfg, cookie };\n  }\n  function amazonSearch(cfg, cookie, term) {\n    return fetch(\"https://gql.music.amazon.com/\", {\n      method: \"POST\",\n      headers: {\n        \"content-type\": \"application/json\",\n        accept: \"application/graphql-response+json, application/json\",\n        origin: \"https://music.amazon.com\",\n        referer: \"https://music.amazon.com/\",\n        \"user-agent\": UA2,\n        \"x-api-key\": AMAZON_API_KEY,\n        \"x-amzn-device-id\": cfg.deviceId,\n        \"x-amzn-device-type\": cfg.deviceType,\n        \"x-amzn-session-id\": cfg.sessionId,\n        \"x-amzn-feature-flags\": \"search-track-playlist-context,use-ups\",\n        \"x-amzn-trace-start\": String(Date.now()),\n        \"music-territory\": cfg.musicTerritory,\n        ...cfg.csrf ? { \"csrf-token\": cfg.csrf.token, \"csrf-ts\": cfg.csrf.ts, \"csrf-rnd\": cfg.csrf.rnd } : {},\n        cookie\n      },\n      body: JSON.stringify({\n        operationName: \"SpecSearchPage\",\n        variables: {\n          searchText: term,\n          specifications: [{ label: \"dmusic_find_album_results_label\", types: [\"album\"], limit: 50 }],\n          searchScope: \"CATALOG\"\n        },\n        query: AMAZON_SEARCH_DOC\n      })\n    });\n  }\n  async function amazon(query, env) {\n    const term = [query.artist, query.album].filter(Boolean).join(\" \");\n    if (!term) return { releases: [], total: 0, accuracy: \"exact\", absolute: false, next: false };\n    const page = Math.max(1, parseInt(query.page, 10) || 1);\n    let session = await amazonSession();\n    let res = await amazonSearch(session.cfg, session.cookie, term);\n    if (res.status === 401 || res.status === 403) {\n      session = await amazonSession();\n      res = await amazonSearch(session.cfg, session.cookie, term);\n    }\n    if (!res.ok) throw new Error(`HTTP ${res.status}`);\n    const data = await res.json();\n    const result = data && data.data && data.data.specificationSearch && data.data.specificationSearch.result || [];\n    const nodes = result.flatMap((r) => r.edges || []).map((e) => e.node).filter((n) => n && n.__typename === \"Album\" && n.images && n.images.length);\n    const allReleases = nodes.map((a) => {\n      const all = (a.images || []).filter((i) => i.url);\n      const primary = all.filter((i) => i.imageType === \"PRIMARY\");\n      const images = primary.length ? primary : all;\n      const bySize = images.slice().sort((x, y) => (y.width || 0) - (x.width || 0));\n      const big = bySize[0];\n      const small = images.find((i) => (i.width || 0) >= 300 && (i.width || 0) <= 700) || big;\n      const artistEdge = a.contributingArtists && a.contributingArtists.edges || [];\n      const artist = (artistEdge.find((e) => e.role === \"PRIMARY\") || artistEdge[0] || {}).node?.name || \"\";\n      const names = [...new Set([artist].concat(artistEdge.map((e) => e && e.node && e.node.name)).filter(Boolean))];\n      const rate = lsRate(query, { artists: names, title: a.title || \"\" });\n      return {\n        _ok: rate.ok,\n        _d: rate.total,\n        _n: rate.near,\n        smallCoverUrl: small && small.url,\n        bigCoverUrl: big && big.url,\n        releaseInfo: {\n          title: a.title || \"\",\n          artist,\n          date: a.releaseDate ? String(a.releaseDate).slice(0, 10) : \"\",\n          tracks: a.trackCount,\n          url: a.url || \"\"\n        }\n      };\n    }).filter((x) => x.bigCoverUrl);\n    const { list: filtered } = lsApply(allReleases, \"amazon\");\n    const AM_PAGE = 15;\n    const start = (page - 1) * AM_PAGE;\n    const releases = filtered.slice(start, start + AM_PAGE);\n    return {\n      releases,\n      total: filtered.length,\n      accuracy: \"exact\",\n      absolute: false,\n      next: start + releases.length < filtered.length\n    };\n  }\n  function mbClock() {\n    return globalThis.__lsMb || (globalThis.__lsMb = { next: 0 });\n  }\n  async function mbViaBackground(url, bestEffort, deadline) {\n    try {\n      const api = typeof browser !== \"undefined\" ? browser : typeof chrome !== \"undefined\" ? chrome : null;\n      if (api && api.runtime && api.runtime.sendMessage) {\n        const r = await api.runtime.sendMessage({ type: \"MB_FETCH\", url, bestEffort: !!bestEffort, deadline: deadline || 0 });\n        if (r) return r;\n      }\n    } catch {\n    }\n    return null;\n  }\n  var MB_BUDGET_MS = 6500;\n  async function mbFetchJson(url) {\n    const deadline = Date.now() + MB_BUDGET_MS - 500;\n    const viaBg = await mbViaBackground(url, false, deadline);\n    if (viaBg) {\n      if (viaBg.ok) return viaBg.data;\n      throw new Error(`HTTP ${viaBg.status}`);\n    }\n    const clock = mbClock();\n    for (let attempt = 0; ; attempt++) {\n      const now = Date.now();\n      const wait = Math.max(0, clock.next - now);\n      if (now + wait > deadline) throw new Error(\"HTTP 503\");\n      clock.next = Math.max(now, clock.next) + 1200;\n      if (wait) await new Promise((r) => setTimeout(r, wait));\n      const res = await fetch(url, { headers: { accept: \"application/json\" } });\n      if ((res.status === 503 || res.status === 429) && attempt < 5) {\n        const ra = Number(res.headers.get(\"retry-after\"));\n        const backoff = ra ? Math.min(ra * 1e3, 15e3) : Math.min(2e3 * Math.pow(2, attempt), 16e3);\n        clock.next = Math.max(clock.next, Date.now() + backoff);\n        continue;\n      }\n      if (!res.ok) throw new Error(`HTTP ${res.status}`);\n      return res.json();\n    }\n  }\n  async function musicbrainz(query, env) {\n    const parts = [];\n    if (query.artist) parts.push(`artist:${JSON.stringify(query.artist)}`);\n    if (query.album) parts.push(`release:${JSON.stringify(query.album)}`);\n    if (query.barcode) parts.push(`barcode:${query.barcode}`);\n    if (query.catalog) parts.push(`catno:${JSON.stringify(query.catalog)}`);\n    if (!parts.length) return { releases: [], total: 0, accuracy: \"exact\", absolute: false, next: false };\n    const url = `https://musicbrainz.org/ws/2/release/?query=${encodeURIComponent(\n      parts.join(\" AND \")\n    )}&fmt=json&limit=15&offset=${(Math.max(1, parseInt(query.page, 10) || 1) - 1) * 15}`;\n    const mbOffset = (Math.max(1, parseInt(query.page, 10) || 1) - 1) * 15;\n    const data = await mbFetchJson(url);\n    const releases = (data.releases || []).map((r) => {\n      const cover = `https://coverartarchive.org/release/${r.id}/front`;\n      return {\n        smallCoverUrl: `https://coverartarchive.org/release/${r.id}/front-250`,\n        bigCoverUrl: cover,\n        releaseInfo: {\n          title: r.title || \"\",\n          artist: (r[\"artist-credit\"] || []).map((a) => a.artist && a.artist.name || a.name || \"\").join(\", \"),\n          date: r.date || \"\",\n          tracks: r[\"track-count\"],\n          label: (r[\"label-info\"] || []).map((li) => li.label && li.label.name).filter(Boolean)[0] || \"\",\n          url: `https://musicbrainz.org/release/${r.id}`\n        }\n      };\n    });\n    return {\n      releases,\n      total: data.count != null ? data.count : releases.length,\n      accuracy: \"estimated\",\n      absolute: true,\n      next: mbOffset + PAGE_SIZE < (data.count || 0)\n    };\n  }\n  async function bandcamp(query, env) {\n    const term = [query.artist, query.album].filter(Boolean).join(\" \");\n    if (!term) return { releases: [], total: 0, accuracy: \"exact\", absolute: false, next: false };\n    const page = Math.max(1, parseInt(query.page, 10) || 1);\n    const BC_PAGE = 15;\n    const url = \"https://bandcamp.com/api/bcsearch_public_api/1/autocomplete_elastic\";\n    const bcSearch = (filter) => fetchJson(\n      url,\n      { \"content-type\": \"application/json\", accept: \"application/json\" },\n      0,\n      {\n        method: \"POST\",\n        body: JSON.stringify({\n          search_text: term,\n          search_filter: filter,\n          full_page: false,\n          fan_id: null\n        })\n      }\n    );\n    const [albumData, trackData] = await Promise.all([\n      bcSearch(\"a\"),\n      bcSearch(\"t\").catch(() => null)\n    ]);\n    const albums = (albumData && albumData.auto && albumData.auto.results ? albumData.auto.results : []).filter((r) => r && r.type === \"a\");\n    const trackHits = (trackData && trackData.auto && trackData.auto.results ? trackData.auto.results : []).filter((r) => r && r.type === \"t\");\n    const bcArtId = (r) => {\n      const m = String(r.img || \"\").match(/\\/img\\/a?(\\d+)_/);\n      return m ? m[1] : null;\n    };\n    const seenArt = new Set(albums.map(bcArtId).filter(Boolean));\n    const seenPaths = new Set(albums.map((r) => r.item_url_path).filter(Boolean));\n    const tracksOnly = trackHits.filter((r) => {\n      if (r.item_url_path && seenPaths.has(r.item_url_path)) return false;\n      const id = bcArtId(r);\n      if (id && seenArt.has(id)) return false;\n      if (id) seenArt.add(id);\n      if (r.item_url_path) seenPaths.add(r.item_url_path);\n      return true;\n    });\n    const all = albums.concat(tracksOnly);\n    const start = (page - 1) * BC_PAGE;\n    const raw = all.slice(start, start + BC_PAGE);\n    const results = await mapLimit(raw, 5, async (r) => {\n      let base = r.img ? String(r.img) : null;\n      if (base) {\n        base = base.replace(\n          /^https:\\/\\/f4\\.bcbits\\.com\\/img\\/(.+)$/,\n          (_m, p) => /^a/.test(p) ? `https://f4.bcbits.com/img/${p}` : `https://f4.bcbits.com/img/a${p}`\n        );\n      }\n      const small = base ? base.replace(/_\\d+\\.jpg$/, \"_2.jpg\") : null;\n      const big = base ? base.replace(/_\\d+\\.jpg$/, \"_0.jpg\") : null;\n      let dateStr = \"\";\n      let tracks;\n      try {\n        const baseUrl = String(r.item_url_root || \"https://bandcamp.com\").replace(/\\/$/, \"\");\n        const pageUrl = /^https?:\\/\\//i.test(r.item_url_path || \"\") ? r.item_url_path : `${baseUrl}${r.item_url_path || \"/\"}`;\n        const pageHtml = await fetchText(pageUrl, { accept: \"text/html\" });\n        const m = pageHtml.match(/\"datePublished\":\"([^\"]*)\"/);\n        if (m) dateStr = m[1];\n        if (r.type !== \"t\") {\n          const tm = pageHtml.match(/\"numTracks\":(\\d+)/);\n          tracks = tm ? Number(tm[1]) : void 0;\n        }\n      } catch {\n      }\n      return {\n        smallCoverUrl: small,\n        bigCoverUrl: big,\n        releaseInfo: {\n          title: r.name || \"\",\n          artist: r.band_name || \"\",\n          kind: r.type === \"t\" ? \"track\" : \"album\",\n          album: r.type === \"t\" ? r.album_name || \"\" : void 0,\n          url: r.item_url_path || \"\",\n          date: dateStr || \"\",\n          tracks\n        }\n      };\n    });\n    const releases = results.filter((x) => x.bigCoverUrl);\n    return {\n      releases,\n      total: all.length,\n      accuracy: \"exact\",\n      absolute: false,\n      next: start + raw.length < all.length\n    };\n  }\n  async function discogs(query, env) {\n    const term = [query.artist, query.album].filter(Boolean).join(\" \");\n    const filters = [];\n    if (query.barcode) filters.push(`barcode=${encodeURIComponent(query.barcode)}`);\n    if (query.catalog) filters.push(`catno=${encodeURIComponent(query.catalog)}`);\n    if (!term && !filters.length) return { releases: [], total: 0, accuracy: \"exact\", absolute: false, next: false };\n    const personal = env && env.DISCOGS_TOKEN;\n    const useOauth = !personal && await connected(env);\n    if (!personal && !useOauth) {\n      return { releases: [], total: 0, accuracy: \"exact\", absolute: false, next: false };\n    }\n    const apiUrl = `https://api.discogs.com/database/search?${term ? `q=${encodeURIComponent(term)}&` : \"\"}type=release&per_page=${PAGE_SIZE}&${filters.map((f) => \"&\" + f).join(\"\")}&page=${Math.max(1, parseInt(query.page, 10) || 1)}`;\n    const data = personal ? await fetchJson(`${apiUrl}&token=${encodeURIComponent(personal)}`, {\n      accept: \"application/json\",\n      \"user-agent\": \"BuiltinSearch/1.0 +https://builtin-search\"\n    }) : await apiGet(env, apiUrl);\n    let skipped = false;\n    let results = (data.results || []).map((r) => {\n      const full = r.title || \"\";\n      const parts = full.split(\" - \");\n      const artist = Array.isArray(r.artist) ? r.artist.join(\", \") : r.artist || (parts.length > 1 ? parts[0] : \"\");\n      const title = parts.length > 1 ? parts.slice(1).join(\" - \") : full;\n      const rate = lsRate(query, { artists: [artist], title });\n      const labels = [...new Set(\n        (Array.isArray(r.label) ? r.label : r.label ? [r.label] : []).filter(Boolean)\n      )];\n      const catalog = r.catno && String(r.catno).toLowerCase() !== \"none\" ? String(r.catno) : \"\";\n      return {\n        _ok: rate.ok,\n        _d: rate.total,\n          _n: rate.near,\n        smallCoverUrl: r.thumb || r.cover_image || null,\n        bigCoverUrl: r.cover_image || r.thumb || null,\n        releaseInfo: {\n          title,\n          artist,\n          date: r.year ? String(r.year) : \"\",\n          label: labels[0] || \"\",\n          catalog,\n          url: r.uri ? `https://www.discogs.com${r.uri}` : \"\"\n        }\n      };\n    }).filter((x) => x && x.bigCoverUrl);\n    ({ list: results, skipped } = lsApply(results, \"discogs\"));\n    const pg = data.pagination || {};\n    return {\n      releases: results,\n      total: skipped ? results.length : (pg.items != null ? pg.items : results.length),\n      accuracy: \"exact\",\n      absolute: !skipped,\n      next: !skipped && !!(pg.pages && pg.page && pg.page < pg.pages)\n    };\n  }\n  async function lastfm(query, env) {\n    return { releases: [], total: 0, accuracy: \"exact\", absolute: false, next: false };\n  }\n  function qobuzDecodeAttr(v) {\n    const map = { quot: '\"', amp: \"&\", lt: \"<\", gt: \">\", apos: \"'\", \"#39\": \"'\", \"#x27\": \"'\", \"#039\": \"'\" };\n    return v.replace(/&(quot|amp|lt|gt|apos|#39|#x27|#039);/g, (m, e) => map[e]);\n  }\n  function qobuzProps(html) {\n    for (const m of html.matchAll(/data-live-props-value=\"([^\"]*)\"/g)) {\n      try {\n        const props = JSON.parse(qobuzDecodeAttr(m[1]));\n        if (props && props.albums) return props;\n      } catch {\n      }\n    }\n    return null;\n  }\n  function qobuzDate(sec) {\n    const n = Number(sec);\n    if (!Number.isFinite(n)) return \"\";\n    try {\n      return new Intl.DateTimeFormat(\"en-CA\", { timeZone: \"Europe/Paris\" }).format(new Date(n * 1e3));\n    } catch {\n      return new Date(n * 1e3).toISOString().slice(0, 10);\n    }\n  }\n  async function qobuzOriginal(url) {\n    if (!/\\/images\\/covers\\/.+_\\d+\\.jpg$/.test(url)) return url;\n    const org = url.replace(/_\\d+\\.jpg$/, \"_org.jpg\");\n    try {\n      const res = await fetch(org, { headers: { Range: \"bytes=0-0\" }, cache: \"no-store\" });\n      if (res.body && res.body.cancel) {\n        try {\n          await res.body.cancel();\n        } catch {\n        }\n      }\n      return res.ok ? org : url;\n    } catch {\n      return url;\n    }\n  }\n  async function qobuz(query, env) {\n    const empty = { releases: [], total: 0, accuracy: \"exact\", absolute: false, next: false };\n    const terms = lsTerms(query);\n    if (!terms.length) return empty;\n    const page = Math.max(1, parseInt(query.page, 10) || 1);\n    const stores = { au: \"au-en\", br: \"br-pt\", ca: \"ca-en\", fr: \"fr-fr\", de: \"de-de\", it: \"it-it\", jp: \"jp-ja\", es: \"es-es\", gb: \"gb-en\", us: \"us-en\" };\n    const store = stores[String(query.country || \"us\").toLowerCase()] || \"us-en\";\n    const fetchProps = async (term) => {\n      const base = `https://www.qobuz.com/${store}/search/albums/${encodeURIComponent(term)}`;\n      const urls = page > 1 ? [`${base}/page/${page}`, `${base}?page=${page}`] : [base];\n      let props = null;\n      let lastErr = null;\n      for (const url of urls) {\n        try {\n          props = qobuzProps(await fetchText(url));\n          if (props) break;\n        } catch (err) {\n          lastErr = err;\n        }\n      }\n      if (!props && lastErr) throw lastErr;\n      return props;\n    };\n    const nameOf = (x) => typeof x === \"string\" ? x : x && (x.name || x.displayName) || \"\";\n    const rows = [];\n    const seen =  new Set();\n    let first = null;\n    let firstErr = null;\n    const tryTerms = page === 1 ? terms : terms.slice(0, 1);\n    for (let i = 0; i < tryTerms.length; i++) {\n      let props;\n      try {\n        props = await fetchProps(tryTerms[i]);\n      } catch (err) {\n        firstErr = firstErr || err;\n        continue;\n      }\n      if (!props) continue;\n      if (!first) first = props;\n      const albums = typeof props.albums === \"string\" ? JSON.parse(props.albums) : props.albums;\n      for (const a of Object.values(albums || {})) {\n        const key = a.id || a.slug;\n        if (key && seen.has(key)) continue;\n        if (key) seen.add(key);\n        const img = a.image || {};\n        const big = img.large || img.small || img.thumbnail || null;\n        if (!big) continue;\n        const small = img.small || img.thumbnail || big;\n        const title = a.title || \"\";\n        const names = [...new Set([].concat(a.artists || [], a.artist || [], a.mainArtists || [], a.mainArtist || []).map(nameOf).filter(Boolean))];\n        const rate = lsRate(query, { artists: names, title, slug: String(a.slug || \"\").replace(/-/g, \" \") });\n        rows.push({\n          _ok: rate.ok,\n          _d: rate.total,\n          _n: rate.near,\n          smallCoverUrl: small,\n          bigCoverUrl: big,\n          releaseInfo: {\n            title,\n            artist: names.join(\", \"),\n            date: qobuzDate(a.releasedAt),\n            tracks: a.tracksCount,\n            label: a.label && a.label.name || \"\",\n            url: a.id ? `https://www.qobuz.com/${store}/album/${a.slug || \"album\"}/${a.id}` : \"\"\n          }\n        });\n      }\n      if (rows.some((r) => r._ok)) break;\n    }\n    if (!first) {\n      if (firstErr) throw firstErr;\n      return empty;\n    }\n    let skipped;\n    let results;\n    ({ list: results, skipped } = lsApply(rows, \"qobuz\"));\n    await mapLimit(results, 6, async (r) => {\n      r.bigCoverUrl = await qobuzOriginal(r.bigCoverUrl);\n    });\n    const pg = first.paginationData || {};\n    return {\n      releases: results,\n      total: skipped ? results.length : pg.totalResults != null ? pg.totalResults : results.length,\n      accuracy: \"exact\",\n      absolute: !skipped,\n      next: !skipped && !!(pg.currentPage && pg.totalPages && pg.currentPage < pg.totalPages)\n    };\n  }\n  async function tidalToken(env) {\n    const kv = env && env.BUILTIN_KV;\n    if (kv) {\n      const cached = await kv.get(\"builtinsearch:tidal:token\");\n      if (cached) return cached;\n    }\n    let data;\n    try {\n      const res = await fetch(\"https://auth.tidal.com/v1/oauth2/token\", {\n        method: \"POST\",\n        headers: {\n          authorization: `Basic ${btoa(`${TIDAL_CLIENT}:${TIDAL_SECRET}`)}`,\n          \"content-type\": \"application/x-www-form-urlencoded\",\n          \"user-agent\": UA2\n        },\n        body: \"grant_type=client_credentials\"\n      });\n      if (!res.ok) return null;\n      data = await res.json();\n    } catch {\n      return null;\n    }\n    const token = data && data.access_token;\n    if (!token) return null;\n    const ttl = Math.max(60, (Number(data.expires_in) || 86400) - 300);\n    if (kv) await kv.put(\"builtinsearch:tidal:token\", token, { expirationTtl: ttl });\n    return token;\n  }\n  function tidalCoverUrls(coverId) {\n    if (!coverId) return { big: null, small: null };\n    const path = String(coverId).replace(/-/g, \"/\");\n    return {\n      big: `https://resources.tidal.com/images/${path}/origin.jpg`,\n      small: `https://resources.tidal.com/images/${path}/320x320.jpg`\n    };\n  }\n  async function tidal(query, env) {\n    const none = { releases: [], total: 0, accuracy: \"exact\", absolute: false, next: false };\n    const terms = lsTerms(query);\n    if (!terms.length) return none;\n    let token = await tidalToken(env);\n    if (!token) return none;\n    const cc = normCountry(query.country).toUpperCase();\n    const country = cc === \"UK\" ? \"GB\" : cc;\n    const page = Math.max(1, parseInt(query.page, 10) || 1);\n    let limit = 50;\n    const request = async (term) => {\n      const get = () => fetchJson(\n        `https://api.tidal.com/v1/search?query=${encodeURIComponent(term)}&type=album&limit=${limit}&offset=${(page - 1) * limit}&countryCode=${country}`,\n        { authorization: `Bearer ${token}`, accept: \"application/vnd.tidal.v1+json\" }\n      );\n      try {\n        return await get();\n      } catch (e) {\n        const msg = String(e && e.message || e);\n        if (msg.includes(\"401\")) {\n          if (env && env.BUILTIN_KV) await env.BUILTIN_KV.delete(\"builtinsearch:tidal:token\");\n          token = await tidalToken(env);\n          return token ? await get() : null;\n        }\n        if (msg.includes(\"400\") && limit > 15) {\n          limit = 15;\n          return await get();\n        }\n        throw e;\n      }\n    };\n    const rows = [];\n    const seen =  new Set();\n    let first = null;\n    let firstErr = null;\n    const tryTerms = page === 1 ? terms : terms.slice(0, 1);\n    for (let i = 0; i < tryTerms.length; i++) {\n      let data;\n      try {\n        data = await request(tryTerms[i]);\n      } catch (e) {\n        firstErr = firstErr || e;\n        continue;\n      }\n      if (!data) {\n        if (i === 0) return none;\n        continue;\n      }\n      if (!first) first = data;\n      for (const a of data.albums && data.albums.items || []) {\n        if (!a || a.id != null && seen.has(a.id)) continue;\n        if (a.id != null) seen.add(a.id);\n        const { big, small } = tidalCoverUrls(a.cover);\n        if (!big) continue;\n        const title = a.title || \"\";\n        const names = (Array.isArray(a.artists) ? a.artists.map((x) => x && x.name).filter(Boolean) : []).concat(a.artist && a.artist.name ? [a.artist.name] : []);\n        const rate = lsRate(query, { artists: names, title });\n        rows.push({\n          _ok: rate.ok,\n          _d: rate.total,\n          _n: rate.near,\n          smallCoverUrl: small || big,\n          bigCoverUrl: big,\n          releaseInfo: {\n            title,\n            artist: [...new Set(names)].join(\", \") || query.artist || \"\",\n            date: (a.releaseDate || \"\").slice(0, 10),\n            tracks: a.numberOfTracks,\n            url: a.url ? String(a.url).replace(/^http:/, \"https:\") : `https://tidal.com/album/${a.id}`\n          }\n        });\n      }\n      if (rows.some((r) => r._ok)) break;\n    }\n    if (!first) {\n      if (firstErr) throw firstErr;\n      return none;\n    }\n    let skipped;\n    let results;\n    ({ list: results, skipped } = lsApply(rows, \"tidal\"));\n    const al = first.albums || {};\n    const apiTotal = al.totalNumberOfItems || 0;\n    const seenSoFar = (page - 1) * limit + (al.items || []).length;\n    return {\n      releases: results,\n      total: skipped ? results.length : apiTotal || results.length,\n      accuracy: \"exact\",\n      absolute: !skipped,\n      next: !skipped && (!!al.next || seenSoFar < apiTotal)\n    };\n  }\n  async function beatportToken(env) {\n    const kv = env && env.BUILTIN_KV;\n    if (kv) {\n      const cached = await kv.get(\"builtinsearch:beatport:token\");\n      if (cached) return cached;\n    }\n    let data;\n    try {\n      const res = await fetch(\"https://account.beatport.com/o/token/\", {\n        method: \"POST\",\n        headers: {\n          \"content-type\": \"application/x-www-form-urlencoded\",\n          \"user-agent\": UA2,\n          accept: \"application/json\"\n        },\n        body: `grant_type=client_credentials&client_id=${BEATPORT_CLIENT}&client_secret=${BEATPORT_SECRET}`\n      });\n      if (!res.ok) return null;\n      data = await res.json();\n    } catch {\n      return null;\n    }\n    const token = data && data.access_token;\n    if (!token) return null;\n    const ttl = Math.max(60, (Number(data.expires_in) || 600) - 30);\n    if (kv) await kv.put(\"builtinsearch:beatport:token\", token, { expirationTtl: ttl });\n    return token;\n  }\n  async function beatportApi(url, token) {\n    const res = await fetch(url, {\n      headers: {\n        \"user-agent\": UA2,\n        accept: \"application/json\",\n        authorization: `Bearer ${token}`\n      }\n    });\n    if (res.status === 401 || res.status === 403) return { authError: true };\n    if (!res.ok) throw new Error(`HTTP ${res.status}`);\n    return { data: await res.json() };\n  }\n  function beatportCovers(release) {\n    const img = release.image || {};\n    const big = img.uri || (img.dynamic_uri ? img.dynamic_uri.replace(\"{w}x{h}\", \"1400x1400\") : null);\n    const small = img.dynamic_uri ? img.dynamic_uri.replace(\"{w}x{h}\", \"300x300\") : big ? big.replace(\"/1400x1400/\", \"/300x300/\") : null;\n    return { big, small };\n  }\n  async function beatport(query, env) {\n    const artist = (query.artist || \"\").trim();\n    const album = (query.album || \"\").trim();\n    const catalog = (query.catalog || \"\").trim();\n    if (!artist && !album && !catalog) {\n      return { releases: [], total: 0, accuracy: \"exact\", absolute: false, next: false };\n    }\n    let token = await beatportToken(env);\n    if (!token) return { releases: [], total: 0, accuracy: \"exact\", absolute: false, next: false };\n    const base = \"https://api.beatport.com/v4\";\n    const urls = [];\n    if (catalog) {\n      urls.push(`${base}/catalog/releases/?catalog_number=${encodeURIComponent(catalog)}&per_page=15&page=${Math.max(1, parseInt(query.page, 10) || 1)}`);\n    }\n    if (artist && album) {\n      urls.push(\n        `${base}/catalog/releases/?artist_name=${encodeURIComponent(\n          artist\n        )}&name=${encodeURIComponent(album)}&per_page=15&page=${Math.max(1, parseInt(query.page, 10) || 1)}`\n      );\n      urls.push(\n        `${base}/catalog/search/?q=${encodeURIComponent(album)}&type=releases&artist_name=${encodeURIComponent(\n          artist\n        )}&per_page=15&page=${Math.max(1, parseInt(query.page, 10) || 1)}`\n      );\n    } else if (artist) {\n      urls.push(\n        `${base}/catalog/search/?q=${encodeURIComponent(artist)}&type=releases&artist_name=${encodeURIComponent(\n          artist\n        )}&per_page=15&page=${Math.max(1, parseInt(query.page, 10) || 1)}`\n      );\n    } else if (album) {\n      urls.push(`${base}/catalog/search/?q=${encodeURIComponent(album)}&type=releases&per_page=15&page=${Math.max(1, parseInt(query.page, 10) || 1)}`);\n    }\n    let releases = [];\n    let totalCount = 0;\n    let nextFlag = false;\n    for (const url of urls) {\n      let out = await beatportApi(url, token);\n      if (out.authError) {\n        if (env && env.BUILTIN_KV) await env.BUILTIN_KV.delete(\"builtinsearch:beatport:token\");\n        token = await beatportToken(env);\n        if (!token) break;\n        out = await beatportApi(url, token);\n      }\n      const data = out.data || {};\n      releases = data.results || data.releases || [];\n      totalCount = Number(data.count) || 0;\n      nextFlag = !!data.next;\n      if (releases.length) break;\n    }\n    const results = releases.map((r) => {\n      const { big, small } = beatportCovers(r);\n      const artists = (r.artists || []).map((a) => a.name).filter(Boolean).join(\", \");\n      return {\n        smallCoverUrl: small || big,\n        bigCoverUrl: big,\n        releaseInfo: {\n          title: r.name || \"\",\n          artist: artists,\n          date: r.new_release_date || r.publish_date || \"\",\n          tracks: r.track_count,\n          label: r.label && r.label.name || \"\",\n          catalog: r.catalog_number || \"\",\n          url: r.slug && r.id ? `https://www.beatport.com/release/${r.slug}/${r.id}` : \"\"\n        }\n      };\n    }).filter((x) => x.bigCoverUrl);\n    return {\n      releases: results,\n      total: totalCount || results.length,\n      accuracy: \"exact\",\n      absolute: true,\n      next: nextFlag\n    };\n  }\n  async function kvDetailGet(env, key) {\n    try {\n      if (env && env.BUILTIN_KV) {\n        const hit = await env.BUILTIN_KV.get(key, \"json\");\n        if (hit) return hit;\n      }\n    } catch {\n    }\n    return null;\n  }\n  async function kvDetailPut(env, key, value) {\n    try {\n      if (env && env.BUILTIN_KV) {\n        await env.BUILTIN_KV.put(key, JSON.stringify(value), { expirationTtl: DETAIL_TTL });\n      }\n    } catch {\n    }\n  }\n  function htmlText(s) {\n    return String(s || \"\").replace(/<[^>]*>/g, \" \").replace(/\\s+/g, \" \").trim();\n  }\n  function normBugDate(s) {\n    const str = String(s || \"\").trim();\n    const m = str.match(/^(\\d{4})\\.(\\d{1,2})\\.(\\d{1,2})/);\n    if (m) return `${m[1]}-${m[2].padStart(2, \"0\")}-${m[3].padStart(2, \"0\")}`;\n    return str;\n  }\n  function normFloYmd(s) {\n    const str = String(s || \"\").trim();\n    if (/^\\d{4}-\\d{2}-\\d{2}$/.test(str)) return str;\n    if (/^\\d{8}$/.test(str)) return `${str.slice(0, 4)}-${str.slice(4, 6)}-${str.slice(6, 8)}`;\n    return normBugDate(str);\n  }\n  function joinNames(list) {\n    if (!Array.isArray(list)) return \"\";\n    return list.map((x) => x && x.name).filter(Boolean).join(\", \");\n  }\n  async function floAlbumDetail(env, id) {\n    const key = `builtinsearch:flo:album:${id}`;\n    const cached = await kvDetailGet(env, key);\n    if (cached) return cached;\n    let detail = null;\n    try {\n      const res = await fetchJson(`https://www.music-flo.com/api/meta/v1/album/${id}`);\n      const data = res && res.data || {};\n      let label = String(data.pline || data.cline || \"\").trim();\n      const lm = label.match(/^(?:℗|©|Ⓟ|Ⓒ)\\s*\\d{4}\\s+(.+)$/);\n      if (lm) label = lm[1].trim();\n      if (!label && data.agencyNm) label = String(data.agencyNm).trim();\n      let tracks = null;\n      try {\n        const t = await fetchJson(`https://www.music-flo.com/api/meta/v1/album/${id}/track?page=1&size=50`);\n        const tl = t && t.data && t.data.list || [];\n        tracks = tl.length;\n      } catch {\n      }\n      detail = { label, date: normFloYmd(data.releaseYmd), tracks };\n    } catch {\n    }\n    if (detail) await kvDetailPut(env, key, detail);\n    return detail;\n  }\n  function floOriginal(url) {\n    return String(url || \"\").split(\"?\")[0].replace(/\\/dims\\/.*$/, \"\");\n  }\n  function floCover(a, big) {\n    const imgs = a && a.imgList || [];\n    if (big) {\n      const img2 = imgs.find((i) => i && i.size === 500 && i.url) || imgs.find((i) => i && i.url);\n      return img2 ? floOriginal(img2.url) : null;\n    }\n    const img = imgs.find((i) => i && i.size === 500 && i.url) || imgs.find((i) => i && i.size >= 500 && i.url) || imgs.find((i) => i && i.url);\n    return img ? img.url : null;\n  }\n  async function bugsCookieHeader(env) {\n    const key = \"builtinsearch:bugs:cookies\";\n    const cached = await kvDetailGet(env, key);\n    if (cached) return cached;\n    let cookie = \"\";\n    try {\n      const res = await fetch(\"https://music.bugs.co.kr/\", {\n        headers: { \"user-agent\": UA2, \"accept-language\": \"ko-KR,ko;q=0.9,en;q=0.8\" }\n      });\n      if (res.ok) {\n        const set = typeof res.headers.getSetCookie === \"function\" ? res.headers.getSetCookie() : [];\n        const parts = set.map((c) => c.split(\";\")[0]).filter(Boolean);\n        if (parts.length) {\n          cookie = parts.join(\"; \");\n          await kvDetailPut(env, key, cookie);\n        }\n      }\n    } catch {\n    }\n    return cookie;\n  }\n  async function bugsAlbumDetail(env, albumId) {\n    const key = `builtinsearch:bugs:album:${albumId}`;\n    const cached = await kvDetailGet(env, key);\n    if (cached) return cached;\n    let detail = null;\n    try {\n      const cookie = await bugsCookieHeader(env);\n      const headers = { \"user-agent\": UA2, \"accept\": \"text/html\" };\n      if (cookie) headers.cookie = cookie;\n      const html = await fetchText(`https://music.bugs.co.kr/album/${albumId}`, headers);\n      let label = \"\";\n      let date = \"\";\n      const re = /<th scope=\"row\">([^<]*)<\\/th>\\s*<td>([\\s\\S]*?)<\\/td>/g;\n      let m;\n      while (m = re.exec(html)) {\n        const rowLabel = m[1].trim();\n        const val = htmlText(m[2]);\n        if (rowLabel === \"\\uAE30\\uD68D\\uC0AC\") label = val;\n        else if (rowLabel === \"\\uBC1C\\uB9E4\\uC77C\") date = val;\n      }\n      const tracks = (html.match(/rowType=\"track\"/g) || []).length;\n      detail = { label, date: normBugDate(date), tracks };\n    } catch {\n    }\n    if (detail) await kvDetailPut(env, key, detail);\n    return detail;\n  }\n  function parseBoothCards(html) {\n    const positions = [];\n    const re = /data-product-id=\"(\\d+)\"/g;\n    let m;\n    while (m = re.exec(html)) positions.push(m.index);\n    const out = [];\n    for (let i = 0; i < positions.length; i++) {\n      const chunk = html.slice(positions[i], positions[i + 1] !== void 0 ? positions[i + 1] : html.length);\n      const idM = chunk.match(/data-product-id=\"(\\d+)\"/);\n      const origM = chunk.match(/data-original=\"([^\"]+)\"/);\n      if (!idM || !origM) continue;\n      const id = idM[1];\n      const nameM = chunk.match(/data-product-name=\"([^\"]*)\"/);\n      const titleM = chunk.match(/class=\"item-card__title-anchor[^\"]*\"[^>]*>([^<]+)</);\n      const shopM = chunk.match(/class=\"item-card__shop-name\">([^<]*)</);\n      const big = origM[1].replace(/\\/c\\/[^\\/]+\\//, \"/\");\n      out.push({\n        id,\n        title: titleM ? htmlText(titleM[1]) : nameM ? decode(nameM[1]) : \"\",\n        artist: shopM ? htmlText(shopM[1]) : \"\",\n        small: origM[1],\n        big,\n        url: `https://booth.pm/en/items/${id}`\n      });\n    }\n    return out;\n  }\n  function parseBugsCard(chunk) {\n    const idM = chunk.match(/albumId=\"(\\d+)\"/);\n    if (!idM) return null;\n    const id = idM[1];\n    const titleM = chunk.match(/<div class=\"albumTitle\">\\s*<a[^>]*>([^<]*)</);\n    const title = titleM ? titleM[1].trim() : \"\";\n    const artistM = chunk.match(/<p class=\"artist\">\\s*<a[^>]*>([^<]*)</);\n    let artist = artistM ? artistM[1].trim() : \"\";\n    artist = artist.replace(/\\([^)]*\\)\\s*$/, \"\").trim();\n    const timeM = chunk.match(/<time[^>]*>([\\d.\\-]+)<\\/time>/);\n    const date = timeM ? normBugDate(timeM[1]) : \"\";\n    const dir = Math.floor(Number(id) / 100);\n    const small = `https://image.bugsm.co.kr/album/images/500/${dir}/${id}.jpg`;\n    const big = `https://image.bugsm.co.kr/album/images/original/${dir}/${id}.jpg`;\n    return { id, title, artist, date, small, big, url: `https://music.bugs.co.kr/album/${id}` };\n  }\n  async function flo(query, env) {\n    const term = [query.artist, query.album].filter(Boolean).join(\" \");\n    if (!term) return { releases: [], total: 0, accuracy: \"exact\", absolute: false, next: false };\n    const page = Math.max(1, parseInt(query.page, 10) || 1);\n    const url = `https://www.music-flo.com/api/search/v2/search?keyword=${encodeURIComponent(term)}&searchType=ALBUM&page=${page}&size=15`;\n    const data = await fetchJson(url);\n    const d = data && data.data || {};\n    const sections = Array.isArray(d.list) ? d.list : [];\n    const sec = sections.find((s) => s && s.type === \"ALBUM\");\n    let items = (sec && Array.isArray(sec.list) ? sec.list : []).slice(0, 15);\n    const start = (page - 1) * 15;\n    if (items.length > start + 15) items = items.slice(start, start + 15);\n    const total = Number(d.totalCount) || 0;\n    const results = await mapLimit(items, 4, async (a) => {\n      let detail = null;\n      try {\n        detail = await floAlbumDetail(env, a.id);\n      } catch {\n      }\n      return {\n        smallCoverUrl: floCover(a, false),\n        bigCoverUrl: floCover(a, true),\n        releaseInfo: {\n          title: a.title || \"\",\n          artist: joinNames(a.artistList),\n          label: detail ? detail.label || \"\" : \"\",\n          date: detail ? detail.date || \"\" : a.releaseYmd ? normFloYmd(a.releaseYmd) : \"\",\n          tracks: detail ? detail.tracks : null,\n          url: a.id ? `https://www.music-flo.com/detail/album/${a.id}/albumdetail` : \"\"\n        }\n      };\n    });\n    return {\n      releases: results.filter((x) => x.bigCoverUrl),\n      total: total || results.length,\n      accuracy: \"exact\",\n      absolute: true,\n      next: total > 0 ? page * 15 < total : false\n    };\n  }\n  function proxiedImage(query, url) {\n    const base = String(url || \"\");\n    if (!base) return \"\";\n    const origin = query && query.origin;\n    return origin ? `${origin}/api/img?target=${encodeURIComponent(base)}` : base;\n  }\n  async function kugou(query, env) {\n    const term = [query.artist, query.album].filter(Boolean).join(\" \");\n    if (!term) return { releases: [], total: 0, accuracy: \"exact\", absolute: false, next: false };\n    const page = Math.max(1, parseInt(query.page, 10) || 1);\n    const url = `http://mobilecdn.kugou.com/api/v3/search/album?format=json&keyword=${encodeURIComponent(term)}&page=${page}&pagesize=15`;\n    const data = await fetchJson(url);\n    const d = data && data.data || {};\n    const items = Array.isArray(d.info) ? d.info : [];\n    const total = Number(d.total) || 0;\n    const results = items.slice(0, 15).map((a) => {\n      const raw = String(a.imgurl || \"\").replace(/^http:\\/\\//, \"https://\");\n      const imgBig = proxiedImage(query, raw.replace(\"{size}/\", \"\"));\n      const imgSmall = proxiedImage(query, raw.replace(\"{size}\", \"400\"));\n      return {\n        smallCoverUrl: imgSmall,\n        bigCoverUrl: imgBig,\n        releaseInfo: {\n          title: a.albumname || \"\",\n          artist: a.singername || \"\",\n          date: String(a.publishtime || \"\").slice(0, 10),\n          tracks: typeof a.songcount === \"number\" ? a.songcount : parseInt(a.songcount, 10) || null,\n          url: a.albumid ? `https://www.kugou.com/album/${a.albumid}.html` : \"\"\n        }\n      };\n    }).filter((x) => x.bigCoverUrl);\n    return {\n      releases: results,\n      total: total || results.length,\n      accuracy: \"exact\",\n      absolute: true,\n      next: total > 0 ? page * 15 < total : false\n    };\n  }\n  async function boothOriginal(url) {\n    if (!/\\/i\\/\\d+\\/[^\\/]+_base_resized\\.jpg$/.test(url)) return url;\n    for (const ext of [\"jpg\", \"png\"]) {\n      const org = url.replace(/_base_resized\\.jpg$/, \".\" + ext);\n      try {\n        const res = await fetch(org, { headers: { Range: \"bytes=0-0\" }, cache: \"no-store\" });\n        if (res.body && res.body.cancel) {\n          try {\n            await res.body.cancel();\n          } catch {\n          }\n        }\n        if (res.ok) return org;\n      } catch {\n      }\n    }\n    return url;\n  }\n  async function booth(query, env) {\n    const term = [query.artist, query.album].filter(Boolean).join(\" \");\n    if (!term) return { releases: [], total: 0, accuracy: \"exact\", absolute: false, next: false };\n    const page = Math.max(1, parseInt(query.page, 10) || 1);\n    const perPage = 15;\n    const offset = (page - 1) * perPage;\n    const boothPage = Math.floor(offset / 60) + 1;\n    const start = offset % 60;\n    const url = `https://booth.pm/en/search/${encodeURIComponent(term)}?page=${boothPage}`;\n    const html = await fetchText(url);\n    const cards = parseBoothCards(html);\n    const totalMatch = html.match(/Results\\s*([\\d,]+)\\s*件/i);\n    const total = totalMatch ? parseInt(totalMatch[1].replace(/,/g, \"\"), 10) || 0 : 0;\n    const slice = cards.slice(start, start + perPage);\n    const results = slice.map((c) => ({\n      smallCoverUrl: c.small,\n      bigCoverUrl: c.big,\n      releaseInfo: { title: c.title, artist: c.artist, url: c.url }\n    })).filter((x) => x.bigCoverUrl);\n    await mapLimit(results, 6, async (r) => {\n      r.bigCoverUrl = await boothOriginal(r.bigCoverUrl);\n    });\n    return {\n      releases: results,\n      total: total || results.length,\n      absolute: false,\n      accuracy: \"exact\",\n      next: total > 0 ? offset + perPage < total : start + perPage < cards.length\n    };\n  }\n  async function bugs(query, env) {\n    const term = [query.artist, query.album].filter(Boolean).join(\" \");\n    if (!term) return { releases: [], total: 0, accuracy: \"exact\", absolute: false, next: false };\n    const page = Math.max(1, parseInt(query.page, 10) || 1);\n    const DISPLAY = 15;\n    const NATIVE = 20;\n    const offset = (page - 1) * DISPLAY;\n    const firstNative = Math.floor(offset / NATIVE) + 1;\n    const lastNative = Math.floor((offset + DISPLAY - 1) / NATIVE) + 1;\n    const cookie = await bugsCookieHeader(env);\n    const headers = { \"user-agent\": UA2, \"accept\": \"text/html\" };\n    if (cookie) headers.cookie = cookie;\n    const searchUrl = (p) => `https://music.bugs.co.kr/search/album?q=${encodeURIComponent(term)}&target=ARTIST_ALBUM&page=${p}&sort=A`;\n    const fetched = [];\n    for (let p = firstNative; p <= lastNative; p++) {\n      const html = await fetchText(searchUrl(p), headers);\n      if (!/<figure[^>]*class=\"albumInfo\"/.test(html) && /잠시만|bw_r/.test(html)) {\n        throw new Error(\"Bugs blocked\");\n      }\n      fetched.push({ page: p, html });\n    }\n    const allCards = [];\n    const seen =  new Set();\n    for (const { html } of fetched) {\n      const chunks = html.match(/<figure[^>]*class=\"albumInfo\"[^>]*>[\\s\\S]*?<\\/figure>/g) || [];\n      for (const c of chunks.map(parseBugsCard).filter(Boolean)) {\n        if (seen.has(c.id)) continue;\n        seen.add(c.id);\n        allCards.push(c);\n      }\n    }\n    const within = offset - (firstNative - 1) * NATIVE;\n    const cards = allCards.slice(within, within + DISPLAY);\n    const details = new Array(cards.length).fill(null);\n    await mapLimit(cards, 4, async (c, idx) => {\n      details[idx] = await bugsAlbumDetail(env, c.id);\n    });\n    const releases = cards.map((c, i) => {\n      const d = details[i];\n      return {\n        smallCoverUrl: c.small,\n        bigCoverUrl: c.big,\n        releaseInfo: {\n          title: c.title,\n          artist: c.artist,\n          label: d ? d.label || \"\" : \"\",\n          date: d ? d.date || c.date || \"\" : c.date || \"\",\n          tracks: d ? d.tracks : null,\n          url: c.url\n        }\n      };\n    }).filter((x) => x.bigCoverUrl);\n    const lastHtml = fetched.length ? fetched[fetched.length - 1].html : \"\";\n    const pageNums = [...lastHtml.matchAll(/retriveAlbumPage\\((\\d+)\\)/g)].map((m) => Number(m[1]));\n    const maxPage = pageNums.length ? Math.max(...pageNums) : lastNative;\n    const next = within + DISPLAY < allCards.length || maxPage > lastNative || /다음\\s*10개/.test(lastHtml);\n    return {\n      releases,\n      total: releases.length,\n      accuracy: \"exact\",\n      absolute: false,\n      next\n    };\n  }\n  async function gaana(query, env) {\n    const term = [query.album, query.artist].filter(Boolean).join(\" \");\n    if (!term) return { releases: [], total: 0, accuracy: \"exact\", absolute: false, next: false };\n    const url = `https://gsearch.gaana.com/vichitih/go/v2/?geoLocation=IN&query=${encodeURIComponent(term)}&content_filter=2&include=album&isRegSrch=0&webVersion=mix&rType=web&autocomplete=0&startIndex=0&usrLang=Hindi,English`;\n    const data = await fetchJson(url, {\n      accept: \"application/json, text/plain, */*\",\n      country: \"IN\",\n      \"content-type\": \"application/x-www-form-urlencoded\",\n      origin: \"https://gaana.com\",\n      referer: \"https://gaana.com/\",\n      appversion: \"V6\",\n      devicetype: \"GaanaWebsiteApp\",\n      gaanaappversion: \"gaanaAndroid-8.60.2\"\n    });\n    const groups = data && data.gr || [];\n    const albums = groups.flatMap((g) => g && g.gd || []).filter((a) => a && a.ti);\n    const page = Math.max(1, parseInt(query.page, 10) || 1);\n    const start = (page - 1) * 15;\n    const items = albums.slice(start, start + 15);\n    const results = items.map((a) => {\n      const small = String(a.aw || \"\");\n      const big = small.replace(/size_m(?:_\\d+)?\\.jpg$/, \"size_l.jpg\");\n      return {\n        smallCoverUrl: small || null,\n        bigCoverUrl: big || small || null,\n        releaseInfo: {\n          title: a.ti || \"\",\n          artist: a.sti || \"\",\n          url: a.seo ? `https://gaana.com/album/${a.seo}` : \"\"\n        }\n      };\n    }).filter((x) => x.bigCoverUrl);\n    return {\n      releases: results,\n      total: albums.length,\n      accuracy: \"exact\",\n      absolute: true,\n      next: start + items.length < albums.length\n    };\n  }\n  function decode(s) {\n    return String(s || \"\").replace(/&amp;/g, \"&\").replace(/&lt;/g, \"<\").replace(/&gt;/g, \">\").replace(/&quot;/g, '\"').replace(/&#39;/g, \"'\").replace(/&#x27;/g, \"'\");\n  }\n  function normDotDate(s) {\n    const str = String(s || \"\").trim();\n    if (/^\\d{4}\\.\\d{1,2}\\.\\d{1,2}$/.test(str)) return str.replace(/\\./g, \"-\");\n    return str;\n  }\n  function normSlashDate(s) {\n    const str = String(s || \"\").trim();\n    if (/^\\d{4}\\/\\d{1,2}\\/\\d{1,2}$/.test(str)) return str.replace(/\\//g, \"-\");\n    return str;\n  }\n  function lineLabelFromProducer(lp) {\n    let s = String(lp || \"\").trim();\n    if (s.includes(\";\")) s = s.slice(s.lastIndexOf(\";\") + 1).trim();\n    return s;\n  }\n  function lineBigCover(raw) {\n    let s = String(raw || \"\");\n    if (!s) return \"\";\n    s = s.replace(/^https?:\\/\\/resource-jp-linemusic\\.line-scdn\\.net\\//i, \"https://obs.line-scdn.net/\");\n    s = s.replace(/\\/(?:m\\d+x\\d+|small|large|preview|[fsm]\\d+x\\d+)$/i, \"\");\n    return s;\n  }\n  async function linemusic(query, env) {\n    const term = [query.artist, query.album].filter(Boolean).join(\" \");\n    if (!term) return { releases: [], total: 0, accuracy: \"exact\", absolute: false, next: false };\n    const LM_PAGE = 15;\n    const LM_WINDOW = 200;\n    const page = Math.max(1, parseInt(query.page, 10) || 1);\n    const start = (page - 1) * LM_PAGE;\n    const url = `https://music.line.me/api2/search/albums.v1?query=${encodeURIComponent(\n      term\n    )}&start=0&display=${LM_WINDOW}&sort=POPULAR`;\n    const data = await fetchJson(url, {\n      \"x-lang\": \"ja\",\n      \"x-requested-with\": \"XMLHttpRequest\",\n      referer: \"https://music.line.me/\"\n    });\n    const res = data && data.response && data.response.result || {};\n    const total = Number(res.albumTotalCount) || 0;\n    const seen =  new Set();\n    const uniq = [];\n    for (const a of res.albums || []) {\n      if (!a || !a.albumId || seen.has(a.albumId)) continue;\n      seen.add(a.albumId);\n      uniq.push(a);\n    }\n    const items = uniq.slice(start, start + LM_PAGE);\n    const results = items.map((a) => {\n      const img = String(a.imageUrl || \"\");\n      return {\n        smallCoverUrl: img,\n        bigCoverUrl: lineBigCover(img),\n        releaseInfo: {\n          title: a.albumTitle || \"\",\n          artist: (a.artists || []).map((x) => x && x.artistName).filter(Boolean).join(\", \"),\n          date: normDotDate(a.releaseDate),\n          tracks: typeof a.trackTotalCount === \"number\" ? a.trackTotalCount : null,\n          label: lineLabelFromProducer(a.producerLine),\n          url: a.albumId ? `https://music.line.me/webapp/album/${a.albumId}` : \"\"\n        }\n      };\n    }).filter((x) => x.bigCoverUrl);\n    return {\n      releases: results,\n      total: total || results.length,\n      accuracy: \"exact\",\n      absolute: true,\n      next: start + items.length < uniq.length\n    };\n  }\n  async function melonAlbumDetail(env, albumId) {\n    const key = `builtinsearch:melon:album:${albumId}`;\n    const cached = await kvDetailGet(env, key);\n    if (cached) return cached;\n    let detail = null;\n    try {\n      const html = await fetchText(`https://www.melon.com/album/detail.htm?albumId=${albumId}`, {\n        referer: \"https://www.melon.com/\"\n      });\n      let label = \"\";\n      let date = \"\";\n      const re = /<dt>([^<]*)<\\/dt>\\s*<dd>([\\s\\S]*?)<\\/dd>/g;\n      let m;\n      while (m = re.exec(html)) {\n        const k = m[1].trim();\n        const v = htmlText(m[2]);\n        if (k === \"\\uAE30\\uD68D\\uC0AC\") label = v;\n        else if (k === \"\\uBC1C\\uB9E4\\uC77C\") date = normDotDate(v);\n        else if (k === \"\\uBC1C\\uB9E4\\uC0AC\" && !label) label = v;\n      }\n      detail = { label, date };\n    } catch {\n    }\n    if (detail) await kvDetailPut(env, key, detail);\n    return detail;\n  }\n  async function melon(query, env) {\n    const term = [query.artist, query.album].filter(Boolean).join(\" \");\n    if (!term) return { releases: [], total: 0, accuracy: \"exact\", absolute: false, next: false };\n    const url = `https://www.melon.com/search/album/index.json?q=${encodeURIComponent(\n      term\n    )}&pageIndex=1&rowCount=21`;\n    const data = await fetchJson(url, { referer: \"https://www.melon.com/\" });\n    const all = data && data.albumList || [];\n    const total = Number(data && data.albumCount) || all.length;\n    const page = Math.max(1, parseInt(query.page, 10) || 1);\n    const start = (page - 1) * 15;\n    const items = all.slice(start, start + 15);\n    const results = await mapLimit(items, 4, async (a) => {\n      let detail = null;\n      try {\n        detail = await melonAlbumDetail(env, a.albumId);\n      } catch {\n      }\n      const imgPath = String(a.albumImgPath || \"\").split(\"?\")[0];\n      const small = imgPath.replace(/\\/melon\\/.*$/, \"\");\n      const big = small.replace(/_500\\.jpg$/, \"_org.jpg\");\n      return {\n        smallCoverUrl: small || null,\n        bigCoverUrl: big || null,\n        releaseInfo: {\n          title: a.albumName || \"\",\n          artist: joinNames(a.artistList) || htmlText(a.artistNameBasket || \"\"),\n          date: detail && detail.date || normDotDate(a.issueDate),\n          tracks: typeof a.totSongCnt === \"number\" ? a.totSongCnt : null,\n          label: detail && detail.label || \"\",\n          url: a.albumId ? `https://www.melon.com/album/detail.htm?albumId=${a.albumId}` : \"\"\n        }\n      };\n    });\n    return {\n      releases: results.filter((x) => x.bigCoverUrl),\n      total,\n      accuracy: \"exact\",\n      absolute: true,\n      next: start + items.length < all.length\n    };\n  }\n  async function netease(query, env) {\n    const term = [query.artist, query.album].filter(Boolean).join(\" \");\n    if (!term) return { releases: [], total: 0, accuracy: \"exact\", absolute: false, next: false };\n    const page = Math.max(1, parseInt(query.page, 10) || 1);\n    const offset = (page - 1) * 15;\n    const url = `https://music.163.com/api/search/get?type=10&s=${encodeURIComponent(\n      term\n    )}&offset=${offset}&limit=15`;\n    const data = await fetchJson(url, { referer: \"https://music.163.com/\" });\n    const res = data && data.result || {};\n    const total = Number(res.albumCount) || 0;\n    const seen =  new Set();\n    const uniq = [];\n    for (const a of res.albums || []) {\n      if (!a || !a.id || seen.has(String(a.id))) continue;\n      seen.add(String(a.id));\n      uniq.push(a);\n    }\n    const items = uniq.slice(0, 15);\n    const results = items.map((a) => {\n      let pic = String(a.picUrl || a.blurPicUrl || \"\").replace(/^http:/, \"https:\");\n      if (!pic) return null;\n      return {\n        smallCoverUrl: `${pic}?param=500y500`,\n        bigCoverUrl: pic,\n        releaseInfo: {\n          title: a.name || \"\",\n          artist: joinNames(a.artists) || (a.artist && a.artist.name || \"\"),\n          label: String(a.company || \"\"),\n          date: a.publishTime ? new Date(a.publishTime).toISOString().slice(0, 10) : \"\",\n          tracks: typeof a.size === \"number\" ? a.size : null,\n          url: a.id ? `https://music.163.com/album/${a.id}` : \"\"\n        }\n      };\n    }).filter((x) => x && x.bigCoverUrl);\n    return {\n      releases: results,\n      total: total || results.length,\n      accuracy: \"exact\",\n      absolute: true,\n      next: total > offset + 15\n    };\n  }\n  function parseOtotoyCards(html) {\n    const idxs = [];\n    const re = /<div class=\"find-candidates album detail\">/g;\n    let m;\n    while (m = re.exec(html)) idxs.push(m.index);\n    const out = [];\n    for (let i = 0; i < idxs.length; i++) {\n      const chunk = html.slice(idxs[i], idxs[i + 1] !== void 0 ? idxs[i + 1] : html.length);\n      const idM = chunk.match(/\\/_\\/default\\/p\\/(\\d+)/);\n      if (!idM) continue;\n      const id = idM[1];\n      const titleM = chunk.match(/<div class=\"album-name title\">\\s*<a[^>]*title=\"([^\"]*)\"/);\n      const title = titleM ? titleM[1].trim() : \"\";\n      const artStart = chunk.indexOf('class=\"album-name artist\"');\n      const artEnd = chunk.indexOf('<div class=\"album-info\"', artStart >= 0 ? artStart : chunk.length);\n      const artChunk = artStart >= 0 ? chunk.slice(artStart, artEnd >= 0 ? artEnd : artStart + 500) : chunk;\n      const kw = [];\n      let km;\n      const kwRe = /<span class=\"keyword\">([^<]*)<\\/span>/g;\n      while (km = kwRe.exec(artChunk)) kw.push(km[1]);\n      if (!kw.length) {\n        const am = artChunk.match(/<a[^>]*>([^<]*)<\\/a>/);\n        if (am) kw.push(am[1].trim());\n      }\n      const artist = [...new Set(kw)].join(\", \");\n      const dateM = chunk.match(/<span class=\"date\">([^<]*)<\\/span>/);\n      const date = dateM ? normSlashDate(dateM[1].trim()) : \"\";\n      const trM = chunk.match(/<li>全(\\d+)曲/);\n      const tracks = trM ? parseInt(trM[1], 10) || null : null;\n      const imgM = chunk.match(/class=\"disc-jacket\"[^>]*src=\"([^\"]+)\"/);\n      if (!imgM) continue;\n      const baseImg = imgM[1].replace(/\\.jpg$/, \"\");\n      const small = baseImg + \"_180.jpg\";\n      const big = baseImg + \"orig.jpg\";\n      out.push({\n        id,\n        title,\n        artist,\n        date,\n        tracks,\n        small,\n        big,\n        url: `https://ototoy.jp/_/default/p/${id}`\n      });\n    }\n    return out;\n  }\n  function parseOtotoyLinks(html) {\n    const re = /href=\"(?:https?:\\/\\/ototoy\\.jp)?\\/_\\/default\\/p\\/(\\d+)[^\"]*\"/g;\n    const order = [];\n    const firstAt = {};\n    let m;\n    while (m = re.exec(html)) {\n      if (firstAt[m[1]] === void 0) {\n        firstAt[m[1]] = m.index;\n        order.push(m[1]);\n      }\n    }\n    const out = [];\n    for (let i = 0; i < order.length; i++) {\n      const id = order[i];\n      const start = firstAt[id];\n      const end = i + 1 < order.length ? firstAt[order[i + 1]] : Math.min(html.length, start + 4000);\n      const chunk = html.slice(start, end);\n      const imgM = chunk.match(/<img[^>]+src=\"([^\"]*imgs\\.ototoy\\.jp\\/imgs\\/jacket\\/[^\"]+)\"/);\n      if (!imgM) continue;\n      const src = imgM[1].replace(/&amp;/g, \"&\");\n      const sized = /_\\d+\\.jpg(?:\\?.*)?$/.test(src);\n      const base = src.replace(/_\\d+\\.jpg(?:\\?.*)?$/, \"\");\n      const titleM = chunk.match(/<img[^>]+alt=\"([^\"]+)\"/) || chunk.match(/title=\"([^\"]+)\"/);\n      const artistM = chunk.match(/\\/_\\/default\\/a\\/\\d+[^>]*>([^<]+)</);\n      out.push({\n        id,\n        title: titleM ? decode(titleM[1]).trim() : \"\",\n        artist: artistM ? decode(artistM[1]).trim() : \"\",\n        date: \"\",\n        tracks: null,\n        small: sized ? base + \"_320.jpg\" : src,\n        big: sized ? base + \"_640.jpg\" : src,\n        url: `https://ototoy.jp/_/default/p/${id}`\n      });\n    }\n    return out;\n  }\n  async function ototoyAlbumDetail(env, id) {\n    const key = `builtinsearch:ototoy:album:${id}`;\n    const cached = await kvDetailGet(env, key);\n    if (cached) return cached;\n    let detail = null;\n    try {\n      const html = await fetchText(`https://ototoy.jp/_/default/p/${id}`, {\n        referer: \"https://ototoy.jp/\"\n      });\n      let label = \"\";\n      const lm = html.match(/<p class=\"label-name\">Label:\\s*<a[^>]*>([^<]*)<\\/a>/);\n      if (lm) label = lm[1].trim();\n      detail = { label };\n    } catch {\n    }\n    if (detail) await kvDetailPut(env, key, detail);\n    return detail;\n  }\n  async function ototoy(query, env) {\n    const term = [query.artist, query.album].filter(Boolean).join(\" \");\n    if (!term) {\n      return {\n        releases: [],\n        total: 0,\n        accuracy: \"exact\",\n        absolute: false,\n        next: false\n      };\n    }\n\n    const page = Math.max(1, parseInt(query.page, 10) || 1);\n    const q = encodeURIComponent(term);\n    const OTOTOY_PAGE_SIZE = 48;\n    const url = `https://ototoy.jp/find/fetch.php?q=${q}&page=${page}&type=album&limit=${OTOTOY_PAGE_SIZE}`;\n\n    const res = await fetch(url, {\n      headers: {\n        accept: \"*/*\",\n        \"x-requested-with\": \"XMLHttpRequest\",\n        referer: \"https://ototoy.jp/find/\"\n      },\n      credentials: \"omit\"\n    });\n\n    if (!res.ok) throw new Error(`HTTP ${res.status}`);\n\n    const body = await res.text();\n    const found = parseOtotoyCards(body);\n    const cards = found.length ? found : parseOtotoyLinks(body);\n\n    let total = 0;\n    let absolute = true;\n    const xh = res.headers.get(\"x-ototoy-search\");\n\n    if (xh) {\n      const m = xh.match(/^(\\d+)/);\n      if (m) total = parseInt(m[1], 10) || 0;\n    }\n\n    if (!total && cards.length) {\n      let maxPage = page;\n      for (const pm of body.matchAll(/title=\"page (\\d+)\"/g)) {\n        const n = parseInt(pm[1], 10) || 0;\n        if (n > maxPage) maxPage = n;\n      }\n\n      absolute = false;\n      total = maxPage > page\n        ? (maxPage - 1) * OTOTOY_PAGE_SIZE + 1\n        : (page - 1) * OTOTOY_PAGE_SIZE + cards.length;\n    }\n\n    const seen = new Set();\n    const uniq = [];\n\n    for (const c of cards) {\n      if (seen.has(c.id)) continue;\n      seen.add(c.id);\n      uniq.push(c);\n    }\n\n    const results = await mapLimit(uniq, 4, async (c, index) => {\n      let detail = null;\n\n      if (index < 15) {\n        try {\n          detail = await ototoyAlbumDetail(env, c.id);\n        } catch {\n        }\n      }\n\n      return {\n        smallCoverUrl: c.small,\n        bigCoverUrl: c.big,\n        releaseInfo: {\n          title: c.title,\n          artist: c.artist,\n          date: c.date,\n          tracks: c.tracks,\n          label: detail ? detail.label || \"\" : \"\",\n          url: c.url\n        }\n      };\n    });\n\n    return {\n      releases: results.filter((x) => x.bigCoverUrl),\n      total: total || results.length,\n      accuracy: \"exact\",\n      absolute,\n      next: total ? total > page * OTOTOY_PAGE_SIZE : uniq.length >= OTOTOY_PAGE_SIZE\n    };\n  }\n  function normThwikiDate(s) {\n    const str = String(s || \"\").trim();\n    let m = str.match(/^(\\d{4})[-/](\\d{1,2})[-/](\\d{1,2})/);\n    if (m) return `${m[1]}-${pad2(m[2])}-${pad2(m[3])}`;\n    m = str.match(/^(\\d{4})年(\\d{1,2})月(\\d{1,2})日$/);\n    if (m) return `${m[1]}-${pad2(m[2])}-${pad2(m[3])}`;\n    return str;\n  }\n  function pad2(n) {\n    return String(n).padStart(2, \"0\");\n  }\n  function parseThwikiAlbumPage(p) {\n    const wt = p.revisions && p.revisions[0] && p.revisions[0].slots && p.revisions[0].slots.main && p.revisions[0].slots.main.content || \"\";\n    if (!wt) return null;\n    if (!/\\{\\{(同人专辑信息|官方CD信息)/.test(wt)) return null;\n    let title = p.title || \"\";\n    const tm = wt.match(/\\|\\s*名称\\s*=\\s*([^\\n|]*)/);\n    if (tm && tm[1].trim()) title = tm[1].trim();\n    const labelM = wt.match(/\\|\\s*制作方\\s*=\\s*([^\\n|]*)/);\n    const dateM = wt.match(/\\|\\s*(?:首发日期|发行日期)\\s*=\\s*([^\\n|]*)/);\n    const catM = wt.match(/\\|\\s*编号\\s*=\\s*([^\\n|]*)/);\n    const trkM = wt.match(/\\|\\s*音轨数\\s*=\\s*([^\\n|]*)/);\n    let tracks = null;\n    if (trkM && trkM[1].trim()) {\n      tracks = parseInt(trkM[1], 10) || null;\n    } else {\n      tracks = (wt.match(/\\{\\{同人曲目信息/g) || []).length || null;\n    }\n    const small = p.thumbnail && p.thumbnail.source || \"\";\n    let big = p.original && p.original.source || \"\";\n    if (!big && small) {\n      big = small.replace(/\\/thumb\\//, \"/\").replace(/\\/\\d+px-[^/]+$/, \"\");\n    }\n    if (!big) big = small;\n    return {\n      title,\n      label: labelM ? labelM[1].trim().replace(/[，,。、]+$/, \"\") : \"\",\n      date: dateM ? normThwikiDate(dateM[1].trim()) : \"\",\n      catalog: catM ? catM[1].trim().replace(/[，,。、]+$/, \"\") : \"\",\n      tracks,\n      small,\n      big\n    };\n  }\n  async function thwiki(query, env) {\n    const term = [query.artist, query.album].filter(Boolean).join(\" \");\n    if (!term) return { releases: [], total: 0, accuracy: \"exact\", absolute: false, next: false };\n    const page = Math.max(1, parseInt(query.page, 10) || 1);\n    const TH_PAGE = 15;\n    const gsr = encodeURIComponent(`insource:\"\\u540C\\u4EBA\\u4E13\\u8F91\\u4FE1\\u606F\" ${term}`.trim());\n    const url = `https://thwiki.cc/api.php?action=query&format=json&formatversion=2&generator=search&gsrsearch=${gsr}&gsrlimit=${TH_PAGE}&gsroffset=${(page - 1) * TH_PAGE}&prop=revisions|pageimages&rvprop=content&rvslots=main&piprop=thumbnail|original&pithumbsize=1000`;\n    const data = await fetchJson(url);\n    const q = data && data.query || {};\n    const pages = Array.isArray(q.pages) ? q.pages : [];\n    const seen =  new Set();\n    const uniq = [];\n    for (const p of pages) {\n      if (!p || !p.title || seen.has(p.title)) continue;\n      seen.add(p.title);\n      uniq.push(p);\n    }\n    const items = uniq.slice(0, TH_PAGE);\n    const results = items.map((p) => {\n      const info = parseThwikiAlbumPage(p);\n      if (!info) return null;\n      return {\n        smallCoverUrl: info.small || null,\n        bigCoverUrl: info.big || null,\n        releaseInfo: {\n          title: info.title,\n          artist: \"\",\n          date: info.date,\n          tracks: info.tracks,\n          label: info.label,\n          catalog: info.catalog,\n          url: `https://thwiki.cc/${encodeURIComponent(info.title)}`\n        }\n      };\n    }).filter((x) => x && x.bigCoverUrl);\n    return {\n      releases: results,\n      total: results.length,\n      accuracy: \"exact\",\n      absolute: false,\n      next: items.length >= TH_PAGE\n    };\n  }\n  var UA2, PAGE_SIZE, AMAZON_API_KEY, AMAZON_SEARCH_DOC, TIDAL_CLIENT, TIDAL_SECRET, BEATPORT_CLIENT, BEATPORT_SECRET, DETAIL_TTL;\n  var init_fetchers = __esm({\n    \"src/builtinsearch/engine/fetchers.js\"() {\n      init_discogs();\n      UA2 = \"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36\";\n      PAGE_SIZE = 15;\n      AMAZON_API_KEY = \"amzn1.application.0358fbc02a0f449698f433a15e1f8712\";\n      AMAZON_SEARCH_DOC = `query SpecSearchPage(\n  $searchText: String!\n  $specifications: [SearchSpecification]\n  $searchScope: SearchScope\n) {\n  specificationSearch(\n    specificationSearchInput: {\n      searchText: $searchText\n      specifications: $specifications\n      searchScope: $searchScope\n    }\n  ) {\n    result {\n      label\n      edges {\n        node {\n          __typename\n          ... on Album {\n            id\n            title\n            releaseDate\n            trackCount\n            images { url width height imageType }\n            contributingArtists { edges { role node { name id } } }\n            url\n          }\n        }\n      }\n    }\n  }\n}`;\n      TIDAL_CLIENT = \"fX2JxdmntZWK0ixT\";\n      TIDAL_SECRET = \"1Nn9AfDAjxrgJFJbKNWLeAyKGVGmINuXPPLHVXAvxAg=\";\n      BEATPORT_CLIENT = \"2tiTbKxmQFwnbFjMONU4k7njMRZmV3ZMwRBndiZs\";\n      BEATPORT_SECRET = \"RDUJyAk4zFEGtQ8rsTmylDSfxmALRNBn3D1BsRr7MKi3oa1TL9Mq9QxqUPK7loiumXolEWbJcWa4IGAhtwnTz1cSXClGJ1tkkNCNWwRwjxIKTZJKOJxbwaNt0Rm3WG0v\";\n      DETAIL_TTL = 60 * 60 * 24 * 30;\n    }\n  });\n\n  function withTimeout(promise, ms, label) {\n    return new Promise((resolve, reject) => {\n      const timer = setTimeout(() => reject(new Error(`${label || \"source\"} timed out`)), ms);\n      promise.then(\n        (value) => {\n          clearTimeout(timer);\n          resolve(value);\n        },\n        (err) => {\n          clearTimeout(timer);\n          reject(err);\n        }\n      );\n    });\n  }\n  function baseKey(query) {\n    const base = [query.artist, query.album, query.barcode, query.catalog, query.toc].filter(Boolean).join(\"|\").toLowerCase();\n    return `${encodeURIComponent(base)}:${query.country}`;\n  }\n  function cacheKey(query) {\n    const sources = [...query.sources || []].sort().join(\",\");\n    const page = Math.max(1, parseInt(query.page, 10) || 1);\n    return `builtinsearch:q14:${baseKey(query)}:${encodeURIComponent(sources)}:p${page}`;\n  }\n  function cleanLabel(raw) {\n    let s = String(raw || \"\").replace(/\\s+/g, \" \").trim();\n    if (!s) return \"\";\n    s = s.replace(/[℗©ⓅⒸ]\\s*(?:\\d{4})?/g, \" \");\n    s = s.replace(/\\((?:p|c)\\)\\s*(?:\\d{4})?/gi, \" \");\n    s = s.replace(/\\s{2,}/g, \" \");\n    s = s.replace(/^[\\s\\-–—,;:/&]+/, \"\").replace(/[\\s\\-–—,;:/&]+$/, \"\");\n    return s.trim();\n  }\n  function normalizedReleaseInfo(info) {\n    if (!info || typeof info !== \"object\") return info;\n    const label = cleanLabel(info.label);\n    const { label: _raw, ...rest } = info;\n    return label ? { ...rest, label } : rest;\n  }\n  function sourceCountry(sourceId, selected) {\n    const meta = SOURCE_MAP[sourceId];\n    const countries = meta && Array.isArray(meta.countries) ? meta.countries : [];\n    if (countries.includes(\"xw\")) return \"xw\";\n    const sel = String(selected || \"us\").toLowerCase();\n    if (countries.includes(sel)) return sel;\n    if (countries.length === 1) return countries[0];\n    return null;\n  }\n  async function kvGet(env, key) {\n    try {\n      if (env.BUILTIN_KV) {\n        const hit = await env.BUILTIN_KV.get(key, \"json\");\n        if (hit) return hit;\n      }\n    } catch {\n    }\n    return null;\n  }\n  async function kvPut(env, ctx, key, value) {\n    try {\n      if (env.BUILTIN_KV) {\n        ctx.waitUntil(env.BUILTIN_KV.put(key, JSON.stringify(value), { expirationTtl: KV_TTL }));\n      }\n    } catch {\n    }\n  }\n  async function fetchSource(sourceId, query, env, ctx, perSourceBase, page) {\n    const sourceCacheKey = `builtinsearch:s14:${sourceId}:${perSourceBase}:c${String(query.country || \"us\").toLowerCase()}:p${page}`;\n    const cached = await kvGet(env, sourceCacheKey);\n    if (cached) return cached.map((line) => ({ ...line, cache: true }));\n    const lines = [];\n    try {\n      const fetcher = fetchers_exports[sourceId];\n      if (!fetcher) throw new Error(`no fetcher for ${sourceId}`);\n      const run = () => withTimeout(\n        Promise.resolve().then(() => fetcher(query, env)),\n        SOURCE_TIMEOUTS[sourceId] || SOURCE_TIMEOUT,\n        sourceId\n      );\n      let result;\n      try {\n        result = await run();\n      } catch (err) {\n        if (!/\\b404\\b/.test(String(err && err.message || err))) throw err;\n        await new Promise((r) => setTimeout(r, 500));\n        result = await run();\n      }\n      lines.push({\n        type: \"count\",\n        accuracy: result.accuracy || \"exact\",\n        absolute: !!result.absolute,\n        releaseCount: result.releases ? result.releases.length : 0,\n        releaseTotal: result.total != null ? result.total : result.releases ? result.releases.length : 0,\n        next: !!result.next,\n        page,\n        source: sourceId,\n        cache: false\n      });\n      for (const rel of result.releases || []) {\n        lines.push({\n          type: \"cover\",\n          smallCoverUrl: rel.smallCoverUrl,\n          bigCoverUrl: rel.bigCoverUrl,\n          releaseInfo: normalizedReleaseInfo(rel.releaseInfo),\n          source: sourceId,\n          cache: false\n        });\n      }\n      lines.push({ type: \"done\", success: true, source: sourceId, cache: false });\n    } catch (err) {\n      lines.push({\n        type: \"error\",\n        error: `${sourceId}: ${err && err.message ? err.message : err}`,\n        source: sourceId\n      });\n    }\n    if (!lines.some((line) => line.type === \"error\")) {\n      await kvPut(env, ctx, sourceCacheKey, lines);\n    }\n    return lines;\n  }\n  async function* search(query, env, ctx) {\n    const key = cacheKey(query);\n    const perSourceBase = baseKey(query);\n    const cached = await kvGet(env, key);\n    if (cached && cached.results) {\n      for (const line of cached.results) yield JSON.stringify({ ...line, cache: true });\n      return;\n    }\n    const activeSources = [...new Set((query.sources || []).filter((id) => SOURCE_MAP[id]))];\n    if (!activeSources.length) return;\n    if (activeSources.length > MAX_SOURCES) {\n      yield JSON.stringify({\n        type: \"error\",\n        error: `No more than ${MAX_SOURCES} sources can be active at once`\n      });\n      return;\n    }\n    const page = Math.max(1, parseInt(query.page, 10) || 1);\n    const collected = [];\n    const sourceLines = activeSources.map((sourceId) => ({\n      type: \"source\",\n      source: sourceId,\n      country: sourceCountry(sourceId, query.country),\n      cache: false\n    }));\n    for (const line of sourceLines) {\n      collected.push(line);\n      yield JSON.stringify(line);\n    }\n    const perSource = await Promise.all(\n      activeSources.map((sourceId) => fetchSource(sourceId, query, env, ctx, perSourceBase, page))\n    );\n    let failed = false;\n    for (const lines of perSource) {\n      for (const line of lines) {\n        if (line.type === \"error\") failed = true;\n        collected.push(line);\n        yield JSON.stringify(line);\n      }\n    }\n    if (failed) return;\n    const queryTtl = KV_TTL;\n    try {\n      if (env.BUILTIN_KV) {\n        await env.BUILTIN_KV.put(key, JSON.stringify({ results: collected }), { expirationTtl: queryTtl });\n      }\n    } catch {\n    }\n  }\n  var KV_TTL, MAX_SOURCES, SOURCE_TIMEOUT, SOURCE_TIMEOUTS;\n  var init_search = __esm({\n    \"src/builtinsearch/engine/search.js\"() {\n      init_sources();\n      init_fetchers();\n      KV_TTL = 60 * 60 * 24;\n      MAX_SOURCES = 9;\n      SOURCE_TIMEOUT = 12e3;\n      SOURCE_TIMEOUTS = { musicbrainz: 7e3 };\n    }\n  });\n\n  var require_bundle_entry = __commonJS({\n    \"src/builtinsearch/bundle-entry.js\"() {\n      init_sources();\n      init_fetchers();\n      init_discogs();\n      init_search();\n      var KV_PREFIX = \"builtinsearch:addon:\";\n      var KV_SOFT_LIMIT = 3e6;\n      var KV_TARGET = 2.2e6;\n      function kvHeader(raw) {\n        if (typeof raw !== \"string\" || !raw.startsWith(\"LS1|\")) return null;\n        const p1 = raw.indexOf(\"|\", 4);\n        const p2 = p1 < 0 ? -1 : raw.indexOf(\"|\", p1 + 1);\n        if (p2 < 0) return null;\n        return { t: Number(raw.slice(4, p1)) || 0, x: Number(raw.slice(p1 + 1, p2)) || 0, v: p2 + 1 };\n      }\n      function kvScan() {\n        const out = [];\n        for (let i = 0; i < localStorage.length; i++) {\n          const k = localStorage.key(i);\n          if (!k || !k.startsWith(KV_PREFIX)) continue;\n          const raw = localStorage.getItem(k);\n          const h = kvHeader(raw);\n          out.push({ key: k, t: h ? h.t : 0, x: h ? h.x : 1, size: k.length + (raw ? raw.length : 0) });\n        }\n        return out;\n      }\n      function kvEvict(targetSize, dropFraction) {\n        try {\n          const now = Date.now();\n          let entries = kvScan();\n          let total = 0;\n          for (const e of entries) total += e.size;\n          for (const e of entries) {\n            if (e.x && e.x <= now) {\n              localStorage.removeItem(e.key);\n              total -= e.size;\n            }\n          }\n          entries = entries.filter((e) => !(e.x && e.x <= now)).sort((a, b) => a.t - b.t);\n          let drop = dropFraction ? Math.max(1, Math.ceil(entries.length * dropFraction)) : 0;\n          for (const e of entries) {\n            if (!(drop > 0 || total > targetSize)) break;\n            localStorage.removeItem(e.key);\n            total -= e.size;\n            drop--;\n          }\n        } catch {\n        }\n      }\n      var kv = {\n        async get(key, type) {\n          try {\n            const raw = localStorage.getItem(KV_PREFIX + key);\n            if (raw === null) return null;\n            const h = kvHeader(raw);\n            if (!h) {\n              localStorage.removeItem(KV_PREFIX + key);\n              return null;\n            }\n            if (h.x && h.x <= Date.now()) {\n              localStorage.removeItem(KV_PREFIX + key);\n              return null;\n            }\n            const val = raw.slice(h.v);\n            return type === \"json\" ? JSON.parse(val) : val;\n          } catch {\n            return null;\n          }\n        },\n        async put(key, value, opts) {\n          const ttl = opts && Number(opts.expirationTtl) > 0 ? Number(opts.expirationTtl) : 0;\n          const now = Date.now();\n          const raw = `LS1|${now}|${ttl ? now + ttl * 1e3 : 0}|${typeof value === \"string\" ? value : JSON.stringify(value)}`;\n          for (let attempt = 0; attempt < 4; attempt++) {\n            try {\n              localStorage.setItem(KV_PREFIX + key, raw);\n              let total = 0;\n              for (const e of kvScan()) total += e.size;\n              if (total > KV_SOFT_LIMIT) kvEvict(KV_TARGET, 0);\n              return;\n            } catch {\n              kvEvict(0, attempt === 0 ? 0 : 0.25 * attempt);\n            }\n          }\n        },\n        async delete(key) {\n          try {\n            localStorage.removeItem(KV_PREFIX + key);\n          } catch {\n          }\n        }\n      };\n      var ctx = {\n        waitUntil: () => {\n        }\n      };\n      var env = {\n        BUILTIN_KV: kv,\n        SPOTIFY_CLIENT_ID: void 0,\n        SPOTIFY_CLIENT_SECRET: void 0,\n        QOBUZ_APP_ID: void 0,\n        QOBUZ_USER_TOKEN: void 0,\n        LASTFM_API_KEY: void 0,\n        DISCOGS_TOKEN: void 0\n      };\n      function probeImage(url) {\n        return new Promise((resolve) => {\n          try {\n            const u = new URL(url);\n            if (u.protocol !== \"https:\") {\n              resolve(null);\n              return;\n            }\n          } catch {\n            resolve(null);\n            return;\n          }\n          const img = new Image();\n          img.onload = () => resolve({\n            width: img.naturalWidth,\n            height: img.naturalHeight,\n            size: 0,\n            format: \"jpg\"\n          });\n          img.onerror = () => resolve(null);\n          img.src = url;\n        });\n      }\n      var suggestCache =  new Map();\n      function plainName(name) {\n        return String(name || \"\").replace(/\\s*\\(\\d+\\)\\s*$/, \"\").trim();\n      }\n      async function suggestDiscogs(target, query, signal) {\n        const type = target === \"artist\" ? \"ARTIST\" : \"RELEASE\";\n        const res = await fetch(\n          `https://www.discogs.com/service/search-component/public/api/autocomplete?search_type=${type}&search=${encodeURIComponent(query)}`,\n          { signal }\n        );\n        if (!res.ok) return [];\n        const json = await res.json();\n        const list = Array.isArray(json && json.autocomplete) ? json.autocomplete : [];\n        const results = [];\n        const seen =  new Set();\n        for (const item of list) {\n          if (!item) continue;\n          const credited = [...new Set((item.primaryArtists || []).map((a) => plainName(a && a.artist && a.artist.name)).filter(Boolean))].join(\", \");\n          let artist = \"\";\n          let album = \"\";\n          if (target === \"artist\") {\n            if (credited) continue;\n            artist = plainName(item.name || item.title || item.artist && item.artist.name || \"\");\n          } else {\n            artist = credited;\n            album = item.title || \"\";\n            if (!album) continue;\n          }\n          if (!artist && !album) continue;\n          const key = `${artist.toLowerCase()}\\0${album.toLowerCase()}`;\n          if (seen.has(key)) continue;\n          seen.add(key);\n          results.push({ artist, album, thumbnailUrl: \"\" });\n        }\n        return results.slice(0, 8);\n      }\n      async function suggestMusicBrainz(target, query, country) {\n        const results = [];\n        const seen =  new Set();\n        const add = (artist, album, thumb) => {\n          const key = target === \"artist\" ? (artist || \"\").toLowerCase() : `${(artist || \"\").toLowerCase()}\\0${(album || \"\").toLowerCase()}`;\n          if (seen.has(key)) return;\n          seen.add(key);\n          results.push({ artist: artist || \"\", album: album || \"\", thumbnailUrl: thumb || \"\" });\n        };\n        try {\n          const mbTarget = target === \"artist\" ? \"artist\" : \"release-group\";\n          const mbUrl = `https://musicbrainz.org/ws/2/${mbTarget}/?query=${encodeURIComponent(query)}&fmt=json&limit=10`;\n          const viaBg = await mbViaBackground(mbUrl, true);\n          let mb = null;\n          if (viaBg) {\n            if (viaBg.ok) mb = viaBg.data;\n          } else {\n            const mbClock = globalThis.__lsMb || (globalThis.__lsMb = { next: 0 });\n            if (Date.now() < mbClock.next) return [];\n            mbClock.next = Date.now() + 1200;\n            const mbRes = await fetch(mbUrl, { headers: { accept: \"application/json\" } });\n            if (mbRes.ok) mb = await mbRes.json();\n          }\n          if (mb) {\n            const items = mbTarget === \"artist\" ? mb.artists || [] : mb[\"release-groups\"] || [];\n            for (const it of items) {\n              const artist = target === \"artist\" ? it.name : (it[\"artist-credit\"] || []).map((a) => a.name || a.artist?.name).join(\", \") || \"\";\n              const album = target === \"artist\" ? \"\" : it.title;\n              add(artist, album, \"\");\n            }\n          }\n        } catch {\n        }\n        return results.slice(0, 8);\n      }\n      var BuiltinSearchEngine = {\n        version: \"rebuild-1.0.0-builtin\",\n        kv,\n        async info() {\n          return {\n            name: \"Built-in search\",\n            version: this.version,\n            sources: SOURCES,\n            defaultSources: DEFAULT_SOURCES,\n            maxSources: 9,\n            maxPage: 20,\n            maximumPage: 20,\n            countries: [\n              \"xw\",\n              \"au\",\n              \"br\",\n              \"ca\",\n              \"cn\",\n              \"fr\",\n              \"de\",\n              \"in\",\n              \"it\",\n              \"jp\",\n              \"kr\",\n              \"es\",\n              \"tw\",\n              \"gb\",\n              \"us\"\n            ],\n            turnstile: false,\n            discogsOauth: false,\n            discogs: { connected: false },\n            configured: {\n              itunes: true,\n              deezer: true,\n              musicbrainz: true,\n              bandcamp: true,\n              discogs: true,\n              spotify: false,\n              qobuz: true,\n              lastfm: false,\n              soundcloud: true,\n              tidal: true,\n              beatport: true,\n              booth: true,\n              bugs: true,\n              flo: true,\n              gaana: true,\n              kugou: true,\n              linemusic: true,\n              melon: true,\n              netease: true,\n              ototoy: true,\n              thwiki: true,\n              amazon: true\n            }\n          };\n        },\n        async search(query) {\n          const lines = [];\n          try {\n            for await (const line of search(query, env, ctx)) {\n              lines.push(JSON.parse(line));\n            }\n          } catch (err) {\n            lines.push({\n              type: \"error\",\n              error: String(err && err.message ? err.message : err)\n            });\n          }\n          return lines;\n        },\n        async probe(url) {\n          const info = await probeImage(url);\n          return { status: info ? 200 : 0, info };\n        },\n        async discogsSearch(q, type, page, perPage) {\n          if (!q || page > 1) return { results: [], total: 0, next: false };\n          const searchType = type === \"artist\" ? \"ARTIST\" : \"RELEASE\";\n          const cacheKey = `builtinsearch:discogs:ac:${searchType}:${String(q).trim().toLowerCase()}`;\n          const cached = await kv.get(cacheKey, \"json\");\n          if (cached && Array.isArray(cached.results)) {\n            for (const [thumb, link] of cached.links || []) this.discogsReleaseByImage[thumb] = link;\n            return { results: cached.results, total: cached.results.length, next: false };\n          }\n          const links = [];\n          const acUrl = `https://www.discogs.com/service/search-component/public/api/autocomplete?search_type=${searchType}&search=${encodeURIComponent(q)}`;\n          let res = await fetch(acUrl);\n          if (res.status === 404) {\n            await new Promise((r) => setTimeout(r, 500));\n            res = await fetch(acUrl);\n          }\n          if (!res.ok) throw new Error(`HTTP ${res.status}`);\n          const json = await res.json();\n          const list = Array.isArray(json && json.autocomplete) ? json.autocomplete : [];\n          const results = [];\n          for (const album of list) {\n            const edges = album && album.images && album.images.edges;\n            const thumb = edges && edges[0] && edges[0].node && edges[0].node.thumbnail && edges[0].node.thumbnail.sourceUrl;\n            if (!thumb) continue;\n            const artists = (album.primaryArtists || []).map((a) => a && a.artist && a.artist.name).filter(Boolean).join(\", \");\n            const formats = (album.formats || []).map((f) => f && f.name).filter(Boolean).join(\", \");\n            const url = album.siteUrl ? `https://www.discogs.com${album.siteUrl}` : \"\";\n            if (url) {\n              this.discogsReleaseByImage[thumb] = url;\n              links.push([thumb, url]);\n            }\n            results.push({\n              smallCoverUrl: thumb,\n              bigCoverUrl: thumb,\n              releaseInfo: {\n                title: album.title || \"\",\n                artist: artists,\n                date: album.released ? String(album.released) : \"\",\n                label: [album.country, formats].filter(Boolean).join(\" \\u2022 \"),\n                catalog: \"\",\n                url\n              }\n            });\n          }\n          if (results.length) await kv.put(cacheKey, { results, links }, { expirationTtl: 60 * 60 * 24 });\n          return { results, total: results.length, next: false };\n        },\n        discogsReleaseByImage: {},\n        async discogsFullImage(imageUrl) {\n          const releaseUrl = this.discogsReleaseByImage[imageUrl];\n          if (!releaseUrl) return imageUrl;\n          try {\n            const res = await fetch(releaseUrl);\n            if (!res.ok) return imageUrl;\n            const html = await res.text();\n            const m = html.match(/<meta[^>]*property=[\"']og:image[\"'][^>]*content=[\"']([^\"']+)[\"'][^>]*>/i);\n            return m && /^https:\\/\\//.test(m[1]) ? m[1] : imageUrl;\n          } catch (e) {\n            return imageUrl;\n          }\n        },\n        async suggest(target, query, country, signal) {\n          if (!query || query.length < 2) return [];\n          const key = `${target}\\0${String(query).trim().toLowerCase()}`;\n          const hit = suggestCache.get(key);\n          if (hit && Date.now() - hit.t < 10 * 60 * 1e3) return hit.v;\n          let out = [];\n          try {\n            out = await suggestDiscogs(target, query, signal);\n          } catch (err) {\n            if (err && err.name === \"AbortError\") throw err;\n          }\n          if (signal && signal.aborted) throw new DOMException(\"Aborted\", \"AbortError\");\n          if (!out.length) out = await suggestMusicBrainz(target, query, country);\n          if (out.length) {\n            if (suggestCache.size >= 100) suggestCache.delete(suggestCache.keys().next().value);\n            suggestCache.set(key, { t: Date.now(), v: out });\n          }\n          return out;\n        }\n      };\n      window.BuiltinSearchEngine = BuiltinSearchEngine;\n    }\n  });\n  return require_bundle_entry();\n})();\n\n</script>\n<script>\n(function () {\n  if (window.__covApiShimInstalled) return;\n  window.__covApiShimInstalled = true;\n\n  const originalFetch = window.fetch;\n\n  function isApiUrl(url) {\n    try {\n      const u = typeof url === \"string\" ? new URL(url, \"https://builtinsearch.invalid/\") : url;\n      return u.pathname.startsWith(\"/api/\");\n    } catch {\n      return false;\n    }\n  }\n\n  async function ndjsonResponse(lines) {\n    const encoder = new TextEncoder();\n    const stream = new ReadableStream({\n      start(controller) {\n        try {\n          for (const line of lines) {\n            controller.enqueue(encoder.encode(JSON.stringify(line) + \"\\n\"));\n          }\n        } catch (err) {\n          controller.enqueue(\n            encoder.encode(JSON.stringify({ type: \"error\", error: String(err) }) + \"\\n\")\n          );\n        } finally {\n          controller.close();\n        }\n      },\n    });\n    return new Response(stream, {\n      status: 200,\n      headers: {\n        \"content-type\": \"application/x-ndjson; charset=utf-8\",\n        \"cache-control\": \"no-store\",\n        \"access-control-allow-origin\": \"*\",\n      },\n    });\n  }\n\n  window.fetch = async function (url, init) {\n    if (!isApiUrl(url)) {\n      return originalFetch(url, init);\n    }\n\n    const u = typeof url === \"string\" ? new URL(url, \"https://builtinsearch.invalid/\") : url;\n    const pathname = u.pathname;\n    const initOpts = init || {};\n    const engine = window.BuiltinSearchEngine;\n\n    if (!engine) {\n      return new Response(JSON.stringify({ error: \"built-in search engine not loaded\" }), {\n        status: 500,\n        headers: { \"content-type\": \"application/json\" },\n      });\n    }\n\n    if (pathname === \"/api/info\") {\n      try {\n        const info = await engine.info();\n        return new Response(JSON.stringify(info), {\n          status: 200,\n          headers: { \"content-type\": \"application/json\" },\n        });\n      } catch (err) {\n        return new Response(JSON.stringify({ error: String(err) }), {\n          status: 500,\n          headers: { \"content-type\": \"application/json\" },\n        });\n      }\n    }\n\n    if (pathname === \"/api/search\") {\n      let body;\n      try {\n        body =\n          initOpts.method !== \"GET\"\n            ? JSON.parse(typeof initOpts.body === \"string\" ? initOpts.body : \"{}\")\n            : {};\n      } catch {\n        body = {};\n      }\n      try {\n        const lines = await engine.search(body);\n        return ndjsonResponse(lines);\n      } catch (err) {\n        return ndjsonResponse([{ type: \"error\", error: String(err) }]);\n      }\n    }\n\n    if (pathname === \"/api/probe\") {\n      const target = u.searchParams.get(\"target\") || \"\";\n      try {\n        const result = await engine.probe(target);\n        return new Response(\n          JSON.stringify({ status: result.status, info: result.info }),\n          { status: 200, headers: { \"content-type\": \"application/json\" } }\n        );\n      } catch (err) {\n        return new Response(\n          JSON.stringify({ status: 0, info: null }),\n          { status: 200, headers: { \"content-type\": \"application/json\" } }\n        );\n      }\n    }\n\n    if (pathname === \"/api/discogs/search\") {\n      const q = u.searchParams.get(\"q\") || \"\";\n      const type = (u.searchParams.get(\"type\") || \"release\") === \"artist\" ? \"artist\" : \"release\";\n      const page = Math.max(1, parseInt(u.searchParams.get(\"page\") || \"1\", 10) || 1);\n      const perPage = Math.min(100, Math.max(1, parseInt(u.searchParams.get(\"per_page\") || \"15\", 10) || 15));\n      try {\n        const data = await engine.discogsSearch(q, type, page, perPage);\n        return new Response(JSON.stringify(data), {\n          status: 200,\n          headers: { \"content-type\": \"application/json\" },\n        });\n      } catch (err) {\n        return new Response(\n          JSON.stringify({ results: [], total: 0, next: false, error: String(err) }),\n          { status: 200, headers: { \"content-type\": \"application/json\" } }\n        );\n      }\n    }\n\n    if (pathname === \"/api/suggest\") {\n      const target = u.searchParams.get(\"target\") || \"artist\";\n      const query = u.searchParams.get(\"query\") || \"\";\n      const country = u.searchParams.get(\"country\") || \"us\";\n      try {\n        const results = await engine.suggest(target, query, country, init && init.signal);\n        return new Response(JSON.stringify({ results }), {\n          status: 200,\n          headers: { \"content-type\": \"application/json\" },\n        });\n      } catch (err) {\n        return new Response(JSON.stringify({ results: [], error: String(err) }), {\n          status: 200,\n          headers: { \"content-type\": \"application/json\" },\n        });\n      }\n    }\n\n    return originalFetch(url, init);\n  };\n})();\n\n(function () {\n  const engine = window.BuiltinSearchEngine;\n  if (!engine || engine.__builtinProbeInstalled) return;\n  engine.__builtinProbeInstalled = true;\n\n  const FORMAT_BY_MIME = {\n    \"image/jpeg\": \"jpg\",\n    \"image/jpg\": \"jpg\",\n    \"image/pjpeg\": \"jpg\",\n    \"image/png\": \"png\",\n    \"image/apng\": \"apng\",\n    \"image/webp\": \"webp\",\n    \"image/gif\": \"gif\",\n    \"image/avif\": \"avif\",\n    \"image/bmp\": \"bmp\",\n    \"image/tiff\": \"tiff\",\n    \"image/svg+xml\": \"svg\",\n  };\n\n  function sniffFormat(bytes) {\n    if (!bytes || bytes.length < 4) return \"\";\n    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return \"png\";\n    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return \"jpg\";\n    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return \"gif\";\n    if (bytes[0] === 0x42 && bytes[1] === 0x4d) return \"bmp\";\n    if (bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a) return \"tiff\";\n    if (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00) return \"tiff\";\n    if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) {\n      const tag = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);\n      if (tag === \"WEBP\") return \"webp\";\n      if (tag === \"AVIF\") return \"avif\";\n    }\n    return \"\";\n  }\n\n  function formatFromType(type) {\n    if (!type) return \"\";\n    const mime = String(type).split(\";\")[0].trim().toLowerCase();\n    return FORMAT_BY_MIME[mime] || (mime.startsWith(\"image/\") ? mime.slice(6) : \"\");\n  }\n\n  function parseImageDims(b) {\n    if (!b || b.length < 2) return null;\n    if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {\n      const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);\n      return { format: \"png\", width: dv.getUint32(16), height: dv.getUint32(20) };\n    }\n    if (b.length > 10 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) {\n      const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);\n      return { format: \"gif\", width: dv.getUint16(6, true), height: dv.getUint16(8, true) };\n    }\n    if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {\n      let i = 2;\n      while (i + 9 < b.length) {\n        if (b[i] !== 0xff) { i++; continue; }\n        const marker = b[i + 1];\n        if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {\n          i += 2;\n          continue;\n        }\n        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {\n          const height = (b[i + 5] << 8) | b[i + 6];\n          const width = (b[i + 7] << 8) | b[i + 8];\n          return { format: \"jpg\", width, height };\n        }\n        const len = (b[i + 2] << 8) | b[i + 3];\n        if (len < 2) break;\n        i += 2 + len;\n      }\n      return null;\n    }\n    if (\n      b.length > 30 &&\n      b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&\n      b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50\n    ) {\n      const fourcc = String.fromCharCode(b[12], b[13], b[14], b[15]);\n      if (fourcc === \"VP8 \") {\n        const width = (b[26] | (b[27] << 8)) & 0x3fff;\n        const height = (b[28] | (b[29] << 8)) & 0x3fff;\n        return { format: \"webp\", width, height };\n      }\n      if (fourcc === \"VP8L\") {\n        const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);\n        const width = (bits & 0x3fff) + 1;\n        const height = ((bits >> 14) & 0x3fff) + 1;\n        return { format: \"webp\", width, height };\n      }\n      if (fourcc === \"VP8X\") {\n        const width = 1 + (b[24] | (b[25] << 8) | (b[26] << 16));\n        const height = 1 + (b[27] | (b[28] << 8) | (b[29] << 16));\n        return { format: \"webp\", width, height };\n      }\n      return null;\n    }\n    if (b.length > 26 && b[0] === 0x42 && b[1] === 0x4d) {\n      const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);\n      return { format: \"bmp\", width: dv.getInt32(18, true), height: Math.abs(dv.getInt32(22, true)) };\n    }\n    return null;\n  }\n\n  const DIM_CAP = 65536;\n  async function readImageMeta(url) {\n    const meta = { width: 0, height: 0, size: 0, format: \"\" };\n    try {\n      const res = await fetch(url, {\n        headers: { Range: \"bytes=0-\" + (DIM_CAP - 1) },\n        cache: \"no-store\",\n      });\n      if (res && (res.ok || res.status === 206)) {\n        meta.format = formatFromType(res.headers.get(\"content-type\"));\n        const range = res.headers.get(\"content-range\") || \"\";\n        const total = parseInt((range.split(\"/\")[1] || \"\").trim(), 10);\n        if (total > 0) meta.size = total;\n        else meta.size = parseInt(res.headers.get(\"content-length\") || \"0\", 10) || 0;\n        let buf;\n        if (res.body && res.body.getReader) {\n          const reader = res.body.getReader();\n          const chunks = [];\n          let read = 0;\n          while (read < DIM_CAP) {\n            const { value, done } = await reader.read();\n            if (done) break;\n            if (value) { chunks.push(value); read += value.length; }\n          }\n          try { await reader.cancel(); } catch (e) {}\n          buf = new Uint8Array(read);\n          let off = 0;\n          for (const chunk of chunks) {\n            const take = Math.min(chunk.length, read - off);\n            buf.set(chunk.subarray(0, take), off);\n            off += take;\n            if (off >= read) break;\n          }\n        } else {\n          buf = new Uint8Array(await res.arrayBuffer());\n        }\n        const dims = parseImageDims(buf);\n        if (dims) {\n          meta.width = dims.width;\n          meta.height = dims.height;\n          meta.format = meta.format || dims.format;\n        }\n        if (!meta.format) meta.format = sniffFormat(buf);\n        if (meta.width || meta.size) return meta;\n      }\n    } catch (e) {}\n    try {\n      const head = await readMeta(url);\n      meta.size = meta.size || head.size;\n      meta.format = meta.format || head.format;\n    } catch (e) {}\n    return meta;\n  }\n\n  const discogsReleaseCache = new Map();\n\n  function discogsReleaseUrlFor(imageUrl) {\n    if (!imageUrl) return \"\";\n    const map = engine.discogsReleaseByImage || {};\n    return map[imageUrl] || \"\";\n  }\n\n  async function discogsPageMeta(releaseUrl) {\n    const res = await fetch(releaseUrl, { credentials: \"include\", cache: \"no-store\" });\n    if (!res.ok) return null;\n    const html = await res.text();\n    const og = html.match(\n      /<meta[^>]*property=[\"']og:image[\"'][^>]*content=[\"']([^\"']+)[\"']/i\n    );\n    const meta = { image: og && /^https:\\/\\//.test(og[1]) ? og[1] : \"\" };\n\n    const ld = html.match(\n      /<script[^>]*id=[\"']release_schema[\"'][^>]*>([\\s\\S]*?)<\\/script>/i\n    );\n    if (ld) {\n      try {\n        const data = JSON.parse(ld[1]);\n        const labels = data.recordLabel\n          ? Array.isArray(data.recordLabel)\n            ? data.recordLabel\n            : [data.recordLabel]\n          : [];\n        meta.label = labels.map((l) => l && l.name).filter(Boolean).join(\", \");\n        meta.catalog = data.catalogNumber ? String(data.catalogNumber) : \"\";\n      } catch (e) {}\n    }\n\n    const decoded = html.replace(/\\\\\"/g, '\"');\n    const ids = new Set();\n    const re = /\"__ref\":\"Track:\\{\"id\":\"([^\"]+)\"/g;\n    let m;\n    while ((m = re.exec(decoded))) ids.add(m[1]);\n    if (ids.size) meta.tracks = ids.size;\n\n    return meta;\n  }\n\n  let discogsActive = 0;\n  const discogsQueue = [];\n  function acquireDiscogsSlot() {\n    if (discogsActive < 4) {\n      discogsActive++;\n      return Promise.resolve();\n    }\n    return new Promise((resolve) => discogsQueue.push(resolve));\n  }\n  function releaseDiscogsSlot() {\n    const next = discogsQueue.shift();\n    if (next) next();\n    else discogsActive--;\n  }\n\n  function discogsMeta(releaseUrl) {\n    if (!releaseUrl) return Promise.resolve(null);\n    if (!discogsReleaseCache.has(releaseUrl)) {\n      const pending = (async () => {\n        await acquireDiscogsSlot();\n        try {\n          const page = await discogsPageMeta(releaseUrl);\n          return page;\n        } catch (e) {\n          return null;\n        } finally {\n          releaseDiscogsSlot();\n        }\n      })();\n      discogsReleaseCache.set(releaseUrl, pending);\n    }\n    return discogsReleaseCache.get(releaseUrl);\n  }\n\n  async function readMeta(url) {\n    const meta = { size: 0, format: \"\" };\n    try {\n      const res = await fetch(url, { method: \"HEAD\", cache: \"no-store\" });\n      if (res && res.ok) {\n        meta.format = formatFromType(res.headers.get(\"content-type\"));\n        const len = parseInt(res.headers.get(\"content-length\") || \"0\", 10);\n        if (len > 0) meta.size = len;\n        if (meta.size) return meta;\n      }\n    } catch (e) {}\n    try {\n      const res = await fetch(url, {\n        headers: { Range: \"bytes=0-2047\" },\n        cache: \"no-store\",\n      });\n      if (res && res.ok) {\n        meta.format = meta.format || formatFromType(res.headers.get(\"content-type\"));\n        const range = res.headers.get(\"content-range\") || \"\";\n        const total = parseInt((range.split(\"/\")[1] || \"\").trim(), 10);\n        if (total > 0) meta.size = total;\n        const buf = new Uint8Array(await res.arrayBuffer());\n        if (!meta.format) meta.format = sniffFormat(buf);\n        if (!meta.size && !range) meta.size = buf.byteLength;\n      }\n    } catch (e) {}\n    return meta;\n  }\n\n  function loadImageDims(url) {\n    return new Promise((resolve) => {\n      const img = new Image();\n      img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });\n      img.onerror = () => resolve(null);\n      img.src = url;\n    });\n  }\n\n  async function probeFull(target) {\n    let url = target;\n    let release = null;\n    const releaseUrl = discogsReleaseUrlFor(target);\n    if (releaseUrl) {\n      try {\n        release = await discogsMeta(releaseUrl);\n      } catch (e) {}\n      if (release && release.image) url = release.image;\n    }\n\n    const meta = await readImageMeta(url);\n    let dims = meta.width && meta.height ? { width: meta.width, height: meta.height } : null;\n    if (!dims) dims = await loadImageDims(url);\n    if (!dims && url !== target) dims = await loadImageDims(target);\n    if (!dims && !meta.size && !release) return null;\n\n    const info = {\n      width: dims ? dims.width : 0,\n      height: dims ? dims.height : 0,\n      size: meta.size || 0,\n      format: meta.format || \"\",\n      url,\n    };\n    if (release) {\n      if (release.label) info.label = release.label;\n      if (release.catalog) info.catalog = release.catalog;\n      if (release.tracks) info.tracks = release.tracks;\n    }\n    return info;\n  }\n\n  engine.probe = async function (url) {\n    const info = await probeFull(url || \"\");\n    return { status: info ? 200 : 0, info };\n  };\n\n  function parseCount(value) {\n    return parseInt(String(value || \"\").replace(/[,\\s]/g, \"\"), 10) || 0;\n  }\n\n  function decodeEntities(s) {\n    return String(s || \"\")\n      .replace(/&amp;/g, \"&\")\n      .replace(/&quot;/g, '\"')\n      .replace(/&#39;/g, \"'\")\n      .replace(/&lt;/g, \"<\")\n      .replace(/&gt;/g, \">\");\n  }\n\n  async function scrapeDiscogs(q, type, page, perPage) {\n    const url =\n      \"https://www.discogs.com/search/?q=\" +\n      encodeURIComponent(q) +\n      \"&type=\" +\n      encodeURIComponent(type) +\n      \"&page=\" +\n      page +\n      \"&limit=\" +\n      perPage;\n    const res = await fetch(url, { credentials: \"include\", cache: \"no-store\" });\n    if (!res.ok) throw new Error(\"HTTP \" + res.status);\n    const raw = await res.text();\n    const html = raw.replace(/\\s+/g, \" \");\n    const blocks = html.split('<div role=\"listitem\"').slice(1);\n    const candidates = [];\n    const seen = new Set();\n    const skippedWhy = {};\n    const skip = (reason) => { skippedWhy[reason] = (skippedWhy[reason] || 0) + 1; };\n    for (const block of blocks) {\n      const link = block.match(/href=\"(\\/release\\/\\d+-[^\"]+)\"/);\n      const img =\n        block.match(/<img[^>]+class=\"hifi-catalog-image-img\"[^>]*src=\"([^\"]+)\"/) ||\n        block.match(/<img[^>]+src=\"([^\"]+)\"[^>]*class=\"hifi-catalog-image-img\"/);\n      if (!/hifi-title-link|hifi-catalog-image/.test(block)) continue;\n      if (!img) { skip(\"without a cover image\"); continue; }\n      if (!link) { skip(/href=\"\\/master\\/\\d+/.test(block) ? \"master release\" : \"without a release link\"); continue; }\n      const releaseUrl = \"https://www.discogs.com\" + decodeEntities(link[1]);\n      if (seen.has(releaseUrl)) { skip(\"duplicate listing\"); continue; }\n      seen.add(releaseUrl);\n      const titleM = block.match(/hifi-title-link[^\"]*\"[^>]*title=\"([^\"]*)\"/);\n      const artistM = block.match(/hifi-body-link[^\"]*\"[^>]*title=\"([^\"]*)\"/);\n      const yearM = block.match(/hifi-card-year\"><span>([^<]*)</);\n      const countryM = block.match(/hifi-card-country\" title=\"([^\"]*)\"/);\n      const fmtM = block.match(/hifi-overline[^\"]*\">([^<]*)</);\n      const year = yearM ? (yearM[1].match(/\\d{4}/) || [\"\"])[0] : \"\";\n      const thumb = decodeEntities(img[1]);\n      if (!thumb) { skip(\"without a cover image\"); continue; }\n      engine.discogsReleaseByImage[thumb] = releaseUrl;\n      candidates.push({\n        smallCoverUrl: thumb,\n        bigCoverUrl: thumb,\n        releaseInfo: {\n          title: titleM ? decodeEntities(titleM[1]) : \"\",\n          artist: artistM ? decodeEntities(artistM[1]) : \"\",\n          date: year,\n          label: [countryM ? decodeEntities(countryM[1]) : \"\", fmtM ? decodeEntities(fmtM[1]) : \"\"]\n            .filter(Boolean)\n            .join(\" • \"),\n          catalog: \"\",\n          url: releaseUrl,\n        },\n      });\n    }\n\n    const qTokens = q.toLowerCase().split(/\\s+/).filter(Boolean);\n    const results = candidates.filter((c) => {\n      if (!qTokens.length) return true;\n      const hay = ((c.releaseInfo.artist || \"\") + \" \" + (c.releaseInfo.title || \"\")).toLowerCase();\n      return qTokens.every((t) => hay.includes(t));\n    });\n    const range = html.match(/([\\d,]+)\\s*-\\s*([\\d,]+)\\s+of\\s+([\\d,]+)/);\n    const total = range ? parseCount(range[3]) : results.length;\n    const end = range ? parseCount(range[2]) : results.length;\n    const unmatched = candidates.length - results.length;\n    const hiddenWhy = { ...skippedWhy };\n    if (unmatched) hiddenWhy[\"not matching the search\"] = unmatched;\n    const hidden = Object.values(hiddenWhy).reduce((a, b) => a + b, 0);\n    return { results, total, next: end < total, hidden, hiddenWhy };\n  }\n\n  const bundledSearch = engine.discogsSearch.bind(engine);\n  engine.discogsSearch = async function (q, type, page, perPage) {\n    if (!q) return { results: [], total: 0, next: false };\n    const pp = perPage || 15;\n    const cacheKey = `builtinsearch:discogs:scrape:v2:${type}:${String(q).trim().toLowerCase()}:${page}:${pp}`;\n    const cached = engine.kv ? await engine.kv.get(cacheKey, \"json\") : null;\n    if (cached && cached.data && Array.isArray(cached.data.results)) {\n      for (const [thumb, link] of cached.links || []) engine.discogsReleaseByImage[thumb] = link;\n      return cached.data;\n    }\n    try {\n      const data = await scrapeDiscogs(q, type, page, pp);\n      if (data.results.length) {\n        if (engine.kv) {\n          const links = data.results.map((r) => [r.smallCoverUrl, r.releaseInfo.url]);\n          await engine.kv.put(cacheKey, { data, links }, { expirationTtl: 60 * 60 * 24 });\n        }\n        return data;\n      }\n    } catch (e) {\n    }\n    return bundledSearch(q, type, page, perPage);\n  };\n\n  const bundledFullImage = engine.discogsFullImage\n    ? engine.discogsFullImage.bind(engine)\n    : null;\n  engine.discogsFullImage = async function (imageUrl) {\n    const releaseUrl = discogsReleaseUrlFor(imageUrl);\n    if (releaseUrl) {\n      try {\n        const meta = await discogsMeta(releaseUrl);\n        if (meta && meta.image) return meta.image;\n      } catch (e) {}\n    }\n    if (bundledFullImage) {\n      try {\n        const full = await bundledFullImage(imageUrl);\n        if (full && full !== imageUrl) return full;\n      } catch (e) {}\n    }\n    return imageUrl;\n  };\n})();\n\n</script>\n<script>\nconst params = new URLSearchParams(window.__LS_SEARCH__ || \"\");\nconst state = {\n  artist: params.get(\"artist\") || \"\",\n  album: params.get(\"album\") || \"\",\n  country: (params.get(\"country\") || \"us\").toLowerCase(),\n  sources: (params.get(\"sources\") || \"\").split(\",\").filter(Boolean),\n  resolution: parseInt(params.get(\"resolution\") || \"0\", 10) || 0,\n  theme: ([\"dark\", \"light\"].includes(params.get(\"theme\")) ? params.get(\"theme\") : null) || (typeof localStorage !== \"undefined\" ? ([\"dark\", \"light\"].includes(localStorage.getItem(\"builtinsearch-theme\")) ? localStorage.getItem(\"builtinsearch-theme\") : null) : null) || (typeof window !== \"undefined\" && window.matchMedia ? (window.matchMedia(\"(prefers-color-scheme: light)\").matches ? \"light\" : \"dark\") : \"dark\"),\n  selected: [],\n};\n\nlet activeSearch = null;\nlet activeSearchId = 0;\n\nlet MAX_SOURCES = 9;\n\nconst SYS_ERROR_SVG = '<svg viewBox=\"0 0 16 16\" width=\"14\" height=\"14\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M8 1.8L15 14H1z\"/><path d=\"M8 6v3.5M8 11.8h.01\"/></svg>';\n\nconst SOURCE_LABELS = {\n  amazon: \"Amazon Music\", apple: \"Apple Music\", bandcamp: \"Bandcamp\", beatport: \"Beatport\", booth: \"BOOTH\",\n  bugs: \"Bugs\", deezer: \"Deezer\", discogs: \"Discogs\", fanarttv: \"Fanart.tv\", flo: \"FLO\", gaana: \"Gaana\",\n  itunes: \"iTunes\", kugou: \"KuGou\", lastfm: \"Last.fm\", linemusic: \"LINE MUSIC\", melon: \"Melon\",\n  musicbrainz: \"MusicBrainz\", netease: \"NetEase\", ototoy: \"OTOTOY\", qobuz: \"Qobuz\", soulseek: \"Soulseek\",\n  spotify: \"Spotify\", soundcloud: \"SoundCloud\", thwiki: \"THWiki\", tidal: \"TIDAL\",\n};\n\nconst ALL_SOURCE_IDS = Object.keys(SOURCE_LABELS);\nconst BUILTIN_DEFAULT_SOURCE_IDS = [\"amazon\", \"bandcamp\", \"beatport\", \"deezer\", \"discogs\", \"itunes\", \"qobuz\", \"tidal\"];\nconst SPINNER_SVG = '<svg viewBox=\"0 0 16 16\" width=\"14\" height=\"14\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" aria-hidden=\"true\"><circle cx=\"8\" cy=\"8\" r=\"6\" stroke-opacity=\".22\"/><path d=\"M8 2a6 6 0 1 1-6 6\"/></svg>';\nconst CHECK_SVG = '<svg viewBox=\"0 0 16 16\" width=\"14\" height=\"14\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"><path d=\"M3 8.5l3.5 3.5L13 4.5\"/></svg>';\nconst ERROR_SVG = '<svg viewBox=\"0 0 16 16\" width=\"14\" height=\"14\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"><circle cx=\"8\" cy=\"8\" r=\"7\"/><path d=\"M8 5v4M8 12h.01\"/></svg>';\nconst DISC_SVG = '<circle cx=\"12\" cy=\"12\" r=\"10\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>';\nconst PERSON_SVG = '<circle cx=\"12\" cy=\"8\" r=\"4\"/><path d=\"M4 20c0-4 3.6-6 8-6s8 2 8 6\"/>';\nconst YEAR_SVG = '<rect x=\"4\" y=\"5\" width=\"16\" height=\"15\" rx=\"2\"/><path d=\"M4 10h16M8 3v4M12 3v4\"/>';\nconst COUNTRY_LABELS = {\n  us: \"United States\", gb: \"United Kingdom\", de: \"Germany\", fr: \"France\",\n  jp: \"Japan\", cn: \"China\", kr: \"Korea\", tw: \"Taiwan\", it: \"Italy\", es: \"Spain\",\n  br: \"Brazil\", ca: \"Canada\", au: \"Australia\", in: \"India\",\n};\n\nlet configured = null;\nconst DEFAULT_CONFIGURED = [\n  \"amazon\", \"bandcamp\", \"beatport\", \"booth\", \"bugs\", \"deezer\", \"discogs\",\n  \"flo\", \"gaana\", \"itunes\", \"kugou\", \"linemusic\", \"melon\", \"musicbrainz\",\n  \"netease\", \"ototoy\", \"qobuz\", \"soundcloud\", \"thwiki\", \"tidal\",\n];\nfunction sourceEnabled(id) {\n  if (!configured) return DEFAULT_CONFIGURED.includes(id);\n  return configured[id] === true;\n}\n\nfunction $(sel, root = document) { return root.querySelector(sel); }\nfunction $all(sel, root = document) { return Array.from(root.querySelectorAll(sel)); }\n\nfunction applyTheme() {\n  document.documentElement.setAttribute(\"data-theme\", state.theme);\n  document.body.setAttribute(\"data-theme\", state.theme);\n}\n\nfunction sourceOrder() {\n  const enabledIds = ALL_SOURCE_IDS.filter(sourceEnabled);\n  return [...enabledIds].sort((a, b) =>\n    (SOURCE_LABELS[a] || a).localeCompare(SOURCE_LABELS[b] || b, undefined, { sensitivity: \"base\" })\n  );\n}\n\nfunction renderSources() {\n  const box = $(\"#sources\");\n  box.innerHTML = \"\";\n  for (const id of sourceOrder()) {\n    const enabled = sourceEnabled(id);\n    const inList = state.sources.includes(id);\n    const li = document.createElement(\"li\");\n    li.dataset.sourceId = id;\n    const label = document.createElement(\"label\");\n    const cb = document.createElement(\"input\");\n    cb.type = \"checkbox\";\n    cb.value = id;\n    cb.checked = enabled && inList;\n    cb.disabled = !enabled;\n    cb.addEventListener(\"change\", () => {\n      if (cb.checked && selectedSourceIds().length > MAX_SOURCES) {\n        cb.checked = false;\n        showSystemNotice(`No more than ${MAX_SOURCES} sources can be active at once`);\n        return;\n      }\n      clearSystemNotice();\n      state.sources = selectedSourceIds();\n      try { localStorage.setItem(\"builtinsearch-sources\", JSON.stringify(state.sources)); } catch {}\n    });\n    label.appendChild(cb);\n    label.appendChild(document.createTextNode(SOURCE_LABELS[id] || id));\n    li.appendChild(label);\n    box.appendChild(li);\n  }\n}\n\nfunction renderCountries() {\n  const sel = $(\"#country\");\n  sel.innerHTML = \"\";\n  const cur = state.country;\n  const entries = Object.entries(COUNTRY_LABELS).sort((a, b) => a[1].localeCompare(b[1]));\n  for (const [code, name] of entries) {\n    const opt = document.createElement(\"option\");\n    opt.value = code;\n    opt.textContent = name;\n    if (code === cur) opt.selected = true;\n    sel.appendChild(opt);\n  }\n}\n\nfunction selectedSourceIds() {\n  return $all(\"#sources input:checked\").map((i) => i.value);\n}\n\nfunction systemErrorEl(message) {\n  const el = document.createElement(\"div\");\n  el.className = \"system-error\";\n  el.setAttribute(\"role\", \"alert\");\n  const badge = document.createElement(\"span\");\n  badge.className = \"sys-badge\";\n  badge.innerHTML = SYS_ERROR_SVG + \"<span>System</span>\";\n  const msg = document.createElement(\"span\");\n  msg.className = \"sys-msg\";\n  msg.textContent = String(message || \"Something went wrong.\");\n  el.appendChild(badge);\n  el.appendChild(msg);\n  return el;\n}\n\nfunction showSystemNotice(message) {\n  const results = document.getElementById(\"results\");\n  if (!results) return;\n  let el = results.querySelector(\":scope > .system-error.cap\");\n  if (!el) {\n    el = systemErrorEl(message);\n    el.classList.add(\"cap\");\n    results.prepend(el);\n  } else {\n    const msg = el.querySelector(\".sys-msg\");\n    if (msg) msg.textContent = String(message || \"\");\n  }\n}\n\nfunction clearSystemNotice() {\n  const results = document.getElementById(\"results\");\n  const el = results && results.querySelector(\":scope > .system-error.cap\");\n  if (el) el.remove();\n}\n\nfunction formatSize(n) {\n  if (!n || n === 0) return \"0 B\";\n  const e = Math.floor(Math.log(Math.abs(n)) / Math.log(1000));\n  return (n / Math.pow(1000, e)).toFixed(Math.min(Math.max(e - 2, 0), 2)) + \" \" + [\"B\", \"KB\", \"MB\", \"GB\", \"TB\"][e];\n}\n\nconst PAGE_SIZE = 15;\nconst INITIAL_PER_SOURCE = 12;\nconst FILES_SVG =\n  '<path d=\"M6 2h8l4 4v16H6z\"/><path d=\"M14 2v4h4M9 12h6M9 16h6\"/>';\nconst LABEL_SVG =\n  '<path d=\"M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6\"/>';\nconst CATALOG_SVG =\n  '<path d=\"M4 9h16M4 15h16M10 3L8 21M16 3l-2 18\"/>';\n\nfunction formatDate(raw) {\n  const s = String(raw || \"\").trim();\n  if (!s) return \"\";\n  let m = s.match(/^(\\d{4})-(\\d{2})-(\\d{2})(?:[T\\s].*)?$/);\n  if (m) return `${m[1]}-${m[2]}-${m[3]}`;\n  m = s.match(/^(\\d{4})-(\\d{2})$/);\n  if (m) return `${m[1]}-${m[2]}`;\n  m = s.match(/^(\\d{4})$/);\n  if (m) return m[1];\n  const t = Date.parse(s);\n  if (!Number.isNaN(t)) return new Date(t).toISOString().slice(0, 10);\n  return s;\n}\n\nfunction formatFileCount(n) {\n  const num = Number(n);\n  if (!Number.isFinite(num) || num <= 0) return \"\";\n  return `${num} ${num === 1 ? \"Track\" : \"Tracks\"}`;\n}\n\nfunction buildDetailRow(key, iconPath, text) {\n  const row = document.createElement(\"div\");\n  row.className = \"detail-row\";\n  row.dataset.row = key;\n  const icon = document.createElementNS(\"http://www.w3.org/2000/svg\", \"svg\");\n  icon.setAttribute(\"class\", \"d-icon\");\n  icon.setAttribute(\"viewBox\", \"0 0 24 24\");\n  icon.setAttribute(\"width\", \"12\");\n  icon.setAttribute(\"height\", \"12\");\n  icon.setAttribute(\"fill\", \"none\");\n  icon.setAttribute(\"stroke\", \"currentColor\");\n  icon.setAttribute(\"stroke-width\", \"2\");\n  icon.setAttribute(\"stroke-linecap\", \"round\");\n  icon.setAttribute(\"stroke-linejoin\", \"round\");\n  icon.setAttribute(\"aria-hidden\", \"true\");\n  icon.innerHTML = iconPath;\n  const span = document.createElement(\"span\");\n  span.className = \"d-text\";\n  span.textContent = text;\n  row.appendChild(icon);\n  row.appendChild(span);\n  return row;\n}\n\nfunction applyProbeMeta(article, info) {\n  const details = article.querySelector(\".details\");\n  if (!details || !info) return;\n  const pairs = [\n    [\"label\", LABEL_SVG, cleanLabel(info.label)],\n    [\"catalog\", CATALOG_SVG, String(info.catalog || \"\").trim()],\n    [\"tracks\", FILES_SVG, formatFileCount(info.tracks)],\n  ];\n  for (const [key, iconPath, text] of pairs) {\n    if (!text) continue;\n    const existing = details.querySelector(`[data-row=\"${key}\"] .d-text`);\n    if (existing) {\n      if (existing.textContent !== text) existing.textContent = text;\n      continue;\n    }\n    const row = buildDetailRow(key, iconPath, text);\n    const dateRow = details.querySelector('[data-row=\"date\"]');\n    if (key !== \"tracks\" && dateRow) details.insertBefore(row, dateRow);\n    else details.appendChild(row);\n  }\n}\n\nfunction cleanLabel(raw) {\n  let s = String(raw || \"\").replace(/\\s+/g, \" \").trim();\n  if (!s) return \"\";\n  s = s.replace(/[℗©ⓅⒸ]\\s*(?:\\d{4})?/g, \" \");\n  s = s.replace(/\\((?:p|c)\\)\\s*(?:\\d{4})?/gi, \" \");\n  s = s.replace(/\\s{2,}/g, \" \");\n  s = s.replace(/^[\\s\\-–—,;:/&]+/, \"\").replace(/[\\s\\-–—,;:/&]+$/, \"\");\n  return s.trim();\n}\n\nfunction applyResolution(article, info) {\n  article._coverInfo = info || null;\n  if (!state.resolution || !info) {\n    article.classList.remove(\"filtered\");\n    return;\n  }\n  const m = Math.max(info.width || 0, info.height || 0);\n  article.classList.toggle(\"filtered\", !!(m && m < state.resolution));\n}\n\nasync function probeCover(article, dimsEl, url) {\n  if (dimsEl) dimsEl.textContent = \"Probing...\";\n  let info = null;\n  try {\n    const r = await fetch(\"/api/probe?target=\" + encodeURIComponent(url));\n    const payload = await r.json().catch(() => null);\n    if (payload && payload.info) info = payload.info;\n    else if (payload && payload.width) info = payload;\n  } catch (e) {}\n  if (!info || !info.width) return false;\n  if (!article.isConnected) return true;\n  applyProbeMeta(article, info);\n  const parts = [info.width + \"×\" + info.height];\n  if (info.size) parts.push(formatSize(info.size));\n  if (info.format) parts.push(String(info.format).toUpperCase());\n  if (dimsEl) dimsEl.textContent = parts.join(\" • \");\n  if (info.size > 5 * 1024 * 1024) {\n    const mediaLink = article.querySelector(\"a.media\");\n    if (mediaLink && !mediaLink.querySelector(\".mh-size-warning\")) {\n      if (getComputedStyle(mediaLink).position === \"static\") mediaLink.style.position = \"relative\";\n      const badge = document.createElement(\"div\");\n      badge.className = \"mh-size-warning\";\n      badge.style.cssText = \"position: absolute; top: 8px; right: 8px; background: rgba(255, 107, 107, 0.95); color: white; padding: 4px 8px; border-radius: 4px; font-size: 11px; font-weight: bold; z-index: 1; pointer-events: none; box-shadow: 0 0 1px rgba(0,0,0,0.03);\";\n      badge.textContent = \"⚠️ \" + (info.size / (1024 * 1024)).toFixed(1) + \"MB\";\n      badge.title = \"This image may exceed Last.fm's 5MB limit\";\n      mediaLink.appendChild(badge);\n    }\n  } else {\n    const existing = article.querySelector(\".mh-size-warning\");\n    if (existing) existing.remove();\n  }\n  applyResolution(article, info);\n  return true;\n}\n\nconst PROBE_MAX_PARALLEL = 6;\nconst probePending = new Set();\nlet probeActive = 0;\nlet probeObserver = null;\n\nfunction scheduleProbe(article, dimsEl, url) {\n  article._probeJob = { dimsEl, url };\n  if (typeof IntersectionObserver === \"undefined\") {\n    probePending.add(article);\n    pumpProbes();\n    return;\n  }\n  if (!probeObserver) {\n    probeObserver = new IntersectionObserver((entries) => {\n      for (const e of entries) {\n        if (e.isIntersecting) probePending.add(e.target);\n        else probePending.delete(e.target);\n      }\n      pumpProbes();\n    }, { rootMargin: \"1500px 0px\" });\n  }\n  probeObserver.observe(article);\n}\n\nfunction pumpProbes() {\n  while (probeActive < PROBE_MAX_PARALLEL && probePending.size) {\n    const article = probePending.values().next().value;\n    probePending.delete(article);\n    if (probeObserver) probeObserver.unobserve(article);\n    const job = article._probeJob;\n    if (!job || !article.isConnected) continue;\n    probeActive++;\n    runProbe(article, job).finally(() => { probeActive--; pumpProbes(); });\n  }\n}\n\nasync function runProbe(article, job) {\n  let ok = false;\n  try { ok = await probeCover(article, job.dimsEl, job.url); } catch (e) {}\n  if (ok || !article.isConnected) return;\n  await new Promise((r) => setTimeout(r, 1500));\n  if (!article.isConnected) return;\n  try { ok = await probeCover(article, job.dimsEl, job.url); } catch (e) {}\n  if (!ok && article.isConnected) {\n    if (article._remove) article._remove(\"not measurable (full-size image failed to load)\"); else article.remove();\n  }\n}\n\nfunction spinnerSvg() {\n  const svg = document.createElementNS(\"http://www.w3.org/2000/svg\", \"svg\");\n  svg.setAttribute(\"viewBox\", \"0 0 16 16\");\n  svg.setAttribute(\"width\", \"14\");\n  svg.setAttribute(\"height\", \"14\");\n  svg.setAttribute(\"fill\", \"none\");\n  svg.setAttribute(\"stroke\", \"currentColor\");\n  svg.setAttribute(\"stroke-width\", \"2\");\n  svg.setAttribute(\"stroke-linecap\", \"round\");\n  svg.setAttribute(\"aria-hidden\", \"true\");\n  const circle = document.createElementNS(\"http://www.w3.org/2000/svg\", \"circle\");\n  circle.setAttribute(\"cx\", \"8\");\n  circle.setAttribute(\"cy\", \"8\");\n  circle.setAttribute(\"r\", \"6\");\n  circle.setAttribute(\"stroke-opacity\", \"0.22\");\n  const path = document.createElementNS(\"http://www.w3.org/2000/svg\", \"path\");\n  path.setAttribute(\"d\", \"M8 2a6 6 0 1 1-6 6\");\n  svg.appendChild(circle);\n  svg.appendChild(path);\n  return svg;\n}\n\nfunction renderMore(g) {\n  const old = g.details.querySelector(\":scope > .more\");\n  if (old) old.remove();\n  if (!g.next && !g.loading) releaseHeld(g.details);\n  if (!g.loading) syncGroupCount(g);\n  if (!g.next) return;\n  const section = document.createElement(\"section\");\n  section.className = \"more\";\n  const button = document.createElement(\"button\");\n  button.type = \"button\";\n  button.dataset.sourceId = g.sourceId;\n  button.dataset.page = String(g.page + 1);\n  button.setAttribute(\"aria-label\", \"Load page \" + (g.page + 1));\n  button.addEventListener(\"click\", (e) => { e.stopPropagation(); loadSourcePage(g.sourceId, g.page + 1); });\n  if (g.loading) {\n    button.disabled = true;\n    button.classList.add(\"loading\");\n    button.appendChild(spinnerSvg());\n  } else {\n    button.textContent = String(g.page + 1);\n    const chev = document.createElementNS(\"http://www.w3.org/2000/svg\", \"svg\");\n    chev.setAttribute(\"class\", \"icon\");\n    chev.setAttribute(\"xmlns\", \"http://www.w3.org/2000/svg\");\n    chev.setAttribute(\"viewBox\", \"0 0 512 512\");\n    const cpath = document.createElementNS(\"http://www.w3.org/2000/svg\", \"path\");\n    cpath.setAttribute(\"d\", \"M233.4 406.6c12.5 12.5 32.8 12.5 45.3 0l192-192c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0L256 338.7 86.6 169.4c-12.5-12.5-32.8-12.5-45.3 0s-12.5 32.8 0 45.3l192 192z\");\n    chev.appendChild(cpath);\n    button.appendChild(chev);\n  }\n  section.appendChild(button);\n  g.details.appendChild(section);\n}\n\nasync function loadSourcePage(sourceId, page) {\n  const s = activeSearch;\n  if (!s) return;\n  const g = s.groups.get(sourceId);\n  if (!g) return;\n  page = Math.max(1, parseInt(page, 10) || 1);\n  if (page > 1) {\n    g.details.dataset.expanded = \"1\";\n    releaseHeld(g.details);\n  }\n  const token = (g.loadSeq = (g.loadSeq || 0) + 1);\n  g.loading = true;\n  g.details.classList.add(\"loading\");\n  setGroupStatus(s.groups, sourceId, \"loading\");\n  if (g.sourceId) renderMore(g);\n  try {\n    if (sourceId === \"itunes\") {\n      await fetchItunesClient(page, { groups: s.groups, seen: s.seen, artist: s.artist, album: s.album, country: s.country }, token);\n    } else if (sourceId === \"discogs\") {\n      await fetchDiscogsClient(page, { groups: s.groups, seen: s.seen, artist: s.artist, album: s.album }, token);\n    } else {\n      const body = {\n        artist: s.artist,\n        album: s.album,\n        country: s.country,\n        sources: [sourceId],\n        page,\n        resolution: s.resolution,\n      };\n      const res = await fetch(\"/api/search\", {\n        method: \"POST\",\n        headers: { \"content-type\": \"application/json\" },\n        body: JSON.stringify(body),\n      });\n      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);\n      const reader = res.body.getReader();\n      const decoder = new TextDecoder();\n      let buf = \"\";\n      while (true) {\n        let read;\n        try { read = await reader.read(); } catch { break; }\n        const { value, done } = read;\n        if (done) break;\n        buf += decoder.decode(value, { stream: true });\n        let idx;\n        while ((idx = buf.indexOf(\"\\n\")) >= 0) {\n          const line = buf.slice(0, idx);\n          buf = buf.slice(idx + 1);\n          if (!line.trim()) continue;\n          let msg;\n          try { msg = JSON.parse(line); } catch { continue; }\n          if (s.cancelled()) return;\n          await handleLine(msg, s);\n        }\n      }\n    }\n    if (s.groups.get(sourceId) !== g) return;\n  } catch {\n    if (s.groups.get(sourceId) !== g) return;\n    g.loading = false;\n    g.details.classList.remove(\"loading\");\n    setGroupStatus(s.groups, sourceId, \"error\");\n    renderMore(g);\n    return;\n  }\n  g.loading = false;\n  g.details.classList.remove(\"loading\");\n  renderMore(g);\n}\n\nfunction ensureGroup(groups, sourceId, country) {\n  let g = groups.get(sourceId);\n  if (g) {\n    if (country) {\n      const existing = g.details.querySelector(\".sum-country\");\n      if (existing) existing.textContent = \" (\" + country.toUpperCase() + \")\";\n    }\n    return g;\n  }\n  const details = document.createElement(\"details\");\n  details.className = \"source-group\";\n  details.open = false;\n  details.addEventListener(\"toggle\", (e) => {\n    if (e.isTrusted) details.dataset.userToggled = \"1\";\n  });\n  const summary = document.createElement(\"summary\");\n  const sumLeft = document.createElement(\"div\");\n  sumLeft.className = \"sum-left\";\n  const statusIcon = document.createElement(\"span\");\n  statusIcon.className = \"status-icon loading\";\n  statusIcon.innerHTML = SPINNER_SVG;\n  const title = document.createElement(\"span\");\n  title.className = \"chip\";\n  title.textContent = SOURCE_LABELS[sourceId] || sourceId;\n  const sumCountry = document.createElement(\"span\");\n  sumCountry.className = \"sum-country\";\n  sumCountry.textContent = country ? \" (\" + country.toUpperCase() + \")\" : \"\";\n  sumLeft.appendChild(statusIcon);\n  sumLeft.appendChild(title);\n  sumLeft.appendChild(sumCountry);\n  const sumRight = document.createElement(\"div\");\n  sumRight.className = \"sum-right\";\n  const count = document.createElement(\"span\");\n  count.className = \"count\";\n  count.textContent = \"\";\n  const chevron = document.createElement(\"span\");\n  chevron.className = \"chev\";\n  chevron.innerHTML = '<svg viewBox=\"0 0 16 16\" width=\"12\" height=\"12\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 6l4 4 4-4\"/></svg>';\n  sumRight.appendChild(count);\n  sumRight.appendChild(chevron);\n  summary.appendChild(sumLeft);\n  summary.appendChild(sumRight);\n  details.appendChild(summary);\n  const grid = document.createElement(\"div\");\n  grid.className = \"grid\";\n  details.appendChild(grid);\n  details.dataset.sourceId = sourceId;\n  document.getElementById(\"results\").appendChild(details);\n  g = { details, grid, count, countText: \"\", statusIcon, sourceId, page: 1, total: 0, next: false, loaded: 0, loading: false, loadSeq: 0, spinSince: Date.now(), statusTimer: null };\n  groups.set(sourceId, g);\n  return g;\n}\n\nfunction revealFetchedGroups(groups) {\n  for (const g of groups.values()) {\n    if (g.details.dataset.userToggled === \"1\") continue;\n    g.details.open = !!g.grid.querySelector(\"article.cover\");\n  }\n}\n\nfunction sortGroups() {\n  const results = document.getElementById(\"results\");\n  if (!results) return;\n  const kids = Array.from(results.children);\n  const groups = kids.filter((el) => el.classList && el.classList.contains(\"source-group\"));\n  groups.sort((a, b) => {\n    const la = SOURCE_LABELS[a.dataset.sourceId] || a.dataset.sourceId || \"\";\n    const lb = SOURCE_LABELS[b.dataset.sourceId] || b.dataset.sourceId || \"\";\n    return la.localeCompare(lb, undefined, { sensitivity: \"base\" });\n  });\n  for (const g of groups) if (g.parentElement === results) results.appendChild(g);\n}\n\nconst MIN_SPINNER_MS = 350;\n\nfunction paintStatus(icon, status) {\n  if (status === \"loading\") {\n    icon.className = \"status-icon loading\";\n    icon.innerHTML = SPINNER_SVG;\n  } else if (status === \"ok\") {\n    icon.className = \"status-icon ok\";\n    icon.innerHTML = CHECK_SVG;\n  } else {\n    icon.className = \"status-icon error\";\n    icon.innerHTML = ERROR_SVG;\n  }\n}\n\nasync function settleStatuses(groups) {\n  const wait = MIN_SPINNER_MS - (Date.now() - groups.startedAt);\n  if (wait > 0) await new Promise((done) => setTimeout(done, wait));\n  groups.holdStatus = false;\n  for (const [sourceId, status] of groups.heldStatus) {\n    const g = groups.get(sourceId);\n    if (!g || !g.statusIcon) continue;\n    g.spinSince = 0;\n    paintStatus(g.statusIcon, status);\n  }\n  groups.heldStatus.clear();\n}\n\nfunction setGroupStatus(groups, sourceId, status) {\n  const g = groups.get(sourceId);\n  if (!g || !g.statusIcon) return;\n  if (g.statusTimer) {\n    clearTimeout(g.statusTimer);\n    g.statusTimer = null;\n  }\n  if (groups.holdStatus && status !== \"loading\") {\n    groups.heldStatus.set(sourceId, status);\n    return;\n  }\n  if (groups.heldStatus) groups.heldStatus.delete(sourceId);\n  if (status === \"loading\") {\n    if (!g.spinSince) g.spinSince = Date.now();\n    paintStatus(g.statusIcon, status);\n    return;\n  }\n  const wait = g.spinSince ? MIN_SPINNER_MS - (Date.now() - g.spinSince) : 0;\n  if (wait > 0) {\n    g.statusTimer = setTimeout(() => {\n      g.statusTimer = null;\n      g.spinSince = 0;\n      paintStatus(g.statusIcon, status);\n    }, wait);\n    return;\n  }\n  g.spinSince = 0;\n  paintStatus(g.statusIcon, status);\n}\n\nfunction bumpCount(details, delta) {\n  const countEl = details.querySelector(\":scope > summary .count\");\n  if (!countEl) return;\n  const m = countEl.textContent.match(/^(\\d+)\\s*\\/\\s*(\\d+)(.*)$/);\n  if (m) { countEl.textContent = `${Math.max(0, Number(m[1]) + delta)} / ${m[2]}${m[3]}`; return; }\n  const m2 = countEl.textContent.match(/^(\\d+)(\\+?)(\\s+releases?)$/);\n  if (m2) countEl.textContent = `${Math.max(0, Number(m2[1]) + delta)}${m2[2]}${m2[3]}`;\n}\n\nfunction bumpTotal(details, delta) {\n  const countEl = details.querySelector(\":scope > summary .count\");\n  if (!countEl) return;\n  const m = countEl.textContent.match(/^(\\d+)\\s*\\/\\s*(\\d+)(\\+?)(.*)$/);\n  if (m) countEl.textContent = `${m[1]} / ${Math.max(0, Number(m[2]) + delta)}${m[3]}${m[4]}`;\n}\n\nfunction showHeldTile(tile) {\n  tile.hidden = false;\n  delete tile.dataset.held;\n}\n\nfunction releaseHeld(details) {\n  for (const tile of details.querySelectorAll(\"article.cover[data-held]\")) showHeldTile(tile);\n}\n\nfunction reconcileCount(g) {\n  if (!g || !g.count || !g.grid || !g.countMode) return;\n  const tiles = g.grid.querySelectorAll(\"article.cover\").length;\n  const remaining = g.countMode === \"known\" ? Math.max(0, g.reportedTotal - g.reported) : 0;\n  g.total = tiles + remaining;\n  g.count.textContent = `${tiles} / ${g.total}${g.countMode === \"open\" && g.next ? \"+\" : \"\"} releases`;\n}\n\nfunction syncGroupCount(g) {\n  if (!g || !g.count || !g.grid) return;\n  reconcileCount(g);\n  const visible = g.grid.querySelectorAll(\"article.cover:not([hidden])\").length;\n  const t = g.count.textContent;\n  if (/^\\d+(\\s*\\/\\s*\\d+\\+?|\\+)?\\s+releases?/.test(t)) g.count.textContent = t.replace(/^\\d+/, String(visible));\n}\n\nfunction noteHidden(details, reason) {\n  if (!details || !reason) return;\n  const tally = details._hiddenWhy || (details._hiddenWhy = {});\n  tally[reason] = (tally[reason] || 0) + 1;\n  const countEl = details.querySelector(\":scope > summary .count\");\n  if (countEl) {\n    countEl.title = \"Hidden: \" + Object.entries(tally).map(([k, n]) => `${n} ${k}`).join(\", \");\n  }\n}\n\nfunction removeTile(article, reason) {\n  const grid = article.parentElement;\n  const details = grid && grid.closest(\".source-group\");\n  article.remove();\n  if (!details) return;\n  noteHidden(details, reason);\n  bumpCount(details, -1);\n  bumpTotal(details, -1);\n  if (!details.dataset.expanded) {\n    const held = details.querySelector(\"article.cover[data-held]\");\n    if (held) { showHeldTile(held); bumpCount(details, 1); }\n  }\n}\n\nlet thumbObserver = null;\nfunction queueThumb(img, src) {\n  if (!src) return;\n  if (typeof IntersectionObserver === \"undefined\") { img.src = src; return; }\n  if (!thumbObserver) {\n    thumbObserver = new IntersectionObserver((entries) => {\n      for (const e of entries) {\n        if (!e.isIntersecting) continue;\n        const el = e.target;\n        thumbObserver.unobserve(el);\n        if (el.dataset.src) { el.src = el.dataset.src; delete el.dataset.src; }\n      }\n    }, { rootMargin: \"2500px 0px\" });\n  }\n  img.dataset.src = src;\n  thumbObserver.observe(img);\n}\n\nfunction addCover(sourceId, cover, targetGrid, groups, seen) {\n  const g = targetGrid || (groups || new Map()).get(sourceId);\n  const key = cover.bigCoverUrl || cover.smallCoverUrl;\n  if (key) {\n    if (!seen.has(sourceId)) seen.set(sourceId, new Set());\n    const s = seen.get(sourceId);\n    if (s.has(key)) { noteHidden(g && g.details, \"duplicate cover\"); return; }\n    s.add(key);\n  }\n  const art = document.createElement(\"article\");\n  art.className = \"cover\";\n  const a = document.createElement(\"a\");\n  a.className = \"media\";\n  const safeMedia = safeHttps(cover.bigCoverUrl || cover.smallCoverUrl);\n  if (safeMedia) a.href = safeMedia;\n  a.target = \"_blank\";\n  a.rel = \"noopener\";\n  const img = document.createElement(\"img\");\n  const thumbSrc = cover.smallCoverUrl || cover.bigCoverUrl;\n  img.alt = (cover.releaseInfo && cover.releaseInfo.title) || \"cover\";\n  img.decoding = \"async\";\n  img.classList.add(\"is-loading\");\n  img.addEventListener(\"load\", () => img.classList.remove(\"is-loading\"), { once: true });\n  queueThumb(img, thumbSrc);\n  img.addEventListener(\"error\", () => removeTile(art, \"without a loadable thumbnail\"), { once: true });\n  const details = document.createElement(\"div\");\n  details.className = \"details\";\n  const info = cover.releaseInfo || {};\n  const rows = [];\n  if (info.artist) rows.push({ key: \"artist\", icon: PERSON_SVG, text: info.artist });\n  if (info.title) rows.push({ key: \"title\", icon: DISC_SVG, text: info.title });\n  const label = cleanLabel(info.label);\n  if (label) rows.push({ key: \"label\", icon: LABEL_SVG, text: label });\n  const catalog = String(info.catalog || \"\").trim();\n  if (catalog) rows.push({ key: \"catalog\", icon: CATALOG_SVG, text: catalog });\n  const date = formatDate(info.date);\n  if (date) rows.push({ key: \"date\", icon: YEAR_SVG, text: date });\n  const tracks = formatFileCount(info.tracks);\n  if (tracks) {\n    rows.push({ key: \"tracks\", icon: FILES_SVG, text: tracks });\n  }\n  for (const r of rows) details.appendChild(buildDetailRow(r.key, r.icon, r.text));\n  const artBox = document.createElement(\"span\");\n  artBox.className = \"art\";\n  artBox.appendChild(img);\n  artBox.appendChild(details);\n  a.appendChild(artBox);\n  art.appendChild(a);\n  const releaseUrl = safeHttps((info && info.url) || \"\");\n  const caption = document.createElement(releaseUrl ? \"a\" : \"span\");\n  caption.className = \"caption\";\n  if (releaseUrl) {\n    caption.href = releaseUrl;\n    caption.target = \"_blank\";\n    caption.rel = \"noopener\";\n  }\n  caption.textContent = \"Probing...\";\n  art.appendChild(caption);\n  const grid = targetGrid || g.grid;\n  grid.appendChild(art);\n  if (!targetGrid && g && g.details && !g.details.dataset.expanded &&\n      grid.querySelectorAll(\"article.cover:not([hidden])\").length > INITIAL_PER_SOURCE) {\n    art.hidden = true;\n    art.dataset.held = \"1\";\n  }\n  art._remove = (reason) => removeTile(art, reason);\n  const bigUrl = cover.bigCoverUrl || cover.smallCoverUrl;\n  if (bigUrl) scheduleProbe(art, caption, bigUrl);\n}\n\nasync function handleLine(msg, ctx) {\n  if (msg.source === \"itunes\" || msg.source === \"discogs\") return;\n  if (msg.type === \"source\") {\n    ensureGroup(ctx.groups, msg.source, msg.country);\n    setGroupStatus(ctx.groups, msg.source, \"loading\");\n  } else if (msg.type === \"count\") {\n    let g = ctx.groups.get(msg.source);\n    if (!g) g = ensureGroup(ctx.groups, msg.source, msg.country);\n    const n = msg.releaseCount || 0;\n    const page = msg.page || 1;\n    if (page > 1) g.loaded = (g.loaded || 0) + n;\n    else g.loaded = n;\n    g.sourceId = msg.source;\n    g.page = page;\n    const known = msg.absolute !== false && msg.releaseTotal != null ? msg.releaseTotal : 0;\n    g.countMode = msg.absolute !== false && msg.releaseTotal != null ? \"known\" : \"open\";\n    g.reportedTotal = known;\n    g.reported = g.loaded;\n    g.total = Math.max(known, g.loaded);\n    g.next = !!msg.next;\n    g.count.textContent = `${g.loaded} / ${g.total}${msg.absolute === false && msg.next ? \"+\" : \"\"} releases`;\n    setGroupStatus(ctx.groups, msg.source, \"ok\");\n  } else if (msg.type === \"cover\") {\n    addCover(msg.source, msg, null, ctx.groups, ctx.seen);\n  } else if (msg.type === \"done\") {\n  } else if (msg.type === \"error\") {\n    const g = msg.source ? ctx.groups.get(msg.source) : null;\n    const el = systemErrorEl(msg.error || \"Source failed\");\n    if (g) {\n      setGroupStatus(ctx.groups, msg.source, \"error\");\n      g.countMode = null;\n      g.count.textContent = \"Error\";\n      g.grid.appendChild(el);\n    } else {\n      ctx.results.appendChild(el);\n    }\n  }\n}\n\nasync function fetchItunesClient(page, ctx, seq) {\n  const { groups, seen, artist, album, country } = ctx;\n  const term = [artist, album].filter(Boolean).join(\" \");\n  if (!term) return;\n  const cc = ({ gb: \"uk\", uk: \"uk\" })[country] || country;\n  const g = ensureGroup(groups, \"itunes\", cc);\n  if (seq != null && seq !== g.loadSeq) return;\n  setGroupStatus(groups, \"itunes\", \"loading\");\n  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=album&limit=200&offset=0&country=${cc}`;\n  let data;\n  try {\n    let r = await fetch(url);\n    if (r.status === 404) {\n      await new Promise((done) => setTimeout(done, 500));\n      r = await fetch(url);\n    }\n    if (!r.ok) { setGroupStatus(groups, \"itunes\", \"error\"); return; }\n    data = await r.json();\n  } catch (e) { setGroupStatus(groups, \"itunes\", \"error\"); return; }\n  if (seq != null && seq !== g.loadSeq) return;\n  const all = Array.isArray(data.results) ? data.results : [];\n  const start = (page - 1) * PAGE_SIZE;\n  const slice = all.slice(start, start + PAGE_SIZE);\n  let n = 0;\n  for (const r of slice) {\n    const art = r.artworkUrl600 || r.artworkUrl100 || r.artworkUrl || null;\n    const toTransform = (u, t) =>\n      u ? u.replace(/\\/\\d+x\\d+bb\\.(?:jpg|png)$/, \"/\" + t) : null;\n    const smallUrl = toTransform(art, \"600x600bb.jpg\");\n    const big = toTransform(art, \"10000x0w-999.png\");\n    addCover(\"itunes\", {\n      smallCoverUrl: smallUrl || art,\n      bigCoverUrl: big || art,\n      releaseInfo: {\n        title: r.collectionName || r.trackName || \"\",\n        artist: r.artistName || \"\",\n        date: (r.releaseDate || \"\").slice(0, 10),\n        tracks: r.trackCount,\n        url: r.collectionViewUrl,\n      },\n    }, null, groups, seen);\n    n++;\n  }\n  const next = start + n < all.length;\n  g.page = page;\n  g.next = next;\n  g.loaded = (g.loaded || 0) + n;\n  g.countMode = \"known\";\n  g.reportedTotal = all.length;\n  g.reported = start + slice.length;\n  reconcileCount(g);\n  setGroupStatus(groups, \"itunes\", \"ok\");\n  renderMore(g);\n}\n\nasync function fetchDiscogsClient(page, ctx, seq) {\n  const { groups, seen, artist, album } = ctx;\n  const term = [artist, album].filter(Boolean).join(\" \");\n  if (!term) return;\n  const g = ensureGroup(groups, \"discogs\", \"xw\");\n  if (seq != null && seq !== g.loadSeq) return;\n  setGroupStatus(groups, \"discogs\", \"loading\");\n  const params = new URLSearchParams({ type: \"release\", q: term, per_page: \"15\", page: String(page) });\n  let data;\n  try {\n    const res = await fetch(`/api/discogs/search?${params.toString()}`);\n    if (!res.ok) { setGroupStatus(groups, \"discogs\", \"error\"); return; }\n    data = await res.json();\n  } catch (e) { setGroupStatus(groups, \"discogs\", \"error\"); return; }\n  if (data && data.error) {\n    g.countMode = null;\n    g.count.textContent = \"Unavailable\";\n    setGroupStatus(groups, \"discogs\", \"error\");\n    return;\n  }\n  const results = Array.isArray(data.results) ? data.results : [];\n  let n = 0;\n  let skipped = false;\n  const tilesBefore = g.grid.querySelectorAll(\"article.cover\").length;\n  for (const r of results) {\n    const info = r.releaseInfo || r;\n    let title = info.title || \"\";\n    let artistName = Array.isArray(info.artist) ? info.artist.join(\", \") : info.artist || \"\";\n    if (!r.releaseInfo && title.includes(\" - \")) {\n      const parts = title.split(\" - \");\n      artistName = artistName || parts[0];\n      title = parts.slice(1).join(\" - \");\n    }\n    const qTokens = term.toLowerCase().split(/\\s+/).filter(Boolean);\n    if (qTokens.length) {\n      const hay = ((artistName) + \" \" + (title)).toLowerCase();\n      if (!qTokens.every((t) => hay.includes(t))) { skipped = true; continue; }\n    }\n    addCover(\"discogs\", {\n      smallCoverUrl: r.smallCoverUrl || r.cover_image || null,\n      bigCoverUrl: r.bigCoverUrl || r.cover_image || null,\n      releaseInfo: {\n        title,\n        artist: artistName,\n        date: info.date || (info.year ? String(info.year) : \"\"),\n        label: info.label || \"\",\n        catalog: String(info.catalog || info.catno || \"\").replace(/^none$/i, \"\"),\n        tracks: info.tracks,\n        url: info.url || (info.uri ? \"https://www.discogs.com\" + info.uri : \"\"),\n      },\n    }, null, groups, seen);\n    n++;\n  }\n  g.page = page;\n  g.loaded = (g.loaded || 0) + n;\n  const hidden = Number(data.hidden) || 0;\n  const why = data.hiddenWhy && typeof data.hiddenWhy === \"object\" ? data.hiddenWhy : (hidden ? { \"not matching the search\": hidden } : {});\n  for (const [reason, count] of Object.entries(why)) {\n    for (let i = 0; i < count; i++) noteHidden(g.details, reason);\n  }\n  const added = g.grid.querySelectorAll(\"article.cover\").length - tilesBefore;\n  g.created = (g.created || 0) + added;\n  g.dropped = (g.dropped || 0) + hidden + (n - added);\n  g.countMode = skipped ? \"open\" : \"known\";\n  g.reportedTotal = Number(data.total) || Number(data.total_count) || 0;\n  g.reported = g.created + g.dropped;\n  g.next = skipped ? false : (!!data.next && n > 0);\n  reconcileCount(g);\n  setGroupStatus(groups, \"discogs\", \"ok\");\n  renderMore(g);\n}\n\nasync function doSearch(e) {\n  if (e) e.preventDefault();\n  const country = $(\"#country\").value;\n  const sources = selectedSourceIds();\n  const results = $(\"#results\");\n  if (sources.length > MAX_SOURCES) {\n    results.innerHTML = \"\";\n    results.appendChild(systemErrorEl(`No more than ${MAX_SOURCES} sources can be active at once`));\n    return;\n  }\n  if (!sources.length) {\n    results.innerHTML = '<div class=\"empty\">Select at least one source.</div>';\n    return;\n  }\n  let artist = \"\";\n  let album = \"\";\n  artist = $(\"#artist\").value.trim();\n  album = $(\"#album\").value.trim();\n  if (!artist && !album) {\n    results.innerHTML = '<div class=\"empty\">Enter an artist or album.</div>';\n    return;\n  }\n  results.innerHTML = \"\";\n\n  const serverSources = sources.filter((s) => s !== \"itunes\" && s !== \"discogs\");\n  const body = {\n    artist,\n    album,\n    country,\n    sources: serverSources,\n    resolution: state.resolution,\n  };\n  const groups = new Map();\n  groups.holdStatus = true;\n  groups.heldStatus = new Map();\n  groups.startedAt = Date.now();\n  const seen = new Map();\n  const ac = new AbortController();\n  const searchId = ++activeSearchId;\n  const cancelled = () => searchId !== activeSearchId;\n  let res;\n\n  activeSearch = { groups, seen, results, artist, album, country, sources, cancelled, resolution: state.resolution };\n\n  for (const asSourceId of sources) ensureGroup(groups, asSourceId, \"\");\n  sortGroups();\n\n  const itunesPromise = (sources.includes(\"itunes\") ? fetchItunesClient(1, { groups, seen, artist, album, country }, null) : Promise.resolve()).catch(() => {});\n  const discogsPromise = (sources.includes(\"discogs\") ? fetchDiscogsClient(1, { groups, seen, artist, album }, null) : Promise.resolve()).catch(() => {});\n\n  if (serverSources.length === 0) {\n    await Promise.allSettled([itunesPromise, discogsPromise]);\n    if (cancelled()) return;\n    if (!groups.size && !results.querySelector(\".source-group\")) {\n      results.innerHTML = '<div class=\"empty\">No results.</div>';\n    }\n    sortGroups();\n    await settleStatuses(groups);\n    if (cancelled()) return;\n    revealFetchedGroups(groups);\n    return;\n  }\n  try {\n    res = await fetch(\"/api/search\", {\n      method: \"POST\",\n      headers: { \"content-type\": \"application/json\" },\n      body: JSON.stringify(body),\n      signal: ac.signal,\n    });\n  } catch (err) {\n    if (cancelled() || (err && err.name === \"AbortError\")) return;\n    results.innerHTML = \"\";\n    results.appendChild(systemErrorEl(`Network error: ${err.message || err}`));\n    return;\n  }\n  if (!res.ok || !res.body) {\n    if (cancelled()) return;\n    results.innerHTML = \"\";\n    results.appendChild(systemErrorEl(`Search failed (HTTP ${res.status})`));\n    return;\n  }\n\n  const reader = res.body.getReader();\n  const decoder = new TextDecoder();\n  let buf = \"\";\n\n  while (true) {\n    let read;\n    try { read = await reader.read(); } catch { break; }\n    const { value, done } = read;\n    if (done) break;\n    buf += decoder.decode(value, { stream: true });\n    let idx;\n    while ((idx = buf.indexOf(\"\\n\")) >= 0) {\n      const line = buf.slice(0, idx);\n      buf = buf.slice(idx + 1);\n      if (!line.trim()) continue;\n      let msg;\n      try { msg = JSON.parse(line); } catch { continue; }\n      if (cancelled()) return;\n      handleLine(msg, activeSearch);\n    }\n  }\n\n  await Promise.allSettled([itunesPromise, discogsPromise]);\n  try {\n    const u = new URL(location.href);\n    if (artist) u.searchParams.set(\"artist\", artist);\n    if (album) u.searchParams.set(\"album\", album);\n    if (country) u.searchParams.set(\"country\", country);\n    if (sources.length) u.searchParams.set(\"sources\", sources.join(\",\"));\n    if (state.resolution) u.searchParams.set(\"resolution\", String(state.resolution));\n  } catch {}\n\n  if (cancelled()) return;\n  if (!groups.size && !results.querySelector(\".source-group\")) {\n    results.innerHTML = '<div class=\"empty\">No results.</div>';\n  }\n  sortGroups();\n  for (const g of groups.values()) {\n    if (!g.sourceId) continue;\n    renderMore(g);\n  }\n  await settleStatuses(groups);\n  if (cancelled()) return;\n  revealFetchedGroups(groups);\n}\n\nfunction escapeHtml(s) {\n  return String(s || \"\").replace(/[&<>\"']/g, (m) => ({\n    \"&\": \"&amp;\", \"<\": \"&lt;\", \">\": \"&gt;\", '\"': \"&quot;\", \"'\": \"&#39;\",\n  }[m]));\n}\n\nfunction safeHttps(u) {\n  try {\n    const h = new URL(u);\n    return h.protocol === \"https:\" ? u : null;\n  } catch {\n    return null;\n  }\n}\n\nasync function runAutocomplete(kind, term, limit, signal) {\n  const t = String(term || \"\").trim();\n  if (t.length < 2) return [];\n  const url = `/api/suggest?target=${encodeURIComponent(kind)}&query=${encodeURIComponent(t)}&country=${encodeURIComponent(state.country)}`;\n  try {\n    const r = await fetch(url, signal ? { signal } : undefined);\n    if (!r.ok) return [];\n    const data = await r.json();\n    const results = data.results || data || [];\n    return results.map((r) => ({\n      id: r.id || r.artist || r.album || \"\",\n      title: kind === \"artist\" ? (r.artist || r.album || \"\") : (r.album || r.artist || \"\"),\n      sub: kind === \"artist\" ? (r.album || \"\") : (r.artist || \"\"),\n      url: r.url || \"\",\n    }));\n  } catch (e) { return []; }\n}\n\nfunction setupAutocomplete(kind) {\n  const el = document.getElementById(kind);\n  const wrap = el ? el.closest(\"label\") : null;\n  if (!el || !wrap) return;\n  const ac = document.createElement(\"div\");\n  ac.className = \"autocomplete\";\n  ac.id = kind + \"-autocomplete\";\n  ac.setAttribute(\"role\", \"listbox\");\n  ac.setAttribute(\"aria-label\", kind === \"artist\" ? \"Artist suggestions\" : \"Album suggestions\");\n  wrap.appendChild(ac);\n  el.setAttribute(\"role\", \"combobox\");\n  el.setAttribute(\"aria-autocomplete\", \"list\");\n  el.setAttribute(\"aria-expanded\", \"false\");\n  el.setAttribute(\"aria-controls\", ac.id);\n  const hide = () => {\n    acSeq++;\n    if (acAbort) acAbort.abort();\n    acAbort = null;\n    ac.classList.remove(\"open\");\n    ac.innerHTML = \"\";\n    acItems = [];\n    acIdx = -1;\n    el.setAttribute(\"aria-expanded\", \"false\");\n    el.removeAttribute(\"aria-activedescendant\");\n  };\n  let debounce = null;\n  let acAbort = null;\n  let acSeq = 0;\n  let acItems = [];\n  let acIdx = -1;\n  let picking = false;\n  const syncActive = () => {\n    const rows = Array.from(ac.querySelectorAll(\".ac-item\"));\n    rows.forEach((row, i) => {\n      row.classList.toggle(\"active\", i === acIdx);\n      row.setAttribute(\"aria-selected\", i === acIdx ? \"true\" : \"false\");\n    });\n    if (rows[acIdx]) {\n      el.setAttribute(\"aria-activedescendant\", rows[acIdx].id);\n      rows[acIdx].scrollIntoView({ block: \"nearest\" });\n    }\n  };\n  const pick = (idx) => {\n    const it = acItems[idx];\n    if (!it) return;\n    picking = true;\n    el.value = it.title;\n    const otherKind = kind === \"artist\" ? \"album\" : \"artist\";\n    const otherEl = document.getElementById(otherKind);\n    if (otherEl && it.sub && !String(otherEl.value || \"\").trim()) otherEl.value = it.sub;\n    el.dispatchEvent(new Event(\"input\", { bubbles: true }));\n    hide();\n    picking = false;\n  };\n  el.addEventListener(\"input\", () => {\n    if (picking) return;\n    clearTimeout(debounce);\n    if (acAbort) acAbort.abort();\n    acAbort = null;\n    const mySeq = ++acSeq;\n    debounce = setTimeout(async () => {\n      const ctl = typeof AbortController !== \"undefined\" ? new AbortController() : null;\n      acAbort = ctl;\n      const list = await runAutocomplete(kind, el.value, undefined, ctl ? ctl.signal : undefined);\n      if (mySeq !== acSeq) return;\n      ac.innerHTML = \"\";\n      acItems = list;\n      acIdx = -1;\n      if (!list.length) { ac.classList.remove(\"open\"); el.setAttribute(\"aria-expanded\", \"false\"); return; }\n      list.forEach((item, i) => {\n        const row = document.createElement(\"div\");\n        row.className = \"ac-item\";\n        row.id = `${kind}-ac-${i}`;\n        row.setAttribute(\"role\", \"option\");\n        row.setAttribute(\"aria-selected\", \"false\");\n        const txt = document.createElement(\"div\");\n        txt.className = \"ac-text\";\n        txt.innerHTML = `<div class=\"ac-title\">${escapeHtml(item.title)}</div>` + (item.sub ? `<div class=\"ac-sub\">${escapeHtml(item.sub)}</div>` : \"\");\n        row.appendChild(txt);\n        row.addEventListener(\"mousedown\", (ev) => { ev.preventDefault(); pick(i); });\n        row.addEventListener(\"click\", (ev) => { ev.preventDefault(); pick(i); });\n        ac.appendChild(row);\n      });\n      ac.classList.add(\"open\");\n      el.setAttribute(\"aria-expanded\", \"true\");\n    }, 250);\n  });\n  el.addEventListener(\"keydown\", (e) => {\n    if (e.key === \"Tab\") { hide(); return; }\n    if (!ac.classList.contains(\"open\") || !acItems.length) { if (e.key === \"Escape\") hide(); return; }\n    if (e.key === \"ArrowDown\") { e.preventDefault(); acIdx = (acIdx + 1) % acItems.length; syncActive(); }\n    else if (e.key === \"ArrowUp\") { e.preventDefault(); acIdx = (acIdx - 1 + acItems.length) % acItems.length; syncActive(); }\n    else if (e.key === \"Enter\") { e.preventDefault(); pick(acIdx >= 0 ? acIdx : 0); }\n    else if (e.key === \"Escape\") hide();\n  });\n  el.addEventListener(\"blur\", () => { setTimeout(hide, 120); });\n  document.addEventListener(\"mousedown\", (e) => { if (!wrap.contains(e.target)) hide(); });\n}\n\nfunction hideAutocomplete() {\n  for (const kind of [\"artist\", \"album\"]) {\n    const el = document.getElementById(kind);\n    const wrap = el ? el.closest(\"label\") : null;\n    if (!wrap) continue;\n    const ac = wrap.querySelector(\".autocomplete\");\n    if (ac) { ac.classList.remove(\"open\"); ac.innerHTML = \"\"; }\n    if (el) {\n      el.setAttribute(\"aria-expanded\", \"false\");\n      el.removeAttribute(\"aria-activedescendant\");\n    }\n  }\n}\n\nfunction openPanel(which) {\n  const overlay = document.getElementById(\"panel-overlay\");\n  const title = document.getElementById(\"panel-title\");\n  const body = document.getElementById(\"panel-body\");\n  const closeBtn = document.getElementById(\"panel-close\");\n  if (!overlay || !title || !body) return;\n  let content = \"\";\n  let t = \"Help\";\n  if (which === \"privacy\") {\n    t = \"Privacy Policy\";\n    content = `<p>Artwork thumbnails are hot-linked from third-party services. Full-resolution images are opened directly from those services.</p><p>Search queries are sent directly from your browser to the selected source services.</p><p>No personal data is sold or shared.</p>`;\n  } else {\n    content = `<p>Artist and album are automatically populated from Last.fm. Source chips toggle individual services and can be preselected in settings.</p><p>The resolution field sets the minimum pixel size. Covers below this threshold are dimmed.</p><p>Hover over a cover to view release information, click it to select it for upload on Last.fm.</p><p>Images over Last.fm's 5 MB limit can be automatically compressed to 1400×1400.</p>`;\n  }\n  title.textContent = t;\n  body.innerHTML = content;\n  overlay.hidden = false;\n  if (closeBtn) closeBtn.onclick = () => { overlay.hidden = true; };\n  overlay.onclick = (e) => { if (e.target === overlay) overlay.hidden = true; };\n  bindPanelUi();\n}\n\nlet panelUiBound = false;\nfunction bindPanelUi() {\n  if (panelUiBound) return;\n  panelUiBound = true;\n  document.addEventListener(\"keydown\", (e) => {\n    if (e.key === \"Escape\") {\n      const o = document.getElementById(\"panel-overlay\");\n      if (o) o.hidden = true;\n    }\n  });\n}\n\nfunction setupAllAutocompletes() {\n  setupAutocomplete(\"artist\");\n  setupAutocomplete(\"album\");\n}\n\ndocument.addEventListener(\"click\", (e) => {\n  const img = e.target.closest(\"article.cover img\");\n  if (!img) return;\n  e.preventDefault();\n  e.stopPropagation();\n  const article = img.closest(\"article\");\n  const details = article.closest(\"details\");\n  const source = details ? (details.querySelector(\"summary .chip\") || {}).textContent || \"Unknown\" : \"Unknown\";\n  const anchor = article.querySelector(\"a\");\n  const url = (anchor && anchor.href) || img.currentSrc || img.src;\n  if (/^\\s*discogs/i.test(source) && window.BuiltinSearchEngine && window.BuiltinSearchEngine.discogsFullImage) {\n    window.BuiltinSearchEngine.discogsFullImage(url).then((full) => sendSelection(full || url, source));\n    return;\n  }\n  sendSelection(url, source);\n}, true);\n\nfunction sendSelection(url, source) {\n  if (window.parent && window.parent !== window) {\n    window.parent.postMessage({ type: \"LASTFM_ARTWORK_SELECTED\", url, source }, \"https://www.last.fm\");\n  } else if (window.opener && !window.opener.closed) {\n    window.opener.postMessage({ type: \"LASTFM_ARTWORK_SELECTED\", url, source }, \"https://www.last.fm\");\n    try { window.opener.focus(); } catch {}\n  } else {\n    window.open(safeHttps(url) || url, \"_blank\", \"noopener,noreferrer\");\n  }\n}\n\nasync function init() {\n  applyTheme();\n  let hadSavedSources = false;\n  if (!params.get(\"sources\")) {\n    try {\n      const raw = localStorage.getItem(\"builtinsearch-sources\");\n      if (raw !== null) {\n        hadSavedSources = true;\n        const saved = JSON.parse(raw);\n        if (Array.isArray(saved)) state.sources = saved.filter((s) => ALL_SOURCE_IDS.includes(s));\n      }\n    } catch {}\n  }\n  if (!params.get(\"country\")) {\n    try { const c = localStorage.getItem(\"builtinsearch-country\"); if (c) state.country = c; } catch {}\n  }\n  if (!COUNTRY_LABELS[state.country]) state.country = \"us\";\n  if (!params.get(\"resolution\")) {\n    try { const r = parseInt(localStorage.getItem(\"builtinsearch-resolution\") || \"0\", 10) || 0; if (r) state.resolution = r; } catch {}\n  }\n  try {\n    const r = await fetch(\"/api/info\");\n    if (r.ok) {\n      const info = await r.json();\n      if (info && info.configured) configured = info.configured;\n      if (info && Number.isFinite(info.maxSources) && info.maxSources > 0) {\n        MAX_SOURCES = Math.min(info.maxSources, ALL_SOURCE_IDS.length);\n      }\n    }\n  } catch {}\n  if (state.sources.length > MAX_SOURCES) {\n    state.sources = state.sources.slice(0, MAX_SOURCES);\n    try { localStorage.setItem(\"builtinsearch-sources\", JSON.stringify(state.sources)); } catch {}\n  }\n  if (!params.get(\"sources\") && !hadSavedSources) {\n    const base = window.BuiltinSearchEngine ? BUILTIN_DEFAULT_SOURCE_IDS : ALL_SOURCE_IDS;\n    state.sources = base.filter(sourceEnabled).slice(0, MAX_SOURCES);\n  }\n  renderSources();\n  renderCountries();\n  setupAllAutocompletes();\n  $(\"#artist\").value = state.artist;\n  $(\"#album\").value = state.album;\n  const resEl = $(\"#resolution\");\n  if (resEl) {\n    resEl.value = state.resolution ? String(state.resolution) : \"\";\n    resEl.addEventListener(\"change\", () => {\n      state.resolution = parseInt(resEl.value || \"0\", 10) || 0;\n      try { localStorage.setItem(\"builtinsearch-resolution\", String(state.resolution)); } catch {}\n      document.querySelectorAll(\"#results article.cover\").forEach((a) => {\n        const info = a._coverInfo;\n        applyResolution(a, info);\n      });\n    });\n  }\n  $(\"#country\").addEventListener(\"change\", () => {\n    state.country = $(\"#country\").value;\n    try { localStorage.setItem(\"builtinsearch-country\", state.country); } catch {}\n  });\n  $(\"#search-form\").addEventListener(\"submit\", doSearch);\n  const resultsEl = document.getElementById(\"results\");\n  if (resultsEl) resultsEl.addEventListener(\"click\", (e) => {\n    const btn = e.target.closest(\".more button[data-source-id]\");\n    if (!btn || btn.disabled) return;\n    const sourceId = btn.getAttribute(\"data-source-id\");\n    const page = parseInt(btn.getAttribute(\"data-page\"), 10) || 1;\n    loadSourcePage(sourceId, page);\n  });\n  $(\"#help-link\").addEventListener(\"click\", (e) => { e.preventDefault(); openPanel(\"help\"); });\n  $(\"#theme-link\").addEventListener(\"click\", (e) => {\n    e.preventDefault();\n    state.theme = state.theme === \"dark\" ? \"light\" : \"dark\";\n    try { localStorage.setItem(\"builtinsearch-theme\", state.theme); } catch {}\n    applyTheme();\n    pickerPost({ type: \"LASTFM_THEME\", theme: state.theme });\n  });\n  $(\"#privacy-link\").addEventListener(\"click\", (e) => { e.preventDefault(); openPanel(\"privacy\"); });\n\n  const headerEl = document.querySelector(\".topbar\");\n  const measureHeader = () => {\n    const sticky = window.innerHeight >= 700;\n    document.body.classList.toggle(\"sticky-header\", sticky);\n    const h = sticky && headerEl ? headerEl.offsetHeight : 0;\n    document.documentElement.style.setProperty(\"--header-height\", h ? h + \"px\" : \"0px\");\n  };\n  measureHeader();\n  window.addEventListener(\"resize\", measureHeader);\n  if (typeof ResizeObserver !== \"undefined\" && headerEl) {\n    new ResizeObserver(measureHeader).observe(headerEl);\n  }\n\n  const artistInput = document.getElementById(\"artist\");\n  if (artistInput) artistInput.focus();\n  if (state.artist || state.album) doSearch();\n\n  setupPickerControls();\n}\n\nfunction pickerPost(message, transfer) {\n  if (window.parent && window.parent !== window) {\n    window.parent.postMessage(message, \"https://www.last.fm\", transfer || []);\n  } else if (window.opener && !window.opener.closed) {\n    window.opener.postMessage(message, \"https://www.last.fm\", transfer || []);\n  }\n}\n\nfunction setupPickerControls() {\n  const controls = document.getElementById(\"builtin-controls\");\n  const skipBtn = document.getElementById(\"builtin-skip\");\n  const uploadBtn = document.getElementById(\"builtin-upload\");\n  const uploadInput = document.getElementById(\"builtin-upload-input\");\n  const closeBtn = document.getElementById(\"builtin-close\");\n  const embedded = window.parent && window.parent !== window;\n\n  if (closeBtn) closeBtn.hidden = !embedded;\n\n  if (closeBtn) closeBtn.addEventListener(\"click\", () => pickerPost({ type: \"LASTFM_BUILTIN_CLOSE\" }));\n\n  const canPost = !!(embedded || (window.opener && !window.opener.closed));\n\n  function setBatch(on) {\n    if (controls) controls.hidden = !canPost;\n    if (skipBtn) skipBtn.hidden = !on;\n    if (uploadBtn) uploadBtn.hidden = !canPost;\n  }\n  setBatch(false);\n\n  window.addEventListener(\"message\", (e) => {\n    if (e.source !== window.parent && e.source !== window.opener) return;\n    if (e.data && e.data.type === \"LASTFM_PICKER_MODE\") setBatch(!!e.data.batch);\n    if (e.data && e.data.type === \"LASTFM_THEME\" && (e.data.theme === \"dark\" || e.data.theme === \"light\")) {\n      state.theme = e.data.theme;\n      try { localStorage.setItem(\"builtinsearch-theme\", state.theme); } catch {}\n      applyTheme();\n    }\n  });\n\n  if (skipBtn) skipBtn.addEventListener(\"click\", () => {\n    setBatch(false);\n    pickerPost({ type: \"LASTFM_ARTWORK_SKIP\" });\n  });\n\n  if (uploadBtn && uploadInput) {\n    uploadBtn.addEventListener(\"click\", () => uploadInput.click());\n    uploadInput.addEventListener(\"change\", async () => {\n      const file = uploadInput.files && uploadInput.files[0];\n      uploadInput.value = \"\";\n      if (!file) return;\n      if (!/^image\\//i.test(file.type) && !/\\.(jpe?g|png|gif|webp|bmp|tiff?|avif|heic)$/i.test(file.name)) {\n        window.alert(\"That file is not an image.\");\n        return;\n      }\n      try {\n        const buffer = await file.arrayBuffer();\n        if (skipBtn) skipBtn.hidden = true;\n        pickerPost({\n          type: \"LASTFM_ARTWORK_FILE\",\n          name: file.name,\n          mime: file.type,\n          size: file.size,\n          source: \"Uploaded file\",\n          buffer,\n        }, [buffer]);\n      } catch (err) {\n        console.warn(\"Could not read file\", err);\n      }\n    });\n  }\n\n  if (embedded || window.opener) {\n    const announce = (attempt) => {\n      if (attempt > 8) return;\n      pickerPost({ type: \"LASTFM_PICKER_READY\" });\n      setTimeout(() => announce(attempt + 1), 900);\n    };\n    announce(0);\n  }\n}\n\ninit();\n\n</script>\n</body>\n</html>\n";

    const LS_XHR = new Map();
    const LS_ALLOWED_METHODS = ['GET', 'HEAD', 'POST'];
    let builtinStartWarned = false;

    function setBuiltinFrameSrc(frame, url) {
        const query = String(url).indexOf(BUILTIN_URL_PREFIX) === 0 ? String(url).slice(BUILTIN_URL_PREFIX.length) : '';
        BUILTIN.ready = false;
        clearTimeout(BUILTIN.readyTimer);
        frame.srcdoc = BUILTIN_SEARCH_HTML.replace('__MH_LS_QUERY__', () => query);
        BUILTIN.readyTimer = setTimeout(() => {
            if (BUILTIN.ready || BUILTIN.iframe !== frame) return;
            console.error('[MH] The built-in search did not start. The page may have blocked it. Set the search engine to covers.musichoarders.xyz in the Helper settings.');
            closeSearchWindow();
            if (!builtinStartWarned) {
                builtinStartWarned = true;
                window.alert('The built-in search could not start on this page.\n\nOpen the Helper settings and set the search engine to covers.musichoarders.xyz (Website).');
            }
        }, 10000);
    }

    function onBuiltinBridgeMessage(event) {
        if (!isBuiltinFrameEvent(event)) return;
        const d = event.data;
        if (!d || typeof d !== 'object') return;
        if (d.type === 'LASTFM_PICKER_READY') {
            BUILTIN.ready = true;
            return;
        }
        if (d.type === 'MH_LS_XHR_ABORT') {
            const handle = LS_XHR.get(d.id);
            if (handle) {
                try { handle.abort(); } catch (e) { mhDebug(e); }
                LS_XHR.delete(d.id);
            }
            return;
        }
        if (d.type !== 'MH_LS_XHR') return;
        const source = event.source;
        const reply = (payload) => {
            try {
                source.postMessage(Object.assign({ type: 'MH_LS_XHR_RESULT', id: d.id }, payload), '*');
            } catch (e) { mhDebug(e); }
        };
        const method = String(d.method || 'GET').toUpperCase();
        if (!/^https?:\/\//i.test(String(d.url)) || LS_ALLOWED_METHODS.indexOf(method) === -1) {
            reply({ ok: false, error: 'Blocked request' });
            return;
        }
        const headers = {};
        if (d.headers && typeof d.headers === 'object') {
            Object.keys(d.headers).forEach(k => {
                if (typeof d.headers[k] === 'string') headers[k] = d.headers[k];
            });
        }
        const fail = (message) => {
            LS_XHR.delete(d.id);
            reply({ ok: false, error: message });
        };
        try {
            const handle = GM_xmlhttpRequest({
                method,
                url: d.url,
                headers,
                data: typeof d.data === 'string' ? d.data : undefined,
                responseType: 'arraybuffer',
                anonymous: d.anonymous !== false,
                timeout: 45000,
                onload: (res) => {
                    LS_XHR.delete(d.id);
                    if (!res.status) {
                        reply({ ok: false, error: 'Network request failed' });
                        return;
                    }
                    reply({
                        ok: true,
                        status: res.status,
                        statusText: res.statusText || '',
                        headers: res.responseHeaders || '',
                        finalUrl: res.finalUrl || d.url,
                        body: res.response
                    });
                },
                onerror: () => fail('Network request failed'),
                ontimeout: () => fail('Request timed out'),
                onabort: () => LS_XHR.delete(d.id)
            });
            if (handle && typeof handle.abort === 'function') LS_XHR.set(d.id, handle);
        } catch (e) {
            fail(String(e && e.message || e));
        }
    }

    window.addEventListener('message', onBuiltinBridgeMessage);


    const BATCH = {
        active: false,
        auto: false,
        popup: null,
        watcher: null,
        user: null,
        queue: [],
        pending: null,
        done: new Set(),
        runDone: new Set(),
        uploaded: {},
        pages: {},
        skipped: new Set(),
        scope: null,
        pageKey: null,
        scanning: false,
        scanToken: 0,
        scanNext: 1,
        scanBy: null,
        scanPromise: null,
        scanProgress: null,
        lastScan: null,
        runId: 0,
        runPicks: 0,
        finishPending: false,
        openBlocked: false,
        resumeRun: false,
        single: false,
        stats: { uploaded: 0, failed: 0 }
    };

    const BATCH_ALIVE_MS = 8000;
    const BATCH_MAX_PARALLEL_UPLOADS = 6;
    const BATCH_RETRY_DELAYS_MS = [30000, 60000, 120000];
    const UPLOAD_STAGGER_MS = 800;

    const UI = { collapsed: null };

    function trimStatus(text) {
        return String(text == null ? '' : text).replace(/[.\s]+$/, '');
    }

    const TAB_ID = (() => {
        try {
            let id = sessionStorage.getItem('mh-batch-tab');
            if (!id) {
                id = Math.random().toString(36).slice(2) + Date.now().toString(36);
                sessionStorage.setItem('mh-batch-tab', id);
            }
            return id;
        } catch (e) { return 'tab'; }
    })();

    let nextUploadAt = 0;
    let activeUploads = 0;
    const uploadWaiters = [];
    let lastSelectionUrl = null;
    let lastSelectionAt = 0;

    const ALL_SOURCES = [
        'Amazon Music', 'Apple Music', 'Bandcamp', 'Beatport', 'BOOTH', 'Bugs', 'Deezer', 'Discogs',
        'Fanart.tv', 'FLO', 'Gaana', 'iTunes', 'KKBOX', 'KuGou', 'LINE MUSIC', 'Melon',
        'MusicBrainz', 'OTOTOY', 'Qobuz', 'Soulseek', 'Spotify', 'THWiki', 'TIDAL', 'VGMdb', 'SoundCloud'
    ];

    function sourceListForEngine(engine) {
        return engine === 'builtin' ? BUILTIN_SOURCES : ALL_SOURCES;
    }

    function savedSourcesForEngine(config, engine) {
        const key = engine === 'builtin' ? 'builtinSources' : 'websiteSources';
        const fallback = engine === 'builtin' ? DEFAULT_BUILTIN_SOURCES : DEFAULT_WEBSITE_SOURCES;
        const list = Array.isArray(config[key]) ? config[key] : (Array.isArray(config.sources) ? config.sources : fallback);
        const allowed = sourceListForEngine(engine);
        return list.filter(source => allowed.includes(source));
    }

    function createSourceSlug(sourceName) {
        return sourceName.replace(/[^a-zA-Z0-9_]/g, '_');
    }

    const $mh = (s, r = document) => r.querySelector(s);
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const esc = s => String(s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
    const escapeRegExp = str => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    async function getImageDimensions(blob) {
        return new Promise((resolve) => {
            if (!blob || blob.size === 0) {
                resolve({ width: 0, height: 0 });
                return;
            }
            const img = new Image();
            img.onload = () => {
                URL.revokeObjectURL(img.src);
                resolve({ width: img.width, height: img.height });
            };
            img.onerror = () => {
                URL.revokeObjectURL(img.src);
                resolve({ width: 0, height: 0 });
            };
            img.src = URL.createObjectURL(blob);
        });
    }

    async function compressImage(blob, maxSizeMB = 5, forceResize = true, targetMimeType = 'image/jpeg') {
        const sizeInMB = blob.size / (1024 * 1024);

        if (!forceResize && sizeInMB <= maxSizeMB && blob.type === targetMimeType) {
            return { blob, wasModified: false };
        }

        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');

                let width = img.width;
                let height = img.height;
                const maxDimension = 1400;

                if (forceResize && (width > maxDimension || height > maxDimension)) {
                    if (width > height) {
                        height = (height / width) * maxDimension;
                        width = maxDimension;
                    } else {
                        width = (width / height) * maxDimension;
                        height = maxDimension;
                    }
                }

                canvas.width = width;
                canvas.height = height;
                ctx.drawImage(img, 0, 0, width, height);

                let quality = 0.92;
                const originalBlob = blob;

                const tryCompress = () => {
                    canvas.toBlob((compressedBlob) => {
                        if (!compressedBlob) {
                            reject(new Error('Compression failed'));
                            return;
                        }

                        const compressedSizeMB = compressedBlob.size / (1024 * 1024);

                        if (compressedSizeMB > maxSizeMB && quality > 0.5) {
                            quality -= 0.05;
                            tryCompress();
                        } else {
                            const wasModified = originalBlob.size > compressedBlob.size + 1024 || originalBlob.type !== compressedBlob.type;
                            resolve({ blob: compressedBlob, wasModified });
                        }
                    }, targetMimeType, quality);
                };

                tryCompress();
            };

            img.onerror = () => reject(new Error('Failed to load image for compression'));
            img.src = URL.createObjectURL(blob);
        });
    }

    const SOURCE_ID_MAP = {
        'Amazon Music': 'amazon',
        'Apple Music': 'apple',
        'Bandcamp': 'bandcamp',
        'Beatport': 'beatport',
        'BOOTH': 'booth',
        'Bugs': 'bugs',
        'Deezer': 'deezer',
        'Discogs': 'discogs',
        'Fanart.tv': 'fanarttv',
        'FLO': 'flo',
        'Gaana': 'gaana',
        'iTunes': 'itunes',
        'KKBOX': 'kugou',
        'KuGou': 'kugou',
        'LINE MUSIC': 'linemusic',
        'Melon': 'melon',
        'MusicBrainz': 'musicbrainz',
        'OTOTOY': 'ototoy',
        'Qobuz': 'qobuz',
        'Soulseek': 'soulseek',
        'Spotify': 'spotify',
        'THWiki': 'thwiki',
        'TIDAL': 'tidal',
        'VGMdb': 'vgmdb',
        'SoundCloud': 'soundcloud',
        'Last.fm': 'lastfm'
    };

    function encodeSources(list) {
        return list.map(s => SOURCE_ID_MAP[s] || String(s).toLowerCase().replace(/[^a-z0-9]/g, '')).join(',');
    }

    function parseStored(raw) {
        if (!raw) return {};
        if (typeof raw !== 'string') return raw;
        try { return JSON.parse(raw) || {}; } catch (e) { return {}; }
    }

    async function saveConfig() {
        await GM_setValue('mh_config', JSON.stringify(MH_CONFIG));
    }

    async function loadConfig() {
        const storedConfig = await GM_getValue('mh_config');
        let loadedConfig = parseStored(storedConfig);
        MH_CONFIG = Object.assign({}, DEFAULT_CONFIG, loadedConfig);

        let configChanged = false;
        if (MH_CONFIG.searchEngine !== 'website' && MH_CONFIG.searchEngine !== 'builtin') {
            MH_CONFIG.searchEngine = 'builtin';
            configChanged = true;
        }
        if (!Array.isArray(MH_CONFIG.builtinSources)) {
            MH_CONFIG.builtinSources = DEFAULT_BUILTIN_SOURCES.slice();
            configChanged = true;
        }
        if (!Array.isArray(MH_CONFIG.websiteSources)) {
            MH_CONFIG.websiteSources = Array.isArray(loadedConfig.sources)
                ? loadedConfig.sources.slice()
                : DEFAULT_WEBSITE_SOURCES.slice();
            configChanged = true;
        }
        MH_CONFIG.sources = savedSourcesForEngine(MH_CONFIG, MH_CONFIG.searchEngine);

        if (!MH_CONFIG.hasOwnProperty('compressImages')) {
            MH_CONFIG.compressImages = DEFAULT_CONFIG.compressImages;
        }

        if (!MH_CONFIG.hasOwnProperty('animate')) {
            MH_CONFIG.animate = DEFAULT_CONFIG.animate;
        }

        if (!MH_CONFIG.country) {
            MH_CONFIG.country = DEFAULT_CONFIG.country;
        }

        if (MH_CONFIG.theme !== 'dark' && MH_CONFIG.theme !== 'light' && MH_CONFIG.theme !== 'auto') {
            MH_CONFIG.theme = 'auto';
        }

        if (MH_CONFIG.hasOwnProperty('autoHighlightMissing')) {
            delete MH_CONFIG.autoHighlightMissing;
        }

        if (!MH_CONFIG.hasOwnProperty('startCollapsedBatch')) {
            MH_CONFIG.startCollapsedBatch = DEFAULT_CONFIG.startCollapsedBatch;
        }

        if (!MH_CONFIG.hasOwnProperty('themeMigratedToAuto')) {
            if (MH_CONFIG.theme === 'light') MH_CONFIG.theme = 'auto';
            MH_CONFIG.themeMigratedToAuto = true;
            configChanged = true;
        }
        if (!MH_CONFIG.batchPagesDefault3) {
            if ([9, 10].includes(MH_CONFIG.batchPages)) MH_CONFIG.batchPages = 3;
            MH_CONFIG.batchPagesDefault3 = true;
            configChanged = true;
        }
        if (!MH_CONFIG.batchPagesDefault6) {
            if (MH_CONFIG.batchPages === 3) MH_CONFIG.batchPages = 6;
            MH_CONFIG.batchPagesDefault6 = true;
            configChanged = true;
        }
        if (!MH_CONFIG.openCovDefaultOn) {
            MH_CONFIG.openCovInstead = true;
            MH_CONFIG.openCovDefaultOn = true;
            configChanged = true;
        }

        if (!storedConfig || configChanged) await saveConfig();
    }

    let batchStateScope = null;

    function pageScopeKey() {
        const scope = getBatchScope();
        return scope ? scope.key : null;
    }

    async function loadBatchState() {
        try {
            const raw = await GM_getValue(BATCH_STATE_KEY);
            const state = parseStored(raw);
            const fresh = Date.now() - (state.lastAlive || 0) < BATCH_ALIVE_MS;
            const ownedHere = !state.owner || state.owner === TAB_ID;
            const pageScope = pageScopeKey();
            const sameScope = !pageScope || !state.scope || state.scope === pageScope;
            batchStateScope = sameScope ? (state.scope || null) : pageScope;
            BATCH.active = sameScope && !!state.active && fresh && ownedHere && !state.busy;
            BATCH.done = new Set(Array.isArray(state.done) ? state.done : []);
            BATCH.runDone = new Set(sameScope && Array.isArray(state.runDone) ? state.runDone : []);
            BATCH.uploaded = state.uploaded || {};
            BATCH.pages = state.pages || {};
            BATCH.skipped = new Set(sameScope && Array.isArray(state.skipped) ? state.skipped : []);
            BATCH.stats = Object.assign({ uploaded: 0, failed: 0 }, sameScope ? (state.stats || {}) : {});
            if ((!sameScope || (state.active && !BATCH.active)) && (ownedHere || !fresh)) await saveBatchState();
            syncBatchHeartbeat();
        } catch (e) {
            console.warn('[MH] Could not load batch state:', e);
        }
    }

    let batchHeartbeat = null;

    function syncBatchHeartbeat() {
        if (BATCH.active && !batchHeartbeat) {
            batchHeartbeat = setInterval(() => {
                if (BATCH.active) saveBatchState();
            }, 2000);
        } else if (!BATCH.active && batchHeartbeat) {
            clearInterval(batchHeartbeat);
            batchHeartbeat = null;
        }
    }

    async function saveBatchState() {
        syncBatchHeartbeat();
        try {
            await GM_setValue(BATCH_STATE_KEY, JSON.stringify({
                    active: BATCH.active,
                    lastAlive: Date.now(),
                    owner: TAB_ID,
                    scope: (BATCH.scope && BATCH.scope.key) || batchStateScope,
                    busy: !!(BATCH.auto || BATCH.scanning || BATCH.pending),
                    done: Array.from(BATCH.done),
                    runDone: Array.from(BATCH.runDone),
                    uploaded: BATCH.uploaded,
                    pages: BATCH.pages,
                    skipped: Array.from(BATCH.skipped),
                    stats: BATCH.stats
            }));
        } catch (e) {
            console.warn('[MH] Could not save batch state:', e);
        }
    }

    function buildMhUrl({ artist, album }, opts = {}) {
        const params = new URLSearchParams();
        const cfg = Object.assign({}, MH_CONFIG, opts || {});

        if (cfg.theme) params.set('theme', cfg.theme === 'auto' ? panelTheme() : cfg.theme);
        if (cfg.resolution) params.set('resolution', cfg.resolution);
        if (cfg.sources && cfg.sources.length) params.set('sources', encodeSources(cfg.sources));
        if (cfg.country) params.set('country', cfg.country.toLowerCase());
        if (artist) params.set('artist', artist);
        if (album) params.set('album', album);

        params.set('remote.port', 'browser');
        if (cfg.remoteAgent) params.set('remote.agent', cfg.remoteAgent);
        if (opts.remoteText) params.set('remote.text', opts.remoteText);

        if (cfg.searchEngine === 'builtin') {
            return BUILTIN_URL_PREFIX + params.toString();
        }

        return `https://covers.musichoarders.xyz/?${params.toString()}`;
    }

    function isMissingArtwork(element) {
        if (!element) return false;

        const src = element.src || element.dataset?.src || '';

        const placeholderPatterns = [
            '/defaults/images/album/default_album_300_3.png',
            '/defaults/images/album/default_album_',
            '2a96cbd8b46e442fc41c2b86b821562f.png',
            '2a96cbd8b46e442fc41c2b86b821562f.jpg',
            'c6f59c1e5e7240a4c0d427abd71f3dbb.png',
            'c6f59c1e5e7240a4c0d427abd71f3dbb.jpg',
            'c6f59c1e5e7240a4c0d427abd71f3dbb',
            'default_album'
        ];

        return placeholderPatterns.some(pattern => src.includes(pattern));
    }

    function decodeLastFmSegment(segment) {
        if (!segment) return '';
        try {
            let decoded = decodeURIComponent(segment.replace(/\+/g, '%20'));
            if (/%[0-9a-f]{2}/i.test(decoded)) {
                try { decoded = decodeURIComponent(decoded); } catch (e) { mhDebug(e); }
            }
            return decoded;
        } catch {
            return segment.replace(/\+/g, ' ');
        }
    }

    function normalizeAlbumUrl(href) {
        if (!href) return null;
        try {
            const u = new URL(href, location.origin);
            if (u.hostname !== 'www.last.fm') return null;

            const noRedirect = /\/\+noredirect(?=\/|$)/i.test(u.pathname);
            const path = u.pathname.replace(/\/\+noredirect(?=\/|$)/i, '').split('/+')[0].replace(/\/+$/, '');
            const parts = path.split('/').filter(Boolean);
            const musicIndex = parts.indexOf('music');
            if (musicIndex === -1 || parts.length < musicIndex + 3) return null;

            const albumParts = parts.slice(musicIndex);
            if (albumParts.includes('_')) return null;
            if (noRedirect) albumParts.splice(1, 0, '+noredirect');

            return 'https://www.last.fm/' + albumParts.join('/');
        } catch {
            return null;
        }
    }

    function splitAlbumUrl(albumUrl) {
        try {
            const parts = new URL(albumUrl).pathname.split('/').filter(Boolean).filter(p => p.toLowerCase() !== '+noredirect');
            const musicIndex = parts.indexOf('music');
            return {
                artist: decodeLastFmSegment(parts[musicIndex + 1] || ''),
                album: decodeLastFmSegment(parts[musicIndex + 2] || '')
            };
        } catch {
            return { artist: '', album: '' };
        }
    }

    function libraryFilterParams(search) {
        const source = new URLSearchParams(search);
        const filters = new URLSearchParams();
        ['date_preset', 'from', 'rangetype', 'to'].forEach(name => {
            const value = source.get(name);
            if (value) filters.set(name, value);
        });
        return filters;
    }

    function getBatchScope(pathname = location.pathname, search = location.search) {
        const parts = pathname.split('/').filter(Boolean).filter(p => p.toLowerCase() !== '+noredirect');
        const lower = parts.map(p => p.toLowerCase());
        const filterKey = libraryFilterParams(search).toString();
        const filterQuery = filterKey ? `${filterKey}&` : '';

        if (lower[0] === 'user' && parts[1]) {
            const user = decodeLastFmSegment(parts[1]);
            if (lower[2] === 'library' && lower[3] === 'music' && parts[4] && !parts[4].startsWith('+') &&
                (parts.length === 5 || parts[5].startsWith('+'))) {
                const artist = decodeLastFmSegment(parts[4]);
                return {
                    type: 'userArtist',
                    user,
                    artist,
                    key: `userartist:${user}:${artist}:${filterKey}`.toLowerCase(),
                    label: artist,
                    tooltip: `${user} · ${artist}`,
                    noun: 'albums',
                    startHint: 'Start batch mode to scan this artist’s albums and pick artwork album by album',
                    emptyHint: 'Start to scan this artist’s albums in this library',
                    pageUrl: page => `https://www.last.fm/user/${encodeURIComponent(user)}/library/music/${parts[4]}/+albums?${filterQuery}page=${page}`
                };
            }
            const section = lower[2] === 'library' ? (lower[3] || '') : '';
            const listPath = section === 'albums' ? 'library/albums' : 'library';
            return {
                type: 'library',
                user,
                artist: null,
                key: `library:${user}:${section}:${filterKey}`.toLowerCase(),
                label: user,
                tooltip: `${user}’s library`,
                noun: 'library',
                startHint: 'Start batch mode to scan this library and pick artwork album by album',
                emptyHint: parts.length === 2 ? 'Start to scan recent tracks' : 'Start to scan this library',
                pageUrl: page => `https://www.last.fm/user/${encodeURIComponent(user)}/${listPath}?${filterQuery}page=${page}`
            };
        }

        if (lower[0] === 'music' && parts[1] && !parts[1].startsWith('+') &&
            (parts.length === 2 || (parts.length === 3 && lower[2] === '+albums'))) {
            const artist = decodeLastFmSegment(parts[1]);
            const order = new URLSearchParams(search).get('order') || '';
            return {
                type: 'artist',
                user: null,
                artist,
                order,
                key: `artist:${artist}:${order}`.toLowerCase(),
                label: artist,
                tooltip: `${artist} · albums`,
                noun: 'albums',
                startHint: 'Start batch mode to scan this artist’s albums and pick artwork album by album',
                emptyHint: 'Start to scan this artist’s albums',
                pageUrl: page => `https://www.last.fm/music/${parts[1]}/+albums?${order ? `order=${encodeURIComponent(order)}&` : ''}page=${page}`
            };
        }

        return null;
    }

    function isBatchListingPath() {
        const scope = getBatchScope();
        if (!scope) return false;
        return scope.type === 'library' ? isUserLibraryPath(location.pathname) : true;
    }

    function collectScopeAlbums(doc) {
        const albums = collectAlbumsFromDocument(doc);
        const scope = BATCH.scope;
        if (!scope || !scope.artist) return albums;
        const wanted = scope.artist.toLowerCase();
        return albums.filter(album => (album.artist || '').toLowerCase() === wanted);
    }

    function isUserLibraryPath(pathname = location.pathname) {
        return /^\/user\/[^/]+\/library(?:\/|$)/i.test(pathname);
    }

    function getCoverImageFromContainer(container) {
        if (!container) return null;
        return container.querySelector('td.chartlist-image img') ||
               container.querySelector('.cover-art img') ||
               container.querySelector('.grid-items-cover-image img') ||
               container.querySelector('.grid-items-cover-image-image') ||
               container.querySelector('img');
    }

    function getAlbumUrlFromContainer(container) {
        if (!container) return null;

        const selectors = [
            'td.chartlist-image a[href*="/music/"]',
            '.cover-art a[href*="/music/"]',
            'a.js-link-block-cover-link[href*="/music/"]',
            'a.cover-art[href*="/music/"]',
            '.grid-items-cover-image a[href*="/music/"]',
            'a.link-block-target[href*="/music/"]',
            'td.chartlist-name a[href*="/music/"]'
        ];

        for (const selector of selectors) {
            const link = container.querySelector(selector);
            const albumUrl = normalizeAlbumUrl(link && link.getAttribute('href'));
            if (albumUrl) return albumUrl;
        }

        for (const link of container.querySelectorAll('a[href*="/music/"]')) {
            const albumUrl = normalizeAlbumUrl(link.getAttribute('href'));
            if (albumUrl) return albumUrl;
        }

        return null;
    }

    function collectAlbumsFromDocument(doc) {
        const found = new Map();

        const addRow = (row) => {
            const albumUrl = getAlbumUrlFromContainer(row);
            if (!albumUrl || found.has(albumUrl)) return;

            const img = getCoverImageFromContainer(row);
            const info = splitAlbumUrl(albumUrl);

            found.set(albumUrl, {
                albumUrl,
                artist: info.artist,
                album: info.album,
                coverUrl: img ? (img.getAttribute('src') || img.src || '') : '',
                missing: isMissingArtwork(img)
            });
        };

        const rows = doc.querySelectorAll('tr.chartlist-row, .chartlist-row, .grid-items-item, .resource-list--release-list-item, .album-item, .recs-feed-item');
        rows.forEach(addRow);

        if (!rows.length) {
            doc.querySelectorAll('td.chartlist-image, .cover-art, .grid-items-cover-image').forEach(el => {
                const container = el.closest('tr, .chartlist-row, li, .grid-items-item') || el.parentElement;
                if (container) addRow(container);
            });
        }

        return Array.from(found.values());
    }

    function clampBatchPages(value) {
        const parsed = parseInt(value, 10);
        if (Number.isNaN(parsed)) return 6;
        return Math.max(1, Math.min(50, parsed));
    }

    function visibleQueue() {
        const onlyMissing = MH_CONFIG.batchOnlyMissing !== false;
        const hideUploaded = MH_CONFIG.hideUploadedNextRun !== false;
        return BATCH.queue.filter(item => {
            if (hideUploaded && (item.done || BATCH.done.has(item.albumUrl)) && !BATCH.runDone.has(item.albumUrl) && item.status !== 'uploading') return false;
            return true;
        }).filter(item =>
            item.done ||
            item.status === 'uploading' ||
            item.status === 'searching' ||
            !onlyMissing ||
            item.missing
        );
    }

    function uploadedPageUrl(albumUrl) {
        const stored = BATCH.pages[albumUrl];
        if (stored && /\/\+images\/[0-9a-f]{32}/i.test(stored)) return stored;
        return String(albumUrl).replace(/\/+$/, '') + '/+images';
    }

    function openItemPage(item) {
        if (!item || !item.albumUrl) return;
        if (item.done || item.status === 'done') {
            openUploadedPage(item.albumUrl);
            return;
        }
        window.open(String(item.albumUrl).replace(/\/+$/, '') + '/+images/upload', '_blank', 'noopener');
    }

    function openUploadedPage(albumUrl) {
        if (!albumUrl) return;
        window.open(uploadedPageUrl(albumUrl), '_blank', 'noopener');
    }

    function ensureBatchItem(albumUrl, opts = {}) {
        let item = BATCH.queue.find(candidate => candidate.albumUrl === albumUrl);
        if (!item) {
            const info = splitAlbumUrl(albumUrl);
            item = {
                albumUrl,
                artist: info.artist,
                album: info.album,
                coverUrl: opts.coverUrl || '',
                missing: true,
                status: 'idle',
                error: null,
                done: BATCH.done.has(albumUrl)
            };
            BATCH.queue.push(item);
        }
        if (BATCH.done.has(item.albumUrl)) item.done = true;
        return item;
    }

    function restingStatus(item) {
        return BATCH.skipped.has(item.albumUrl) ? 'skipped' : 'idle';
    }

    function mergeBatchQueue(found) {
        let added = 0;
        if (!Array.isArray(found)) return added;
        for (const entry of found) {
            if (!entry || !entry.albumUrl) continue;
            const existing = BATCH.queue.find(candidate => candidate.albumUrl === entry.albumUrl);
            if (existing) {
                if (!existing.coverUrl && entry.coverUrl) existing.coverUrl = entry.coverUrl;
                if (existing.missing === undefined) existing.missing = entry.missing;
                else if (existing.missing && entry.missing === false && existing.status !== 'uploading' && existing.status !== 'searching') {
                    existing.missing = false;
                    if (entry.coverUrl) existing.coverUrl = entry.coverUrl;
                }
                if (BATCH.done.has(existing.albumUrl)) existing.done = true;
                continue;
            }
            const item = Object.assign({ status: 'idle', error: null, done: false }, entry);
            item.done = BATCH.done.has(item.albumUrl);
            if (item.done) item.status = 'done';
            else if (BATCH.skipped.has(item.albumUrl)) item.status = 'skipped';
            BATCH.queue.push(item);
            added++;
        }
        return added;
    }

    function refreshBatchQueueView() {
        if (BATCH.scope && isBatchListingPath()) mergeBatchQueue(collectScopeAlbums(document));
        renderBatchQueue();
    }

    function getUploadUrlFromElement(element) {
    try {
        const container = element.closest('tr') ||
                          element.closest('.chartlist-row') ||
                          element.closest('.album-item') ||
                          element.closest('.grid-items-item') ||
                          element.closest('.grid-items-item-main-text') ||
                          element.closest('.resource-list--release-list-item') ||
                          element.closest('.recs-feed-item') ||
                          element.closest('li') ||
                          element.closest('section');

        if (!container) return null;

        let albumLink = null;
        let hasTrackLink = false;
        const allLinks = container.querySelectorAll('a[href*="/music/"]');

        for (const link of allLinks) {
            const href = link.getAttribute('href');
            if (!href) continue;

            if (href.includes('/_/')) {
                hasTrackLink = true;
                continue;
            }

            const pathParts = href.split('/').filter(Boolean);
            const musicIndex = pathParts.findIndex(p => p === 'music');

            if (musicIndex >= 0 && pathParts.length >= musicIndex + 3) {
                albumLink = link;
                break;
            }
        }

        if (albumLink) {
            const href = albumLink.getAttribute('href');
            if (!href) return null;

            let cleanHref = href.split('#')[0].split('?')[0].replace(/\/$/, '');
            if (cleanHref.startsWith('/')) {
                cleanHref = 'https://www.last.fm' + cleanHref;
            }

            const pathParts = cleanHref.split('/').filter(Boolean);
            const musicIndex = pathParts.indexOf('music');

            if (musicIndex >= 0 && pathParts.length >= musicIndex + 3) {
                const albumPath = pathParts.slice(musicIndex).join('/');
                return `https://www.last.fm/${albumPath}/+images/upload`;
            }
        }

        if (!albumLink && !hasTrackLink) {
            const albumTitleLink = container.querySelector('a.link-block-target');
            if (albumTitleLink) {
                let href = albumTitleLink.getAttribute('href');
                if (href) {
                    let cleanHref = href.split('#')[0].split('?')[0].replace(/\/$/, '');
                    if (cleanHref.startsWith('/')) {
                        cleanHref = 'https://www.last.fm' + cleanHref;
                    }

                    const pathParts = cleanHref.split('/').filter(Boolean);
                    const musicIndex = pathParts.indexOf('music');

                    if (musicIndex >= 0 && pathParts.length >= musicIndex + 3) {
                        const albumPath = pathParts.slice(musicIndex).join('/');
                        return `https://www.last.fm/${albumPath}/+images/upload`;
                    }
                }
            }

            const currentPath = window.location.pathname;
            if (currentPath.includes('/+albums')) {
                const pathParts = currentPath.split('/').filter(Boolean);
                const musicIndex = pathParts.indexOf('music');

                if (musicIndex >= 0 && pathParts.length > musicIndex + 1) {
                    const artistName = pathParts[musicIndex + 1];

                    const albumNameElement = container.querySelector('.link-block-target');
                    if (albumNameElement) {
                        const albumName = albumNameElement.textContent.trim();
                        if (albumName) {
                            const encodedAlbum = encodeURIComponent(albumName).replace(/%20/g, '+');
                            return `https://www.last.fm/music/${artistName}/${encodedAlbum}/+images/upload`;
                        }
                    }
                }
            }
        }

        if (!albumLink && hasTrackLink) {
            for (const link of allLinks) {
                const href = link.getAttribute('href');
                if (!href || href.includes('/_/')) continue;

                const pathParts = href.split('/').filter(Boolean);
                const musicIndex = pathParts.findIndex(p => p === 'music');

                if (musicIndex >= 0 && pathParts.length === musicIndex + 2) {
                    let cleanHref = href.split('#')[0].split('?')[0].replace(/\/$/, '');
                    if (cleanHref.startsWith('/')) {
                        cleanHref = 'https://www.last.fm' + cleanHref;
                    }
                    return `${cleanHref}/+albums`;
                }
            }
        }

        return null;

    } catch (e) {
        console.warn('[MH] Error getting upload URL:', e);
        return null;
    }
}
function addMissingArtworkIndicator(element, uploadUrl) {
    if (element.dataset.missingIndicatorAdded) return;
    element.dataset.missingIndicatorAdded = 'true';

    let container = element.closest('.cover-art') ||
                    element.closest('.album-cover-art') ||
                    element.closest('.header-new-background-image') ||
                    element.closest('.chartlist-image') ||
                    element.closest('.grid-items-cover-image') ||
                    element.closest('.resource-list--release-list-item-preview') ||
                    element.closest('.recs-feed-cover-image') ||
                    element.closest('.layout-image') ||
                    element.parentElement;

    if (!container) return;

    ensurePanelStyles();

    const position = window.getComputedStyle(container).position;
    if (position === 'static') {
        container.style.position = 'relative';
    }

    const borderOverlay = document.createElement('div');
    borderOverlay.className = 'mh-missing-border';

    const badge = document.createElement('div');
    badge.className = 'mh-missing-badge';
    badge.textContent = '+';
    badge.title = 'Missing Artwork - Click to upload';
    badge.dataset.uploadUrl = uploadUrl;

    const albumUrl = normalizeAlbumUrl(uploadUrl);
    let state = 'idle';
    if (albumUrl && BATCH.done.has(albumUrl)) {
        state = 'done';
        badge.textContent = '✓';
        badge.title = 'Uploaded · click to view on Last.fm';
        badge.dataset.mhBatchDone = 'true';
    } else if (BATCH.active) {
        badge.title = 'Batch mode - click to choose artwork';
    }
    badge.dataset.mhState = state;
    borderOverlay.dataset.mhState = state;

    container.appendChild(borderOverlay);
    container.appendChild(badge);
}

    function scanPageForMissingArtwork(force = false) {
    if (!MH_CONFIG.showMissingIndicators && !force && !BATCH.active) {
        return;
    }

    const allImages = Array.from(document.querySelectorAll('img[src*="lastfm"]'));

    const coverImages = allImages.filter(img => {
        const classList = img.className || '';
        const parentClass = img.parentElement?.className || '';

        const isAvatar = classList.includes('avatar') ||
                         parentClass.includes('avatar') ||
                         img.closest('.avatar');

        if (isAvatar) return false;

        const isAlbumCover = classList.includes('cover-art') ||
                             classList.includes('album-cover') ||
                             classList.includes('chartlist-image') ||
                             classList.includes('grid-items-cover-image-image') ||
                             classList.includes('resource-list--release-list-item-preview-image') ||
                             classList.includes('layout-image-image') ||
                             parentClass.includes('cover-art') ||
                             parentClass.includes('album') ||
                             parentClass.includes('chartlist-image') ||
                             parentClass.includes('grid-items-cover-image') ||
                             parentClass.includes('resource-list--release-list-item-preview') ||
                             parentClass.includes('layout-image');

        const hasAlbumContainer = img.closest('.cover-art') ||
                                  img.closest('.album-cover-art') ||
                                  img.closest('.chartlist-image') ||
                                  img.closest('.grid-items-cover-image') ||
                                  img.closest('.header-new-background-image') ||
                                  img.closest('.resource-list--release-list-item-preview') ||
                                  img.closest('.recs-feed-cover-image');

        const parentRow = img.closest('tr');
        if (parentRow) {
            const hasMusicLink = parentRow.querySelector('a[href*="/music/"]');
            if (hasMusicLink) return true;
        }

        return isAlbumCover || hasAlbumContainer;
    });

    coverImages.forEach(img => {
        if (img.dataset.missingIndicatorAdded) {
            return;
        }

        const isMissing = isMissingArtwork(img);
        if (isMissing) {
            const uploadUrl = getUploadUrlFromElement(img);
            if (uploadUrl) {
                addMissingArtworkIndicator(img, uploadUrl);
            }
        }
    });

    if (BATCH.active) applyBatchModeStyles();
}

    function isUploadPath(pathname = location.pathname) {
        if (/\/settings\/profile\/images\/upload(\/|$|\?)/i.test(pathname)) {
            return true;
        }

        if (!/\/\+images\/upload(\/|$|\?)/i.test(pathname)) {
            return false;
        }

        const parts = pathname.split('/').filter(Boolean);
        const musicIndex = parts.indexOf('music');

        if (musicIndex === -1) {
            return false;
        }

        const imagesIndex = parts.indexOf('+images');
        if (imagesIndex === -1) return false;

        const segmentsBetween = imagesIndex - musicIndex - 1;
        return segmentsBetween >= 1;
    }

    function isArtistUploadPath(pathname = location.pathname) {
        return /^\/music\/[^/]+\/\+images\/upload(\/|$)/i.test(pathname);
    }

    function extractArtistAlbum() {
        try {
            if (isArtistUploadPath()) {
                const artistPart = location.pathname.split('/').filter(Boolean)[1];
                return { artist: decodeLastFmSegment(artistPart), album: '' };
            }

            const metaArtist = document.querySelector('meta[property="music:musician"], meta[name="music:musician"]')?.content;
            const metaOgTitle = document.querySelector('meta[property="og:title"], meta[name="og:title"]')?.content;

            if (metaArtist && metaOgTitle) {
                let artist = metaArtist.trim();
                let album = metaOgTitle.trim();

                const byArtistPattern = new RegExp(` by ${escapeRegExp(artist)}`, 'i');
                if (byArtistPattern.test(album)) {
                    album = album.replace(byArtistPattern, '').trim();
                } else {
                    const dashIdx = album.indexOf(' — ');
                    if (dashIdx !== -1) {
                        const potentialArtist = album.substring(0, dashIdx).trim();
                        if (potentialArtist.toLowerCase() === artist.toLowerCase()) {
                            album = album.substring(dashIdx + 3).trim();
                        }
                    }
                }
                return { artist, album };
            }

            const artistLink = document.querySelector('a.header-new-crumb[href*="/music/"]');
            const albumHeading = document.querySelector('h1.header-new-title');

            if (artistLink && albumHeading) {
                return {
                    artist: artistLink.textContent.trim(),
                    album: albumHeading.textContent.trim()
                };
            }

            const parts = location.pathname.split('/').filter(Boolean).filter(p => p.toLowerCase() !== '+noredirect');
            const mi = parts.indexOf('music');
            if (mi >= 0 && parts.length > mi + 2) {
                const d = s => {
                    try {
                        let normalized = s.replace(/\+/g, '%20');
                        let decoded = decodeURIComponent(normalized);
                        while (decoded.includes('%')) {
                            const next = decodeURIComponent(decoded);
                            if (next === decoded) break;
                               decoded = next;
                        }
                        return decoded;
                    } catch {
                        return s.replace(/\+/g, ' ');
                    }
                };
                return { artist: d(parts[mi + 1]), album: d(parts[mi + 2]) };
            }
        } catch (e) {
            console.warn('Error extracting artist/album:', e);
        }
        return null;
    }

    const isMHPage = location.hostname === 'covers.musichoarders.xyz';

    if (isMHPage) {
        (function initMHPageHandlers() {
            const imageSizeCache = new Map();

            function getLargestImageUrl(element) {
                if (!element) return null;

                let imageUrl = null;

                if (element.tagName === 'IMG') {
                    const img = element;
                    const src = img.src;

                    try {
                        const domain = new URL(src).hostname;

                        if (domain === 'resource-jp-linemusic.line-scdn.net') {
                            imageUrl = src.replace(/:\/\/[^/]+\/+/, '://obs.line-scdn.net/');
                            imageUrl = imageUrl.replace(/\/m\d+x\d+/, '');
                        }
                        else if (domain === 'coverartarchive.org' || domain.includes('musicbrainz.org')) {
                            imageUrl = src.replace(/-\d+(x\d+)?(\.jpg|\.png|\.gif)?$/, '$2');
                            if (!imageUrl || imageUrl === src) {
                                if (!src.endsWith('/full')) {
                                    imageUrl = src.split('?')[0].replace(/\/(\d+)(\.jpg|\.png|\.gif)?$/, '/$1/full$2');
                                    if (!imageUrl || imageUrl === src) {
                                        imageUrl = src;
                                    }
                                } else {
                                    imageUrl = src;
                                }
                            }
                        }
                        else if (domain.includes('scdn.co') && img.closest('a')?.href) {
                            imageUrl = img.closest('a').href;
                        }
                        else if (img.dataset.fullsize) imageUrl = img.dataset.fullsize;
                        else if (img.dataset.full) imageUrl = img.dataset.full;
                        else if (img.dataset.original) imageUrl = img.dataset.original;
                        else if (img.dataset.hires) imageUrl = img.dataset.hires;
                        else if (img.closest('a')?.href && /\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(img.closest('a').href)) {
                            imageUrl = img.closest('a').href;
                        }
                        else if (img.dataset.src) imageUrl = img.dataset.src;
                        else if (img.srcset) {
                            const sources = img.srcset.split(',').map(s => s.trim().split(' '));
                            let largestUrl = '', largestWidth = 0;
                            for (const [url, descriptor] of sources) {
                                const widthMatch = descriptor?.match(/(\d+)w/);
                                if (widthMatch) {
                                    const width = parseInt(widthMatch[1], 10);
                                    if (width > largestWidth) {
                                        largestWidth = width;
                                        largestUrl = url;
                                    }
                                }
                            }
                            if (largestUrl) imageUrl = largestUrl;
                        }

                        if (!imageUrl) imageUrl = src;

                    } catch (e) {
                        imageUrl = src;
                    }

                } else {
                    const bgStyle = window.getComputedStyle(element);
                    if (bgStyle.backgroundImage && bgStyle.backgroundImage !== 'none') {
                        const match = bgStyle.backgroundImage.match(/url\(["']?(.+?)["']?\)/);
                        if (match?.[1]) imageUrl = match[1];
                    }
                    const childImg = element.querySelector('img');
                    if (childImg) imageUrl = getLargestImageUrl(childImg);
                }

                return imageUrl;
            }

            async function checkImageSize(url) {
                if (imageSizeCache.has(url)) {
                    return imageSizeCache.get(url);
                }

                return new Promise((resolve) => {
                    if (typeof GM_xmlhttpRequest === 'function') {
                        GM_xmlhttpRequest({
                            method: 'HEAD',
                            url: url,
                            onload: (response) => {
                                const contentLength = response.responseHeaders.match(/content-length:\s*(\d+)/i);
                                const sizeInMB = contentLength ? parseInt(contentLength[1]) / (1024 * 1024) : 0;
                                imageSizeCache.set(url, sizeInMB);
                                resolve(sizeInMB);
                            },
                            onerror: () => {
                                imageSizeCache.set(url, 0);
                                resolve(0);
                            },
                            ontimeout: () => {
                                imageSizeCache.set(url, 0);
                                resolve(0);
                            }
                        });
                    } else {
                        fetch(url, { method: 'HEAD' })
                            .then(response => {
                                const contentLength = response.headers.get('content-length');
                                const sizeInMB = contentLength ? parseInt(contentLength) / (1024 * 1024) : 0;
                                imageSizeCache.set(url, sizeInMB);
                                resolve(sizeInMB);
                            })
                            .catch(() => {
                                imageSizeCache.set(url, 0);
                                resolve(0);
                            });
                    }
                });
            }

            function createSizeWarningBadge(sizeInMB) {
                const badge = document.createElement('div');
                badge.className = 'mh-size-warning';
                badge.style.cssText = `
                    position: absolute;
                    top: 8px;
                    right: 8px;
                    background: rgba(255, 107, 107, 0.95);
                    color: white;
                    padding: 4px 8px;
                    border-radius: 4px;
                    font-size: 11px;
                    font-weight: bold;
                    z-index: 1000;
                    pointer-events: none;
                    box-shadow: 0 0 1px rgba(0,0,0,0.03);
                `;
                badge.textContent = `⚠️ ${sizeInMB.toFixed(1)}MB`;
                badge.title = `This image may exceed Last.fm's 5MB limit`;
                return badge;
            }
			let mhSelectionSent = false;
			function setupClickHandlers() {
                const processedElements = new Set();
                const allImages = document.querySelectorAll('img');

                allImages.forEach(img => {
                    const parentLink = img.closest('a');
                    if (parentLink && !processedElements.has(parentLink)) {
                        processedElements.add(parentLink);
                        attachHandlers(parentLink, img);
                    } else if (!parentLink && !processedElements.has(img)) {
                        processedElements.add(img);
                        attachHandlers(img, img);
                    }
                });

                function attachHandlers(clickTarget, imageElement) {
                    clickTarget.style.cursor = 'pointer';
                    imageElement.style.cursor = 'pointer';

                    if (getComputedStyle(clickTarget).position === 'static') {
                        clickTarget.style.position = 'relative';
                    }

                    clickTarget.querySelectorAll('*').forEach(child => {
                        if (child !== imageElement) child.style.pointerEvents = 'none';
                    });

                    const hoverHandler = async () => {
                        if (!clickTarget.querySelector('.mh-size-warning')) {
                            const imageUrl = getLargestImageUrl(imageElement);
                            if (imageUrl) {
                                const sizeInMB = await checkImageSize(imageUrl);
                                if (sizeInMB > 5) {
                                    const badge = createSizeWarningBadge(sizeInMB);
                                    clickTarget.appendChild(badge);
                                }
                            }
                        }
                    };

                    const unhoverHandler = () => {};

                    clickTarget.addEventListener('mouseenter', hoverHandler, true);
                    imageElement.addEventListener('mouseenter', hoverHandler, true);
                    clickTarget.addEventListener('mouseleave', unhoverHandler, true);
                    imageElement.addEventListener('mouseleave', unhoverHandler, true);

                    const handleSelection = (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        e.stopImmediatePropagation();

                        const imageUrl = getLargestImageUrl(imageElement);

                        let source = 'Unknown Source';
                        const article = clickTarget.closest('article');
                        if (article) {
                            const detailsElement = article.closest('details');
                            if (detailsElement) {
                                const summary = detailsElement.querySelector('summary');
                                if (summary) {
                                    const titleSpan = summary.querySelector('span.title');
                                    if (titleSpan) {
                                        const titleText = titleSpan.childNodes[0]?.textContent?.trim() || titleSpan.textContent.replace(/\s*\([^)]*\)\s*/g, '').trim();
                                        source = titleText;
                                    }
                                }
                            }
                        }

                        if (e.type !== 'click' || mhSelectionSent) return false;
                        if (imageUrl && window.opener && !window.opener.closed) {
                            mhSelectionSent = true;
                            window.opener.postMessage({
                                type: 'LASTFM_ARTWORK_SELECTED',
                                url: imageUrl,
                                source: source
                            }, 'https://www.last.fm');

                            imageElement.dataset.selected = 'true';

                awaitOpenerAck('Artwork sent');
                        }
                        return false;
                    };

                    ['mousedown', 'mouseup', 'click'].forEach(eventType => {
                        clickTarget.addEventListener(eventType, handleSelection, true);
                        imageElement.addEventListener(eventType, handleSelection, true);
                    });
                }
            }

            const overlay = document.createElement('div');
            overlay.style.cssText = `position:fixed;top:0;left:0;right:0;background:linear-gradient(135deg,#00c853 0%,#00e676 100%);color:white;display:flex;align-items:center;justify-content:center;gap:14px;padding:12px 130px;z-index:999999;font-size:15px;font-weight:600;box-shadow:0 0 1px rgba(0,0,0,0.03);font-family:system-ui,-apple-system,sans-serif;`;
            const overlayText = document.createElement('span');
            overlayText.textContent = '✨ Click any artwork to select it for Last.fm ✨';
            overlay.appendChild(overlayText);

            document.body.prepend(overlay);

            const MAX_BUILTIN_FILE_MB = 50;
            const hasOpener = () => { try { return !!window.opener && !window.opener.closed; } catch (err) { return false; } };

            function finishPicker() {
                try { window.opener.focus(); } catch (err) { mhDebug(err); }
                window.close();
            }

            const fabHost = document.createElement('div');
            fabHost.id = 'mh-picker-fab';
            fabHost.setAttribute('data-darkreader-ignore', '');
            fabHost.style.cssText = 'all:initial;position:fixed;right:6px;bottom:20px;z-index:2147483647;';
            const fabRoot = fabHost.attachShadow({ mode: 'open' });
            fabRoot.innerHTML = `
                <style>
                    .stack{display:flex;flex-direction:column;align-items:flex-end;gap:12px;font:600 13px system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}
                    .fab{display:flex;flex-direction:row-reverse;align-items:center;box-sizing:border-box;height:48px;min-width:48px;padding:0;border:none;border-radius:24px;color:#fff;cursor:pointer;overflow:hidden;animation:pop .25s ease-out;transition:filter .15s ease,opacity .15s ease}
                    .fab:hover,.fab:focus-visible{filter:brightness(1.08)}
                    .fab:disabled{opacity:.5;cursor:default;pointer-events:none}
                    .fab[hidden]{display:none}
                    .icon{display:flex;flex:0 0 48px;align-items:center;justify-content:center;width:48px;height:48px}
                    .icon svg{width:22px;height:22px;fill:none;stroke:#fff;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
                    .label{max-width:0;opacity:0;overflow:hidden;white-space:nowrap;transition:max-width .2s ease,opacity .15s ease,padding .2s ease}
                    .fab:hover .label,.fab:focus-visible .label{max-width:150px;opacity:1;padding-left:18px}
                    .fab-skip{background:linear-gradient(135deg,rgba(255,138,0,.96) 0%,rgba(230,81,0,.97) 100%);-webkit-backdrop-filter:blur(8px) saturate(120%);backdrop-filter:blur(8px) saturate(120%);box-shadow:inset 0 1px 0 rgba(255,255,255,.3)}
                    .fab-file{background:linear-gradient(135deg,rgba(59,130,246,.96) 0%,rgba(30,64,175,.97) 100%);-webkit-backdrop-filter:blur(8px) saturate(120%);backdrop-filter:blur(8px) saturate(120%);box-shadow:inset 0 1px 0 rgba(255,255,255,.3)}
                    @keyframes pop{from{transform:scale(.6);opacity:0}to{transform:scale(1);opacity:1}}
                    @media (prefers-reduced-motion: reduce){.fab{animation:none !important}}
                </style>
                <div class="stack">
                    <button type="button" class="fab fab-skip" id="mh-fab-skip" title="No suitable artwork? Skip this album and continue with the next one" hidden>
                        <span class="icon"><svg viewBox="0 0 24 24"><polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/></svg></span>
                        <span class="label">Skip</span>
                    </button>
                    <button type="button" class="fab fab-file" id="mh-fab-file" title="Use an image file from your computer" hidden>
                        <span class="icon"><svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg></span>
                        <span class="label">Upload</span>
                    </button>
                </div>
                <input type="file" id="mh-fab-input" accept="image/*" hidden>
            `;
            const skipFab = fabRoot.querySelector('#mh-fab-skip');
            const fileFab = fabRoot.querySelector('#mh-fab-file');
            const fileInput = fabRoot.querySelector('#mh-fab-input');
            const defaultOverlayText = overlayText.textContent;
            let overlayResetTimer = null;

            function ensureFab() {
                if (!fabHost.isConnected) document.documentElement.appendChild(fabHost);
                fileFab.hidden = !hasOpener();
            }

            function setFabBusy(busy) {
                fabRoot.querySelectorAll('.fab').forEach(btn => { btn.disabled = busy; });
            }

            function setBatchMode(on) {
                skipFab.hidden = !on;
            }

            function flashOverlay(text, ms = 3500) {
                overlayText.textContent = trimStatus(text);
                clearTimeout(overlayResetTimer);
                overlayResetTimer = setTimeout(() => {
                    if (!mhSelectionSent) overlayText.textContent = defaultOverlayText;
                }, ms);
            }

            function awaitOpenerAck(prefix, onTimeout) {
                let acked = false;
                setFabBusy(true);
                window.addEventListener('message', (ev) => {
                    if (ev.origin !== 'https://www.last.fm' || !ev.data || ev.data.type !== 'LASTFM_ARTWORK_ACK') return;
                    acked = true;
                    const nextUrl = ev.data.nextUrl;
                    if (ev.data.keepOpen && typeof nextUrl === 'string' && nextUrl.indexOf('https://covers.musichoarders.xyz/') === 0) {
                        try { overlayText.textContent = prefix + ', loading the next album…'; } catch (err) { mhDebug(err); }
                        location.href = nextUrl;
                    } else if (ev.data.keepOpen && ev.data.waiting) {
                        try { overlayText.textContent = prefix + ', waiting for the next album to be found…'; } catch (err) { mhDebug(err); }
                    } else {
                        finishPicker();
                    }
                });
                setTimeout(() => {
                    if (acked) return;
                    if (onTimeout) onTimeout(); else finishPicker();
                }, 2500);
            }

            let modeKnown = false;
            let batchSeen = false;
            window.addEventListener('message', (ev) => {
                if (ev.origin !== 'https://www.last.fm' || !ev.data || ev.data.type !== 'LASTFM_PICKER_MODE') return;
                modeKnown = true;
                if (ev.data.batch) batchSeen = true;
                setBatchMode(batchSeen && !mhSelectionSent);
            });

            function onNoOpenerResponse() {
                mhSelectionSent = false;
                setFabBusy(false);
                flashOverlay('The Last.fm tab did not respond, reload it and check that the helper is up to date there.', 8000);
            }

            skipFab.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (mhSelectionSent || !hasOpener()) return;
                mhSelectionSent = true;
                overlayText.textContent = 'Skipping…';
                window.opener.postMessage({ type: 'LASTFM_ARTWORK_SKIP' }, 'https://www.last.fm');
                awaitOpenerAck('Album skipped', onNoOpenerResponse);
            });

            fileFab.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (mhSelectionSent || !hasOpener()) return;
                fileInput.click();
            });

            fileInput.addEventListener('change', async () => {
                const file = fileInput.files && fileInput.files[0];
                fileInput.value = '';
                if (!file || mhSelectionSent || !hasOpener()) return;

                const looksLikeImage = /^image\//i.test(file.type) || /\.(jpe?g|png|gif|webp|bmp|tiff?|avif|heic)$/i.test(file.name);
                if (!looksLikeImage) { flashOverlay('That file is not an image.'); return; }
                if (file.size > MAX_BUILTIN_FILE_MB * 1024 * 1024) { flashOverlay(`That file is too large (max ${MAX_BUILTIN_FILE_MB} MB).`); return; }

                mhSelectionSent = true;
                overlayText.textContent = `Sending ${file.name}…`;
                try {
                    const buffer = await file.arrayBuffer();
                    window.opener.postMessage({
                        type: 'LASTFM_ARTWORK_FILE',
                        name: file.name,
                        mime: file.type,
                        size: file.size,
                        source: 'Uploaded file',
                        buffer: buffer
                    }, 'https://www.last.fm');
                } catch (err) {
                    mhSelectionSent = false;
                    flashOverlay('Could not read that file.');
                    return;
                }
                awaitOpenerAck('File sent', onNoOpenerResponse);
            });

            function announceReady(attempt) {
                if (modeKnown || attempt > 8) return;
                try {
                    if (hasOpener()) window.opener.postMessage({ type: 'LASTFM_PICKER_READY' }, 'https://www.last.fm');
                } catch (err) { mhDebug(err); }
                setTimeout(() => announceReady(attempt + 1), 700);
            }

            ensureFab();
            let fabTimer = setInterval(ensureFab, 1500);
            window.addEventListener('pagehide', () => { clearInterval(fabTimer); fabTimer = null; });
            window.addEventListener('pageshow', () => { if (!fabTimer) fabTimer = setInterval(ensureFab, 1500); });
            announceReady(0);
            setTimeout(() => { if (!modeKnown && !mhSelectionSent && hasOpener()) setBatchMode(true); }, 2500);

            function waitForImages(callback, maxWait = 10000) {
                const startTime = Date.now();
                const checkInterval = setInterval(() => {
                    const images = document.querySelectorAll('img');
                    if (images.length > 0 || Date.now() - startTime > maxWait) {
                        clearInterval(checkInterval);
                        callback();
                    }
                }, 300);
            }

            waitForImages(setupClickHandlers);

            new MutationObserver(() => {
                if (document.querySelectorAll('img:not([data-mh-processed])').length > 0) {
                    setupClickHandlers();
                }
            }).observe(document.body, { childList: true, subtree: true });
        })();

        return;
    }

    let currentInfo = extractArtistAlbum();

    const MH_SETTINGS_ICON = 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/></svg>') + '")';
    const MH_COLLAPSE_ICON = 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 6 15 12 9 18"/></svg>') + '")';
    const MH_MOON_ICON = 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>') + '")';
    const MH_SUN_ICON = 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>') + '")';
    const MH_CHEVRON_DOWN_ICON = 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>') + '")';
    const FAB_ICON_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAAGVn0euAAAzmElEQVR4nKW9ebxlV3Xf+V37nHvfq6pXg6SSapSqSoMFEmAQxm0weJAQEjYEowiMAeMwJY7dThyThsR25+P+tNN0ko6N6XZjIsB8cOOYOR0bf8ChbcBmMMIIzUJIqnlQiRre/Orec/bqP9Zee+9768l2f/pKr959555h7TX81rDX3lcePrB7hyrLfR9pg4AC6Juj8G9D5GcQvgTQiyABWmA5qi5JgIgqIiDCDQdP8NCBXX8iEVQEESR2kRAB1QiKIgEC3HDwBGtra+y55yFiA4igUZUgBFQQEVWMmhueOMHKygqqymA4Q/fOf0PUiIoSJGjoYieiggJ7H/gOS0tLxBiJfSTGyDVveCNHL9kBCAAhIG8lgL7r16Dv7WRVeo1EjcSovOiLX+LQ4VMoIPfu3r5wrus3P9AOaKTh9Q99ByUafQJbNm/l/Xt3ETVyS6O0QeT1Z0bdH+8cdYwiNhIfkI2XS5aWaQUeCtCe68dfvGzYojFyehRRBY0Koqga3UOBS4cNiNDOhBYJcKEHJaIa6bXHGBEBiChtEIZtQxsQEKQhaK+KxmhPcJoAVaEVOzMYuwREpA0N//NllzE6c5bx2TOsnTnDb4gQQkAkCBqQhw7smUMVEx2o6pIGuYeop4HbAsxFBBoQhFbRpaiRAK8S+C8IDLqOODNL33V+GzHNaGiTTtgHEmhnBuy992FQ4eCN1xojOlWEHyHwl0EEYyFA27D3nodQVZTI/gceRVWINswvI0rQqIoKinDlPQ+aalS6dNW9jwABVIgRDQpEVa6672FUNetPVLULiVz57QcTkxW5b8/l+o0wZBQj2o14w6NPTKjFR2/4PkQCjcILtaM9tHyBS1kjinDiwjipkiJ2P5qFZS5rBBF4IgrtlpkW0chq1xOikSQkJhAQhS1BmGkDitBuaIIAujqORJTY94hIUoqeXhQJwoamIQoSBAiE14oISjBt1WgMiAoqiEIIQRqEVgggfAJpZDBodXT+LNr1iSClCYJII4qxXh4+sHtOYcnsIKJAI4ZPqvrXQfhBRFABCSFbovYRogGNRv15CfJ+Reii0rSCXSDIg/t3zWmvS1qUXE0tFVRREQKBYSNc/dhRLqxdoJ2d4bsH9oKYjAWQYBT3sX+tqHwCASLIQ/t2z6mw1Hfjl0nTfN4pDMmyQtvyjEcPs7qy6sCUrAbO3PttFl5/JyJ2IMZobAEQJEgg9CbQ79CEz0uxYSJw3RPHufKeB1leXiYS0w38RpFLn/Ns9t3/Hb73Yy+jT4TZzRV3AnL/3p0Q0BACXdchIbDt459myzNuNNTPVyWyxBTTtdnfqypf3HEFV++4FI1K2wi9KkG1u4e+o+86lm9/JVfd+whbnnFD5kNE0ahmsZpGEetjiV8IP/bkafZ+60FOHHuSvo/Q9cj9ey7/b6rxpd9eHtETURUCEAWWxx1vOnm6olhdRPmfrVu28P6tmxmmQ2rghajw/LlZ2tOj0a2jiF7RCqINUUAjLERl2ZmgaldHxwA3duOdm+Om1lxYo9ALHB2NaDc0zdyGRt6i6IdQg5oV7dEIEu1v7U24kuwDMRaJg040ygcIs02DmwsqEgZNYNiE359pggzbYBqkIKL0SPKNbtpJixLvDS3SM5MKCsqwCcw0jcwMGkJRCGNqE8KPhxCIEpC2IfZ9+sgZoxMQJ5BihGC42Daimh6ninxj1xVzCEumf0oflcUustD3nO8jY1TF1VMhiBDV2GXQCEMRuSQ0bG4Dm9uGYPqNKshDhkUZY/rYM4iVyYosoboHkf81Ci9HZDFE/TTCO1CGoEMf3DgorTQoYgEMijx0YHcZfB8RcRwCCRY9iYhFLs4oAfoSgmjCB4d5c+B2n6CkaEI1oXdELbBQ146oxu/hG9/E0sHj4E4saZOKakTPphEXWQHywL6dSc/N0TQSVIKivZ0jjSAaOHPN9Tz/T/4U1ci9Gzeydf8euy5FLIamEGOKeRRCEOTB/bshAZibamiaBFiKauDE8gV++PCxjEkalYc2bWTjgV1IpYXa9/ZbkBBMx0I1GE0fJu0WogaOHjrBiw4eoYRxxq4blpfpTp4mmhMx2xBBA6jGjMsBUUTkIVJIIghEi/SOHzrBixeXkiAVolutXf9951cIS8sp8KmwPkiWRUhEPdNMOEGzBJ48dIIXzs+jomjCI/vP0DSidN2Ia0+fo419cpFaVCphcYiqbzbpJEBTmD98kuefOw/um3uH5gLT9Mb8taUlrj18ikFj8RMIks7roiL379uhEoEmoFFZO/kk1z51LlujaOVwXAU1extjV1S2bN3KI9deRTceI41Aryj8ttx/1U4VEQOzpRX2HT6B9l3xZm5Yus4D/G1Spc1bt/Lw1XstgUiXBe06Ytcj446rTz2FdunmKkVuWt2tot6fLUn1F8+f5/ueOGZuo++h72hFhF4jf9HD7IF9dEBI17/4d9/Hvh+/ufgxre9q4/vdq/exbXY2H28RlheWuHnLLKrQqirfWlxjW4B+DYZqT+gQxkvLJrfsd6sRJZd54ex5ZrfMEdLzFbhUhIOrI66ZnaE9vDpmW5Pg1bEHWEq6LRVXyo3LeyV5sqT6PnqNsBh72mEDAw2IKrG1D8e9spxCETMTnZRHUiynWIBZSHGpElToBZb7/hXtTAg7VHkyaSXjLtI75QllVbUoUjJITWG0K1EjyqwEmmC2GyXQCJ9tBxJOZ0RSpW8E7Y360AQbRa9ZsHlM0bxbSwoMVGiCWGKf8EmA0LRC28hLBkGymkcjEsvXdRIuUuShKSCLFKhG7CGDILSNSBOgtZxe/koxikIqFESU2PXExGiVxKRamcQe0KfITlQJEhCR/xJSyB9QSTGOSHAdUIDg1YaiphPqZMdK2CLk/0RebbgFwfVZTf8lhEBoLHRfPnHcEgxJt/FoITl1BMYAQewBQSyhSo5bgNaCEgtDLMNXUfTjLfKaB//dv2fHDTey7YYbkcQ6o9qE+Bf/+l+xd26O1sZ/tRAOmvctMCN/vXsHIWNYZLVTFjqLiVbQP+2jvlwkuT6PdUgGGZVW5I1zEj66rQ1saQPDJqSYKQVmdY6GC7J69X1PQ0AkophBmkMHjQINb0V5L6obk1TRpuRyJVI2uwox6alR+ecgbwU95J/ncBFzOQQrG9QvceeGIUd+gOd9qAV42kca8aTGXYN8lYBGRM1x8wFFNyoQgyXawVSQ0HV0B4/TtI2lwgJRYjIvQLgZ0YMRVVVVgigiP6HJmhsJBKclunK7WdorOJT1qUrRR3svKUuXECDwlYR3qugLbYyaRWnBlyI0hNDS9JHRzbdz7eFTXLeyynWPHmb+4HEgGDeTCfYuIDGVSejwWUs/UGl0P9JYSq2RGHv6FBH00WJ+eXD/rrmocQlAot04hfxISkZFmiJ2pKQ1KgjRqo0E2kHDicEmfvSBh1hbuzChjqqKzs7yUAhsPLA7HTVpxShIo2hMMOJGkMBO4e3AByodSmockAcP7JoDWbKnYNyHvwFu8qE4l3xssTfuhwbQhmbYcvzQMW6+0LG6uppVcuJVxQkrJ09y4tpraPftLirRmU6FVlIFptxGNcV0iBAigTbZgBIUmYhOmhDUiYcSgjq+qipNE5AQkGaG44eOc/13DvFDZ+dZWVnJ4FqFyflHExhv2rmT61ZWGbznd+HsedBAaBqkMQYWr6keJ3ocqo00n7UwIQXuolbSSMNV7f29Ey5FrADSEIOFxdd/9xAvXFxkeXm51uHswSd+SuBgbiz27H7prVx7ZoHVN70VGV1IKhmyilDhsdMUVX8C9JzVjxV5YN+uOWAJEUUi3TjShAlwskcnT33+8EluUqWfXzCPNHXiZFlm+ibrSxVgw9wcX7r9dvY8ch9jdUQEgqaBmQQl0RaELwM/Kg/s22m1UCy+sWhYUmJnslRg6cgpDjz2GBu2b09+N+vlRcRedGwiEtQJpvoJ7uY3b9nCp3fs4FlzQ0Zd55qUrw8pNk1mMif3X7XzcuC0JC43An1vbrcHurPn2fSRP2DnLS8rwURGoykuJ5FfdLwy4AIwVbipSSo5VlG2bt3Gp0V45jV76cadFQsMNYh99BTlfIh9fA9dT+w6dDxm1PUoSly7QP+P3s51p8+x4+Zbk0QKRystKG+qCHYik0uxoH/m7HNjtyxe8n0UYX5+npvPnOX6x45y+MgpkIau6+jGPfQ92nXQddvk/j2Xf09VL9PELlElvvpObvzd9zGiuOqJkDq9RisrxHE3EcPXJ9S1UZ06XgJDZePWrRepVf133/dsahq+PtOy8fJLLXVNtMm9u7cfEeFKgBHwNwtrpj6qKZ+W/HCLNVOQO+744bs+wDWveGXtrqZQY4qa7CRzgs6WLVv4DRF2bJlLCWcqqaSiTC4nieV8s03DTZuGdCm6bwU+EVR+5cHFNSTAtsbCA0SyAwFyGBsRxgorClaTSQY9TTwJNRIDsjEmI9F0TzBba1SYBVoxMXrVTpA8J4UIopEHFtbYPtNwedvSPjXq3zGK8Vc2tUKqhyZiEzKkCDUA4wgjtR+j1a8gG/iETSB5YKUGIUUXJwZs6eJQhIGASEhqYogTwBIDBW2U1S5ydDy+p22CDofCX0VpXkyamBMsFXHykm0ionSkyl6lIwXip6WgRVm0OiepSm0XdjulQRgKpKTHcjA8OnO+WE4QVG9qWwnDVuQliipNzjzSFUrECq4jf3w02UosoYECajHUJHMFM7hpbkfIGYz/GxPGp1MboJWQimVVSJ8eIMhrVCJtFe8npiTlUyUGf57l4jE5t96JC1JSZU9GKgN1tNEpqYBYMT/EclRMVaJA1JScNpJyCxCC5Z92h18R+KQQaJtGMsvSuxHKwMmIqRIX1cp+Fv+mB/WxeOyJ8ECLw3ICJ9DJVbWEIhGIoVzTKQzUmNSENAirw+1A5LTfrvUheb0eGCLsFDipPTSq9GJ1GaKFup7hx5ST1WFH4WhmStF9/zwmlIsOBem8CBoskWqS+gW1WUEbuIhIkl7SgiAucK+eGPqcUkUk8I+thG8PDtjN1ayLSfO1aXw7UrC7ML4q+0wbLxbGkAhPDRVGndWaxBDUJ6fSj6qbkuOOaZuJQlDCXUGCiAQrm6T6RiNCExr+r3/0Fi699FKrU4mVZvxOkkrVIdiPF14shjcUkcGAr334Q1w2M7Sni4AEQhBU5eOBYCxHMrwbtSHfqyXBZZGwVwjtsuj4LgbCIUYa9OhAZO8zNm/mf9+ymW48ZrR2IRE/qUw1ANW/BZjZPIcgzA6HtCI08C6Qf4+EPFFcvLgUqjR7H1pVlnymsVf1UlQu7lhTQ6QVa8tpgzKrzZWiysBvNJy5lOHwV0XkTQKX5zhVTdM02YR6BAp/HdH/BfivCV8YSHJiwSQcEsdzkUldTYtKimLzZTV3zPWnEECtJSIQCBkmnYUZ9ccRLthEld6OyEsj+myCXIfqdkXGIno0RHkA9G6UT6lwLA1yDk2j7H209rtLUBfakJ1ecX6pGodukoe8QpAIr8VupQwLmDLhis0zRAXCHtAPInqbszk2Sf8zR4rOSB8T5CgIFxD5ZXp+j2CFyAwtqYgWNdrEF9XzxSLmxMy5gGNDBSoR86yxJznnZDyS4K/Xn0sp6DHgNnu4oEHNYDPtFnZIzb2AB4ozRH0fjWqM3JOdgoD54eTw+kjO0wvm51PDhF74B2muqkmTZ2UWK9wiJrsPx8Qyrxp4gcuTlaZpGB86AeMRKcA0puBQaAOJPYjwXKBH5FtGYjSscbdRJRDTUUmVlUNMjS5RlIYAEqgy2FOgX4gJ4M1GUrUhRY7uCUWEhceO8OyobPjn7yCsrdkg0oS+V3EiWiavLAJ+XvKKP+OVEgM/IzuHLJQcOiAQY5+mAki9F2lO1IpXO9L5O4oqKhqcYEHVyt4hRS7zTxzjJlVWV9fY/S/fxeh1b6TpOgIBkSbHTyRxrpMj/6EE+ZZXIFCrF7nH771hDggazdq1T9GP5DIuvcaXR5VTNMkZebTqEnNptNZzALBw6BjPVeXCqmV23doFnvlb7+F7L3ghg+QnQ2gJjdf5K70OVu3TJqAqz4satbdphpz8qEKI5BnUkINzD/Ldzyt3BuVPTd72MFP7FBVKIAQMMVLWtXLoODcsr9Cvrpa5e5TR2ho/9KnPcOKKPQwGFplZRK3pfiF77qg5lkVUCCqapeNhS9CMmEERK+tJqB/6XFH9BID2PRrTFGCSr8WRZmp+fO3gcfafOJ4ML8+i5GhpdXWNl3ztrzk8gnbQGjiI2LxDFLz/EjXkiX1fVK2KcS0sKVXuUHpaQsV8ucdHo54LawSx1rfYWcuEpImj/thxdt93L7PbLkncc0MrwR4oK6ur3HLoCEdPnqEdDLByGkTt0c76O5WY5pcqrDTIetTZKz4rieaWACCm2Unrq4i4h3CCUmjRhOQdgzmbp55i7rOfZ8u135fVOb/878RGUVhZXuHm+UUOPnqYZtiiqbAb2oYggdLRU+GfjeU67fvXZE1SNU9NHSWG8BE3RqnDhYQSvcakTkmHFxZp3/cBdv3Ij9p8jT+sxDxTYzHOriwvc5sqhx89TNMO0viU3qZgS74wVT1rB+3Hc08XAQ1491N0Bv+sBnVX76Ow2T9JYXfC/HZtjZV3/ioHXvc6Yte7eZEnsDP3PYjTLHZFWF5a5mWqHH7sMNI0VsCVxq5JoUieC0v0qEaAY2Z60Yw8D0/1hKYMKBtDrrrbg73c0vQd8697I8/5H95JNxplTz3J9HWOZsdnBC0tLXGbKicePwohFA9dcd1a7iS1zAjAHnJYGh08BZBdeAUh20/FAQJRLU898YM/zPN/+3cYraxUxFYS0JpwrY7ncWR1Wlxc4MdVOfXEsVTCl0oD0p9gMN9k1TwJpmkp9NJPpc5km/lXRzT3+1alGwTh8J79/OgnP83a4lKZzHeqSpEhq45rT32sPMCkujw/zw+rcvbQieRvLC2aMAEV+k5RiSjscGGFceyJkTssskvOiYTk+QbCsA080W7k1q98lZWFRXwmJkdXaRHBhAQyx6eOTQ1UJHDh/Dw/MB5z/vBJKgom1G/QNKl0oYC+q9coct9VOxFQd0BRq2EnRzQYDHjgyXPcubjIwvxCEWvxfPkl6xyraEjsqL0DudocY6RbW+PhXbvYZnRlQtz+AqRYLeX8Av8210E1zdJUxtS2Ax55/Ch3Li4yPz+fj/uc2EVwqZXpuqZQqQ7TlxT7CRJoZ2e59v77WT16CrfPGGNqzg6p3xAkRRgBeKOHxl5kaRLnQ9vy8BNH+SlVzp8/nx+XZ1O0wpoqCXP9zmpWVbXcH5RJj8njIsKGK69k+5/9GReeOmN0hID05nU1z98JCNcF4CoD0xTaajTrbhoOPnHMiD93rqRVNQsngMYIzYabCS0SyMauTIlBM03+69L/7ofYdNcHiPMLucyf0/LszHhd8wubZn8jxkhQazNAldC0HDp0gttVWTh7jtDkWkUevdR//v95qVvF1HCisvXGZ7OwaQ794p9D21r/dx8h9pY1qo6CNz+ppGKbBI4fPsGtqiycOZsrxqSR50oeE5pRPbn+e50RXsR9KuYITg+Ajkfs/8X/nrWffQthNDIDTqmoGbReI/fv3p4LAirC6umzvGDUsdpHmmoeeJoUAVbm5wkJ7lwiWp9f/VHbR+1sQ9sws2nTxWOvLm+BR/7VO+EjH0Il+QhARM61mXhgRuCLs7Pct9d6GDqrgXtVuEzOiXJ2eZVfPTfPwsJCBYtuI3LR33lEYo93R3vy7m/wZ6/9hzTDmcwMvzZqZJB68VZGHTfGnu0DSZ1dQozats6hgQjfWhmxSYRu0RyVpLEaBKbqdRLf2vxSJiKz3MpvTOiIR6frcBiEfnWNuLhEMxyXe6RnhzRHESPMivC4wuZhy0wR5UobUrvXY6sjui4yQBhgjf4elpAmQWJCmws1JUk6GYlcHmkseapV02j8QHqrWAA5wEIdccapqbR5ak32KTywsMbzN8+kpEZOtETldNezOo7MSGZAQUa7LvcVdiq2nmJ9llZq44PPFlJujOOY5kMNNrkXMgtcRsW7BwEJgUeWRtw4N0tUfaBdVmV+1DMTxDrrneN43aboZa+SM7WsOlpsaHpAhvueSzzNyw1cfV7M+yHSx4pXb/JEYyPWvrt/4/DT4dxa97lBsObVAVYdHmCcGKYJh0H6aSpKa986HcbX7TXFpV08wrp87kxpgAFKK9CK0IY0MMxOW7GKXSPw5Fr32bZteXdEbu9TfbNJIUWUwmfBGkC6JEY/Vt6VuRlJE+TT0sjLDrO8JNuATcaYnTVixEqoyyuVlN0HCIjEcduIfFlECKJ5psWRVvFSp8U6QTUXl4ttVpxWqJtCJliQfUKxCfXaq1+Xnt2k375yxW0gluyGQPx2QAZt2wSbuJOQJlpJgyENQOkyTWLV5ikWe1RabLYeBBTkd0T1mmha9KNpgiuDmEWmAetmJiFSg9uBAOGOEJgJokor4dZWDAmaYHNVLgl/X5NTz3Vk5nswx0WFtAxp5gzTeemYz0vbetPEpkRsI0LQNCeX6GuTXbYSDgaFtpGAKl/IxaJ0UxVXo5hVJnrYLWZYzv08XaoxL9CgXhUFZa4tcdlm8CWrR1ZETT/JBjwWS5pDAuB3uCRCEKt6i/BzIaQ1QqQ2l6pCFhNLPZHJfsDLKEktiv/Q8nmuDxYHl1PjBJFptgGnNk1YAlppQkgOjd+yXgohBLF2libIRxqS6NJMi+tJnPLI9eoX15UCnLV5xwm4zYPwM7PaJWeZOvlzfSANJASSCikhyKuaYDSHkEr61QzxXAhlPthnY315B875CRSaQvkKibQ+o7Z7KcdjNKxyCTgjQjKkQo9Ba4D/6t5ZJFXm8sSzyDLw4YIYmhCBbMhW/6wrBvUqg0KgmYpMHq7Oc4MtsJtyXCnRJulZ1gZhVSqbTC++IQiSlli5yOTNqowM1koCU4y4KAJQOFtHoRMVrNrbVgPNtqGZ0JgG5vlfSIM2VJbryj2LHYVSLSh1TURmgLRKsei8oDkjql8ebhexuC4rpQiUnpPVR8ogpfwZ8vg1T3QrvA14TCslc9aGqu+oYmTCC5Gkd1bgNYiUyQoEpo++ZsSP231LAmrkp4YQoXhYiyOSIfvfZGhE9B3AB31QZGC0O7bGi6kqmOug8XtZkY15xYY7s4nzBddhTzAzsiSD8OlaKE0bfd+zdPQIoW0z8SHNSqZk9h8g8scFXUsHZW7Bd/aX0CmpgIKYDWwCPijpnCbZxt7ZWf78t/43wuxsYlqZZzDokwy73qpcjNHKN9u3b+djv/hLpgqV+tjAw0yQ8Mc2/1ZwO9OZHIjcvftySqTiF5PtoeuVtT4yUt210scTq1FZRVmNyrmlJa76yZdz23/4j2hj06eS9NAJV2xu1zmsWAP3/COP8IFX/gP2b9lMq7BBhA0ibGzkT2ZCeOWGIBZSt02WKq6MWQw6J9/YfUXhfP5HfeUEXVQuRGUtKqt9ZE31l1ZV3zvSaOvLUS4sLuVHuJJNmnk55qo3mBnSDIcW3wCzIqc3iuyYbQKzQZhNS9Iab8mattPJAUgOpQs4GCqN0wD8Z00ja6qMlTsjfMLWzpD1OhsaLgEtji9J17pzU+Iu8t8a5fYZkTgrwkwIzASYDcHW1HksJEUOGfXQuWA7vmiORwpOF30NYrrfirX/DhAGwieHIDMgQ+QVQ9WvDlWZQZgVYUaEGWBWjZuz/jecGaDvnYErhiBD5WWtEAdiUWcr5JVTIYFDTpI0zdiDJypL8vCB3bnpzs1EnU2VSuRPa25qWhMuZlSNFAlUzgOJCZmSXXiDbe1PFBFEX4zqSwV5HsqNCFf75zH5H0nMVgm5i0UaW9/mdlvP29vFHCLwsKL3IPIF4C/FEsyi34BPuInreZWVFh8mqa88oaAE62DQKV5Vw3Okrx+WTS4v5MtCcLiu7jZ5rTEybS5jD5KJael67fikQWvSTF6OyOuBnwYdlADEOiWrG1kgHLJDdr4kJzXpzOuB2pY0kcZXljk8ex+2uo4IwMeBP9So//cE+GQuVeZX8abXtJgr+eISjpWx1vyT6g6pi3HOO+aWan7n8efYy4MBz70SzqSUQiaoLnfKPl55o6j+OsL1fnOZeJgXLyePeehB0xaJZL+uBU0T/uUlvU5v70ouoJOjy6e6xUr5EziIyLsR7ipcUbzo5pFY2iYmhZUl4J/UdsmeteZtes2F+tTCtqS8EzXB9JmkckETnLnpWsU7NSJsVrhLPHUQ/QMJXJ8xqYYxdxRSSoBR0gYcan2eGq0SIK5xa2uMD55gyy//S7a969cYHTwBy8spiLLzrLctNWSr5rzVp5m8TmQ0+KgtVCBwANH/5ANW5KMR2R6JqPaJEzE7oxAC1oBeuOiszpOPNQ+rv0M51biuCf9UFR3bajvbsSymTUWqaJCQ4pusib+lJrUF4G2+4ZdS8tui+l5jtebxqKl7WErAFyTYOmYEJdD0kYXHj9Ld+TpuUGX7L/0LLn37z/MsVXj7L3D+saM04zGkjK2RYPmyVz3UFCXm92kxcYaKAmVaM1n19ag+BaIqcpdDnmWGoaitWtebRoO/GPvcVZZ5OoVM8uD+3XOI2mLuPuam2OxFauAtMRJk3JfnB+FzKmz37UusZlY5jFysclJdguJg7sqWmlPChN0NBM4cPI78w1dz0yc/jQAXVldtSy1Mw4cbZgnAPW99M6MPfZjt+3bR5R2PnKFp8bKG6tk1xNRjJJXy0+cxZRc55GcZ+EmNfCnPJNe1Pzfx2h/YQk/w7jrVueCVUNVYymgyxXxnVhaGALw2seubqrLdVqqIRQS5dpY0byJJrAZI0g7RdNwTSLOYdhBYPHSco9t38uw+8oJPfprR6qr1yEuVGQuM19ZYW13leR/8fW5S5eQ11zN/8DiDNlQaF4Am1wk0bedYM1y8p9jrLw6bgdSvKb7IZBPKF1Np5i0TIY9fk+WaBKm27V9eg0tqV3Ti8sPiNPMpmqT6MiIqkY9JH8vWH7FLfWhF8zVtMihBcrN0Bt7GhBXy4h3Nc1jNoGX10HGOjuD6s2f5sW98E11bY21ttWjUOi8R4cLaGt3qKi/5f/6CZ62ucXS4iaWDx2mHTSnCqgkgBKmSn+SbpDhTEFSrFT2ahBY7M/WoSB8R5YNp65HXOK+yHDL/Ep/VM+f0rAcP7ElR0PSgJD0sH98KegRki90o0zzp87XSlHQ015kg7cTnlR2hBsR2OGD10cN8b/MmnvM33+bya69lZXX1ohiarJ1T+jERtdkzN27YwNmTJ/j2857LJU8+xabr99GNxgVxwiQtFkgk256KaHztTl1Jn6RMATqQfcAJsLxfcthXUyyAzgWi7ztVRGd+JzWwW7L1O8B5JWzJliBahpoLeaAN9B4L5YeGHC87bKj3FAo0gwF66kmOfucwl331K9wyv8SmPXtZXVnNwUFhvg9UJ/7DoYwyDgFWV1aZ3XYJN586za777uXowWP0x07QDAcpdi9KYHAmlotUjLNZBDXXUdbgTQjfVUKRFjiuGj8SvXktbUOYL1JNPNfkhJGlSs4Up0GLxnOqzGnlSLLJVkrpjJE0x+kzy6GuUWTNNOBsBi16+imOzq+y/1Of4vo77mB1dc2grIoUmNYgYZIDUy9Ng5yoM6pp44YNszzxhS/w3VtvZe+mIc3unXTjLoFvoTHTqhYShxRy5+m7iXG70Au8CSAiHRK2o8znyoKG6nKdy83Fmn5yrBx4vgTGKjKXJ1dC+jz7CL2IAM3DsAHkTZTS8YggTUOzvMKx7x6hf/d/5DZV9v/kK2xTCo3VPStdz/X8ivk69b5iPlTKlOhUjSwvL7P7xS/mNlXC+z/I4e8eIcwvENrWVroCDkq+aDQXYvPYnU8+bi1zV0lAEVCbjD9P4Ba8HOnrBXzNQBmIYw+A3gl8U21XqLKkyGdj8sNrsxJHm/S5xWxWWkjXhcBgNObk40dZ/Cf/lJeqcv3b387S4hJd3+EzMTrB2SlReM1HyUqTuyN9DBe9/HNTjL6PLC0tcfVrf5rbVFn717/OsceO0K6tpd5tG5s4/RMrS9K4y4rsHLkVP5ROKzHJF0D/Ca4cGfJBHrhq15wEK0Ukrr4O9D8jkp1ONv4J068xOQkgW0SSkB8KgbbvOXbkFMM3/xwv+tCHicDa4mJyUtU9pyZ8yuvigsff9qqc4noflD9jZLhpI4PQ8LV/8cssv+d3uHLvFfSDQYHCfI1PAcrFq3QymVods9qWlDrRLwDvy9RF5uT+fbvmRHQp1XReAnzZEMyXqVXwmzfDmnpYDZuUCAGEgSinDp1kfNvLeMnnPs8AWF5YIISmnCXTfLk4yrno4+mgYh3mrn9YJ97arYQYezZs2QLAX77mTvjkp9h91U7GYr17Jc9S/z8NtzA8V4rrRbxiqlOpzytB/yTB6pw8sG/XnCpLiF6qcCbP2QTS8qG0Q+s6e/RcNExJyzuAYRN46uBxVp77/bzo7rvZ2A5YnJ8nhGqNpID+f9Fs+fvZQTVh8Hf56wmfIVi9fm7rVi4AX/2RFzP8y6+wY/9uRtGVxWGu0DH5DPtMPU9omrRatvgzgStF5RjCXIgax9E+/YREr7pg9f22pW3bhOP1Iy7GaNuZXBi0DfNHTvLISscNTz7Jrfd8m35pheWFRQtDK2dp1lVhd6nsTf5UY7top6h1fsrJlAh24qc6t/IZtgJEWFlYZHxunpu//Fd8/+Iij4ZZzh05aVm1OocKbXlj5uwgTVGatk1b0pnaBFV3J5/qiUSNI7n/yp2o8EKBr9aSrEJ4bE2cLSdeT/8UaAcDlg4e5WjT8IK7v8mV3/9czp+fr3qjuOhikXUOrvuS7FL+Pq9aq/9e51cWUBxpimZU2bZtKycf+y5fv+kmdi8usfWaKxmPxqxHvkJqFkhKW7ZxyaiUdOB2gc+nr2rg1/Nz0xvfQTTXvSMQe9TLpZglNIMB4++d5ZHHj3LZ5z7PHaOOzQeuZv78+eJPPSrK733gkxr69CzTCa39Oy3g72K+P8/PTzTlq0RzG5cIzJ+fZ8Pll/PqhUV2f/1rPPz4US48eZpm6HNJ6V+1hQDWO287y0hqkHCZ+vlB+E2sh1RfDvxEdZ8k2bR0WwyOLKps8GV7oWnozy/yyONHGf6fv8dPqXLZD72I8+fPWxefp+tee08Cuxi9JrNZL2A/HRL9nXi+znWKb3tUhaz1YCsFqD4p2p18z/z582x+5o38lCpzH/s4jzx+lNGZc4R2kHgVkNAY46OndjFHGXXApMIPALcHVbkFxyawiQz1OQDou7TrpXodJKArqxw5eJzBb/xPvEqVq+78aVtTE7si7XoANVdcEy52I/kzcQcx9TPRxrnOf/U50z8XzZWsQ1eOverzpDpNBDQyf+4cu265jVepsuk97+XIE8eISyuEtHQyqvGs79NS/hjR2OfNEfBllHBnkL57jvY9fd8R+7F57qiQtholfScAEpBxx9HDJ1h5w5u4RZWrfuGXmD97jjge54SrztEuHmCVzU6b/XqM+ds++9ucdXXe0/msi34nSJpY2uA/UpBTwJSw75k/e449b/hZXqrK+Bf/OYcOnYC1kX2eEq4YI8Ro82oxEvuO2Hc2Xdp1z5b791xxGPQqdxD+ykgvQhuVJ088xewbX8/z/uCjdH3H+Nx5pG2rEEyYKPvk1/qBo1Yjy2H9Oky8KM34e7xqGU8c8PtUPogU27tylCym7lebJEzzxenvvqfdvJmZ4ZBv/9OfZ/H33s/OXZfRNy0+xRimrk8knJL7dm9fADYnsJ9whiKCLC/zWBSe/fWvs/f6Z7J08kTanTHmzlfPEbzWrlTRveZ/TOOjObZ28xa72Nes+yn1ZdMk66QwLpLXehx3YHGInQ7K0rYN46UFo61eJkI9/aoTklMMrlPFxf7pIxt27OCpJ09yzwt+gP0L84RtWyeiLPcnqcKw2AJjdQrTM0RtGnBBIw/Sshx7jtzw7KqR5umdokz9nmZWBE4BP33Xf+IH3/b2vN7M4UjXvUqyxnlqtS5C6ZRYSutDaWGpaAPYsnmO+z/zGT5yxx1cTum+n7a6el3d9HinLbMBmk0b+d5glhti5JJg2ziW9phs8V0LckxEL5X0kAZhhPKd1THnx5FhgLkQiFvmJqKEUux115Vq/EKZsPCSsNhmH6pK13VsXFmj3bCxDEE0m3/RFdf6aYDXi2RTPp5iT47GyvFy53K8nZ1lE7BhZshgZkja7bCcm+7hpMhUw5bzQtJ9LX0SJEYeXBqxZRC4dnbALEIHueEf9Gwr6IMoz7Gtt5RjF0acvtATgjDXSG7psAigMNwceuV0U7dErfnGPyO8x378W/QmGKqle7c+/HSeWJ9GHuv6CD9ZKlz3sVQzW37LoEmDmdTuDKnBVdmvKwwv/qy0884Eq74+tLjG9mHDlbMDRMW/euCJVuFuQX7mXNdz+sIYEDa1Ia+xcidl5V+pukqm2CgyASUxScB7cyB9S4pDTR0OCQU+phQ8j1Qqx00mq7yqiGo9QWTBi5NeXaCTwg9qK+3qHoLULl2igilbnaS6LMWy97Zt+WqnPLp0ge0zAy5pGxT9aruq+kfnLozf0UXdMwxlgVvAF+4kaTvh2UlKxkUoZgpWkFOxnptObBPJOLl0dbLqXMP2FF/zs9ObugN+ksFatPuiVz0zRmaglo/zc7M1qJUUWhLzSWvppIzRFTNIBcdSPSJBk0OxN+wujDqWu37hkmH7n9ulcTwpwkfbIO/0fUklE1Ru40vWfXbLvYh9zYAjoQ3VvmuTtMgvNatXrPVdS5wN5TNhYo/sdEaeWhTNA59+1Qyu9/TLrJVypHiBRIMWKxXK+F1nbAVknOCBr4Py6x3WQkKCPF+ToN1PsYBJEPjIUtd/pw0h0irviug7VaXsbOtfQFiRbQOx3UtiKjipatnvLxHci0ceaWGimmCk5sW6zItl6m8a6POv9f3CeudOhJCVSq1XpHblMea7ldriXhOAW0Ll6CrFslaq6gOSsqYSfe4gVFuNGkR+TbDvct0ssCjIz6vI7+FjD0VDXBtqnPcBKpbA+IYreZmG30irxttqzLoOgxVlAteeltd+fsHYiRr9BNr5s90ZU2DKz4verjjpSNxP14rof+cuqsSQckuHnRQXSZlPduEF+B9BFwJsbgWx7WyR9wOvAF6x7rgDaZ2w1DTm+fkgtj2Ct666tk+uIdPSVDHFLC/UKWpfVlIMmOqMKfNxCKk4XvG50Or47GahkzQ4NChJAQqQa9omykHLeuskMzPvu1nR5fsLlld5jihfR/hNP7XNFRwLI18pcCgK+yZjfH+IZIZKDS+ieT/TXgsf/Jsl/MuBnMlCMdccUWuJs724loFi0vuXYbnw1vG7XpxLty4K4RBT5Qe5OQ7N/slpzKJKJDRJCJIcggh5tyI70bcfWQ/k9KyIvLDMD6htTK5JNOnS/Y3wPZDLKui0Tyqc8zq6m2AMapv1J+Z74c+dkVtK3QnoVHrHQj3X4Oyx9eKTmJ3NfSqUmij0uTUlTc30atH/+oYZTlKS5eFzk8YSk7bbbphVS6PzJ8Nzsdy6C1phGZVdkp6nGIy1PkfrcJlCz+0i+oQgB3ILoiuNkHv3/TOb9LHHWNtMyQwDSudMV3Ktv2ZcjdVW8q7We62n3VpdW72b8D01BDoGZwuoxoNbnFtbuVlwASY29krZ/V+KUxbREt1oQQunS4WnUK6Q/KFZku1iJmVNozTmrW37hXC1KJ/xlSiutb49v4vWGVv2x7IB+f4q0buNnRg39goeJiBkwpz9UT7X67DiJn7RXcs93fQS86sOxMzoTEMsx6PTk3pyy+RQgcRYzzEkTPU6jwvGeKYIfKmBKxrncUjCSQIO2TOnuDZkXFFEuAORO/Le7tQ7H/j6F8P43I/lZleZZ5llsg8j2G6HPmytGEw5PP0+aVNmSG0eWYvXm46M5IV3ZeImlnum1TQpXZqA0OIfyis7bAVb1pz4Ib5bSl5p/BYRfsxGLpO8SwJpJ8y56mOvNhP8DKho5GFEnpH7I9zK0w0CQp+YEgQ6/yq7pLR2jemRYzvV9Xm6sn7pxK/JPzKOUCLQKR/gzK8cStJWxZe3llDAjctPKsImpAar7CuKSNw3hlTWTo85LsKVQsnANGV79fyGXZc12Q6rm3zU3PuP3eOZIC928w6admWpMj/zYen8qmCVoaoCirzbZBXdFAbUfuFprMKHr+t8lrFQJ0frsFM6y0xGWjJVd8gTUOjRHJMTN5akhdxuk9YvvlyQvaTIQtG8biJHZkpakyKEafXJRaRke152SHr6leR33qIpwfB27hKZlHFTka0CWhbAFNdWrRlzhcm4n0WwjiAU6j0TphO7AlfVHVQntLe+Z2a6aPrGVslhqBub26rJKeDfnWRRJL9iQ5PPaTpL65sXliZlsNbPstuCQz+Op0q2KUprXVpl8vvWPi8/4xpum98kL5K+lMRXHRFkQukcjoDkAB0T02aBtkdLFX+kATkXfEOdGgoyrR58VqVy51XiQKlU2isvFZWA1udI2nYjOPzYjeoNfQjydiNbfjtBQHlurqu4pQrl2zbUNt5xiZI3nLAkOyQArMMpyFNpnrb/UdoP5xqQ+9x3lOJZWpiB5Rgitnv7LPDN976HDhhunsMXg5TtvsBLxKWyTt5XvwzLFSc9N0i5PosuMSKBb0jCVo00sxsA+Nq7341gO70HLec405XyjPTU7wo8S8xEPpD9mrrFu1JkQnKDWrH3BGV37758DmGpfOpXaaG/1pfKV/puXb69WReVXvVNPfwfY9XN46h0qoyxLybz9x2wuLrKfNfx6rvezwvf9o8BmPyG0/JygKyh6+lela+deF+/0peF862P/SEfe90b2BQCWzdtYoDaDnuQvism7S0RhAEyagL/rEHe36atRETS9yhJ5eGehmcF5CdYPCff2H3FHMpSLS0h++SLyusKE1/s5ELo1CKfLtrul+MY6dBXdVF/s1N51hhljAkqYsJAhNGFC5wZjWiBuY0boG1zIODUmGWXUDXDS5WV1wFM3tYg5x9ejxek71haXmEEXNa2zGzcANG2OwwYYweIMV74bivyb1rhjwYh0KC0wb7IxwIQtwzS5LxTVjhe1wgn3JiNcU7u3n3FnOLrAyohyDpX+YXVDFLENqTpkhX0bg2q1Q90qrMdvK1D/1lUrksrSJJz08nnagnXyiZOf/urPsU1MVtB5edr4fokiagnRXK4Rd7bwl2tsNgiaQ/KshNKK2VHlCbk/dKceMrElFuB/b3eGATm5Bu7dsyBLmWK84BKHUWmpOgM8265Xi0H6KMLwQTQqy2NHqstcuvS33kCRLgO1TvUWiN/pDCvnvp0VlVRzJRlZqeenFuOTCqxTEdXwNdE+CzIZ1AeygkUicn4lqwyyXTBBIInpQXfpWJWbcQTbTqZIAWYk7t3XrEDYdn3FvQ6jDucibVxFRDXu9v1vWamK8UKeooQ+gRRfSxlioqsCyDjKl+eQfRqQa4V+H6QqwV2IrId1W0Im0R1g9iKRIBOhVVgBTivyvcUngQORvReVB8FDqqymqc3hVZVZ4G0nUHJbdoQEiSlueHkF9rk4Nuk/U25V4nCqnBVs1J7DuDxpAtIN/2/9H9BBl+tGuoAAAAASUVORK5CYII=';

    const PANEL_CSS = `
#mh-cover-panel{--mh-bg: #fff !important;--mh-text: #333 !important;--mh-border: #ccc !important;--mh-header: #000 !important;--mh-input-bg: #f5f5f5 !important;--mh-input-border: #ddd !important;--mh-label: #666 !important;--mh-top-border: #e0e0e0 !important;--mh-status: #666 !important;--mh-hover: rgba(0,0,0,.06) !important;--mh-glass: rgba(255,255,255,.95) !important;--mh-sheen: rgba(255,255,255,.6) !important;color-scheme: light !important}
#mh-cover-panel[data-theme="dark"]{--mh-bg: #0f1113 !important;--mh-text: #ddd !important;--mh-border: #222 !important;--mh-header: #fff !important;--mh-input-bg: #111 !important;--mh-input-border: #222 !important;--mh-label: #bbb !important;--mh-top-border: #1a1a1a !important;--mh-status: #9aa !important;--mh-hover: rgba(255,255,255,.07) !important;--mh-glass: rgba(15,17,19,.95) !important;--mh-sheen: rgba(255,255,255,.08) !important;color-scheme: dark !important}
#mh-cover-panel,#mh-cover-panel *{box-sizing: border-box !important}
#mh-cover-panel{position: fixed !important;right: 12px !important;top: 100px !important;z-index: 2147483647 !important;display: flex !important;flex-direction: column !important;width: 264px !important;max-width: calc(100vw - 24px) !important;max-height: 85vh !important;padding: 10px !important;overflow: visible !important;background: var(--mh-glass) !important;-webkit-backdrop-filter: blur(10px) saturate(120%) !important;backdrop-filter: blur(10px) saturate(120%) !important;color: var(--mh-text) !important;border: 1px solid var(--mh-border) !important;border-radius: 10px !important;box-shadow: inset 0 1px 0 var(--mh-sheen) !important;font: 12px/1.35 system-ui,-apple-system,"Segoe UI",Roboto,Arial !important}
#mh-cover-panel .mh-head{display: flex !important;flex: 0 0 auto !important;justify-content: space-between !important;align-items: center !important;gap: 6px !important;margin-bottom: 8px !important;cursor: pointer !important;-webkit-user-select: none !important;-moz-user-select: none !important;user-select: none !important}
#mh-cover-panel .mh-head *{-webkit-user-select: none !important;-moz-user-select: none !important;user-select: none !important}
#mh-cover-panel .mh-title{flex: 1 1 auto !important;min-width: 0 !important;overflow: hidden !important;white-space: nowrap !important;text-overflow: ellipsis !important;font-size: 11px !important;font-weight: 600 !important;color: var(--mh-header) !important}
#mh-cover-panel .mh-user{font-weight: 400 !important;color: var(--mh-label) !important}
#mh-cover-panel .mh-head-actions{display: flex !important;flex: 0 0 auto !important;gap: 4px !important;align-items: center !important}
#mh-cover-panel .mh-icon-btn{position: relative !important;display: block !important;width: 16px !important;height: 16px !important;padding: 0 !important;margin: 0 !important;border: none !important;background: none !important;color: #8a8a8a !important;cursor: pointer !important}
#mh-cover-panel .mh-icon-btn:hover{color: var(--mh-header) !important}
#mh-cover-panel .mh-icon-settings::before{content: "" !important;position: absolute !important;inset: 0 !important;background: currentColor !important;-webkit-mask:${MH_SETTINGS_ICON} center/contain no-repeat !important;mask:${MH_SETTINGS_ICON} center/contain no-repeat !important}
#mh-cover-panel .mh-icon-collapse::before{content: "" !important;position: absolute !important;inset: 0 !important;background: currentColor !important;-webkit-mask:${MH_COLLAPSE_ICON} center/contain no-repeat !important;mask:${MH_COLLAPSE_ICON} center/contain no-repeat !important}
#mh-cover-panel .mh-icon-theme::before{content: "" !important;position: absolute !important;inset: 0 !important;background: currentColor !important;-webkit-mask:${MH_MOON_ICON} center/contain no-repeat !important;mask:${MH_MOON_ICON} center/contain no-repeat !important}
#mh-cover-panel[data-theme="dark"] .mh-icon-theme::before{-webkit-mask:${MH_SUN_ICON} center/contain no-repeat !important;mask:${MH_SUN_ICON} center/contain no-repeat !important}
#mh-cover-panel .mh-icon-chevron::before{content: "" !important;position: absolute !important;inset: 0 !important;background: currentColor !important;-webkit-mask:${MH_CHEVRON_DOWN_ICON} center/contain no-repeat !important;mask:${MH_CHEVRON_DOWN_ICON} center/contain no-repeat !important}
#mh-cover-panel .mh-icon-close::before,#mh-cover-panel .mh-icon-close::after{content: "" !important;position: absolute !important;left: 1px !important;right: 1px !important;top: 50% !important;height: 2px !important;margin-top: -1px !important;border-radius: 1px !important;background: currentColor !important}
#mh-cover-panel .mh-icon-close::before{transform: rotate(45deg) !important}
#mh-cover-panel .mh-icon-close::after{transform: rotate(-45deg) !important}
#mh-cover-panel .mh-scroll{margin-left: -10px !important;margin-right: -10px !important;padding-left: 10px !important;padding-right: 10px !important;flex: 1 1 auto !important;min-height: 0 !important;overflow: visible !important;scrollbar-width: thin !important;scrollbar-color: var(--mh-border) transparent !important}
#mh-cover-panel .mh-body,#mh-cover-panel #mh-batch-main{border-top: 1px solid var(--mh-top-border) !important;padding-top: 8px !important;margin-left: -10px !important;margin-right: -10px !important;padding-left: 10px !important;padding-right: 10px !important}
#mh-cover-panel .mh-info{margin-bottom: 8px !important;color: var(--mh-text) !important}
#mh-cover-panel .mh-info b{color: var(--mh-header) !important}
#mh-cover-panel .mh-row{display: flex !important;gap: 8px !important;margin-bottom: 8px !important}
#mh-cover-panel .mh-btn,#mh-cover-panel .mh-save{--mh-btn-base: linear-gradient(135deg,#d51007 0%,#ff6a00 100%);border: 1px solid transparent !important;border-radius: 5px !important;background: var(--mh-btn-base) !important;background-origin: border-box !important;background-repeat: no-repeat !important;color: #fff !important;height: 32px !important;padding: 0 12px !important;font-size: 12px !important;font-weight: 600 !important;line-height: 1 !important;box-shadow: 0 1px 5px rgba(213,16,7,.10) !important;text-shadow: none !important;cursor: pointer !important;transition: filter .15s ease, background .13s, border-color .13s !important}
#mh-cover-panel .mh-btn:hover:not(:disabled),#mh-cover-panel .mh-save:hover:not(:disabled){filter: brightness(1.07) !important}
#mh-cover-panel .mh-btn:active:not(:disabled),#mh-cover-panel .mh-save:active:not(:disabled){filter: brightness(.92) !important}
#mh-cover-panel .mh-btn:disabled{opacity: .6 !important;cursor: default !important}
#mh-cover-panel .mh-btn:focus-visible,#mh-cover-panel .mh-save:focus-visible{outline: 2px solid rgba(255,106,0,.45) !important;outline-offset: 1px !important}
#mh-cover-panel .mh-btn-lg{flex: 1 !important}
#mh-cover-panel .mh-btn-blue{--mh-btn-base: linear-gradient(135deg,#d51007 0%,#ff6a00 100%)}
#mh-cover-panel .mh-btn-green{--mh-btn-base: linear-gradient(135deg,#d51007 0%,#ff6a00 100%)}
#mh-cover-panel .mh-btn-red{--mh-btn-base: #b00000}
#mh-cover-panel .mh-save{--mh-btn-base: linear-gradient(135deg,#d51007 0%,#ff6a00 100%)}
#mh-cover-panel .mh-btn-tinted-square{--mh-tint-rgb: 213,16,7;--mh-tint-fg: #d51007;border-radius: 6px !important;background: rgba(var(--mh-tint-rgb), .12) !important;border: 1px solid rgba(var(--mh-tint-rgb), .3) !important;color: var(--mh-tint-fg) !important;transition: background .15s ease, border-color .15s ease, color .15s ease !important}
#mh-cover-panel[data-theme="dark"] .mh-btn-tinted-square{--mh-tint-rgb: 255,138,128;--mh-tint-fg: #ff8a80;background: rgba(var(--mh-tint-rgb), .1) !important;border-color: rgba(var(--mh-tint-rgb), .25) !important}
#mh-cover-panel .mh-btn-tinted-square:hover:not(:disabled){background: rgba(var(--mh-tint-rgb), .22) !important;border-color: rgba(var(--mh-tint-rgb), .5) !important;filter: none !important}
#mh-cover-panel[data-theme="dark"] .mh-btn-tinted-square:hover:not(:disabled){background: rgba(var(--mh-tint-rgb), .2) !important;border-color: rgba(var(--mh-tint-rgb), .45) !important}
#mh-cover-panel .mh-btn-tinted-square:active:not(:disabled){background: rgba(var(--mh-tint-rgb), .3) !important;filter: none !important}
#mh-cover-panel .mh-btn-tinted-square:focus-visible{outline: 2px solid rgba(var(--mh-tint-rgb), .55) !important;outline-offset: 1px !important}
#mh-cover-panel .mh-btn-tinted-square svg{transition: transform .25s ease !important}
#mh-cover-panel .mh-btn-tinted-square:hover:not(:disabled) svg{transform: rotate(-90deg) !important}
@media (prefers-reduced-motion: reduce){#mh-cover-panel .mh-btn-tinted-square svg{transition: none !important}#mh-cover-panel .mh-btn-tinted-square:hover:not(:disabled) svg{transform: none !important}}
#mh-cover-panel .mh-status{margin-top: 6px !important;text-align: center !important;font-size: 12px !important;color: var(--mh-status) !important}
#mh-cover-panel .mh-error{color: #d32f2f !important}
#mh-cover-panel .mh-settings{border-top: 1px solid var(--mh-top-border) !important;padding-top: 8px !important;margin-left: -10px !important;margin-right: -10px !important;padding-left: 10px !important;padding-right: 10px !important}
#mh-cover-panel .mh-field{margin-bottom: 6px !important}
#mh-cover-panel .mh-field>label{display: block !important;margin: 0 0 3px !important;color: var(--mh-label) !important}
#mh-cover-panel .mh-field.mh-field-inline{display: flex !important;align-items: center !important;justify-content: space-between !important;gap: 8px !important}
#mh-cover-panel .mh-field.mh-field-inline>label{flex: 1 1 auto !important;min-width: 0 !important;margin: 0 !important;line-height: 1.25 !important}
#mh-cover-panel .mh-field.mh-field-block{display: block !important;margin-bottom: 8px !important}
#mh-cover-panel .mh-field.mh-field-block>label{display: block !important;margin: 0 0 4px 0 !important;line-height: 1.25 !important}
#mh-cover-panel .mh-field.mh-field-block>select.mh-input{display: block !important;width: 100% !important;max-width: 100% !important;box-sizing: border-box !important}
#mh-cover-panel .mh-field.mh-field-inline>.mh-input{flex: 0 0 auto !important;width: 58px !important}
#mh-cover-panel .mh-field.mh-field-inline>select.mh-input{width: 120px !important}
#mh-cover-panel .mh-details{margin: 0 0 6px !important}
#mh-cover-panel .mh-details>summary{display: list-item !important;padding: 2px 0 !important;color: var(--mh-label) !important;font-size: 12px !important;cursor: pointer !important;user-select: none !important}
#mh-cover-panel .mh-details>summary:hover{color: var(--mh-header) !important}
#mh-cover-panel .mh-details[open]>summary{margin-bottom: 4px !important}
#mh-cover-panel .mh-options-scroll{box-sizing: border-box !important;max-height: 84px !important;overflow-y: auto !important;padding: 4px 4px 1px !important;border: 1px solid var(--mh-input-border) !important;border-radius: 8px !important;background: var(--mh-input-bg) !important;scrollbar-width: thin !important;scrollbar-color: var(--mh-border) transparent !important}
#mh-cover-panel .mh-field-sm{margin: 0 0 3px !important}
#mh-cover-panel .mh-check{display: flex !important;align-items: center !important;gap: 6px !important;margin: 0 !important;color: var(--mh-label) !important;cursor: pointer !important}
#mh-cover-panel .mh-check input{margin: 0 !important;accent-color: #d51007 !important}
#mh-cover-panel .mh-source-count{font-weight: bold !important;color: var(--mh-header) !important}
#mh-cover-panel .mh-sources{display: flex !important;flex-wrap: wrap !important;max-height: 84px !important;overflow-y: auto !important;padding: 4px !important;border: 1px solid var(--mh-input-border) !important;border-radius: 8px !important;background: var(--mh-input-bg) !important;scrollbar-width: thin !important;scrollbar-color: var(--mh-border) transparent !important}
#mh-cover-panel .mh-source{display: flex !important;align-items: center !important;width: 50% !important;margin: 0 0 3px !important}
#mh-cover-panel .mh-source.is-hidden{display: none !important}
#mh-cover-panel .mh-source input{margin: 0 6px 0 0 !important;accent-color: #d51007 !important}
#mh-cover-panel .mh-source label{flex-grow: 1 !important;text-align: left !important;color: var(--mh-label) !important;cursor: pointer !important}
#mh-cover-panel .mh-warn{margin-top: 4px !important;color: #ff6b6b !important;font-size: 11px !important}
#mh-cover-panel .mh-input{width: 100% !important;height: 26px !important;padding: 2px 6px !important;border-radius: 6px !important;background: var(--mh-input-bg) !important;border: 1px solid var(--mh-input-border) !important;color: var(--mh-text) !important;font: inherit !important}
#mh-cover-panel select.mh-input{cursor: pointer !important;outline: none !important}
#mh-cover-panel .mh-input:focus{outline: none !important;border-color: #d51007 !important}
#mh-cover-panel .mh-save{width: 100% !important;margin-top: 2px !important;margin-bottom: 3px !important}
#mh-cover-panel .mh-statusbar{display: flex;flex: 0 0 auto !important;align-items: flex-start !important;gap: 8px !important;margin-top: 8px !important;padding-top: 6px !important;border-top: 1px solid var(--mh-top-border) !important;margin-left: -10px !important;margin-right: -10px !important;padding-left: 10px !important;padding-right: 10px !important}
#mh-cover-panel .mh-batch-status{display: -webkit-box !important;-webkit-box-orient: vertical !important;-webkit-line-clamp: 1 !important;line-clamp: 1 !important;flex: 1 1 auto !important;min-width: 0 !important;margin: 0 !important;overflow: hidden !important;overflow-wrap: anywhere !important;text-align: center !important;font-size: 11px !important;line-height: 15px !important;color: var(--mh-status) !important}
#mh-cover-panel .mh-batch-status.mh-error{color: #d32f2f !important}
#mh-cover-panel .mh-action{margin-top: 6px !important;font-size: 11px !important;line-height: 15px !important;text-align: center !important;overflow-wrap: anywhere !important;color: #d32f2f !important}
#mh-cover-panel .mh-action a{color: inherit !important;text-decoration: underline !important;font-weight: bold !important}
#mh-cover-panel .mh-batch-status.is-expanded{display: block !important;-webkit-line-clamp: unset !important;line-clamp: unset !important;overflow: visible !important}
#mh-cover-panel .mh-status-toggle{display: none !important;flex: 0 0 16px !important;margin-top: -1px !important}
#mh-cover-panel .mh-status-toggle.is-on{display: block !important}
#mh-cover-panel .mh-statusbar.is-expanded .mh-status-toggle{transform: rotate(180deg) !important}
#mh-cover-panel .mh-batch-actions{display: flex !important;align-items: stretch !important;gap: 6px !important;margin-bottom: 8px !important}
#mh-cover-panel .mh-split{position: relative !important;display: flex !important;flex: 1 !important;min-width: 0 !important;background: linear-gradient(135deg,#d51007 0%,#ff6a00 100%) !important;border-radius: 5px !important;box-shadow: 0 1px 5px rgba(213,16,7,.10) !important}
#mh-cover-panel .mh-split-main{flex: 1 !important;min-width: 0 !important;border-top-right-radius: 0 !important;border-bottom-right-radius: 0 !important;background: transparent !important;box-shadow: none !important}
#mh-cover-panel .mh-split-arrow{flex: 0 0 30px !important;width: 30px !important;padding: 0 !important;display: flex !important;align-items: center !important;justify-content: center !important;border-top-left-radius: 0 !important;border-bottom-left-radius: 0 !important;border-left: 1px solid rgba(255,255,255,.3) !important;background: transparent !important;box-shadow: none !important}
#mh-cover-panel .mh-split>.mh-btn:hover:not(:disabled){background: rgba(255,255,255,.12) !important;filter: none !important}
#mh-cover-panel .mh-split>.mh-btn:active:not(:disabled){background: rgba(0,0,0,.08) !important;filter: none !important}
#mh-cover-panel .mh-split.is-red{background: #b00000 !important;box-shadow: 0 1px 5px rgba(176,0,0,.10) !important}
#mh-cover-panel .mh-btn svg{display: block !important;width: 16px !important;height: 16px !important;pointer-events: none !important}
#mh-cover-panel .mh-split-menu{position: absolute !important;top: calc(100% + 4px) !important;left: 0 !important;right: 0 !important;z-index: 5 !important;padding: 0 !important;border: 0 !important;border-radius: 5px !important;overflow: hidden !important;background: var(--mh-bg) !important;box-shadow: 0 6px 20px rgba(0,0,0,.22) !important}
#mh-cover-panel .mh-split-menu[hidden]{display: none !important}
#mh-cover-panel .mh-menu-item[hidden]{display: none !important}
#mh-cover-panel .mh-menu-item{display: block !important;width: 100% !important;margin: 0 !important;border-radius: 0 !important;white-space: nowrap !important;overflow: hidden !important;text-overflow: ellipsis !important;font-size: 11px !important}
#mh-cover-panel .mh-icon-action{flex: 0 0 32px !important;width: 32px !important;padding: 0 !important;display: flex !important;align-items: center !important;justify-content: center !important}
#mh-cover-panel #mh-batch-reset svg{width: 22px !important;height: 22px !important}
#mh-cover-panel .mh-batch-actions .mh-btn{padding: 0 10px !important}
#mh-cover-panel .mh-check.is-disabled{opacity: .45 !important;cursor: default !important}
#mh-cover-panel .mh-check input:disabled{cursor: default !important}
#mh-cover-panel .mh-btn-grow{flex: 1 !important}
#mh-cover-panel #mh-batch-list{max-height: 30vh !important;overflow-x: hidden !important;overflow-y: auto !important;padding: 2px !important;border: 1px solid var(--mh-input-border) !important;border-radius: 8px !important;background: var(--mh-input-bg) !important;scrollbar-width: thin !important;scrollbar-color: var(--mh-border) transparent !important}
#mh-cover-panel .mh-empty{padding: 10px 6px !important;text-align: center !important;font-size: 12px !important;color: var(--mh-label) !important}
#mh-cover-panel .mh-batch-item{display: flex !important;align-items: center !important;gap: 7px !important;padding: 3px 4px !important;border-radius: 6px !important;cursor: pointer !important}
#mh-cover-panel .mh-batch-item:hover{background: var(--mh-hover) !important}
#mh-cover-panel .mh-batch-item.mh-done .mh-batch-text,#mh-cover-panel .mh-batch-item.mh-skipped .mh-batch-text{opacity: .7 !important}
#mh-cover-panel[data-theme="dark"] .mh-batch-item.mh-done .mh-batch-text,#mh-cover-panel[data-theme="dark"] .mh-batch-item.mh-skipped .mh-batch-text{opacity: .8 !important}
#mh-cover-panel .mh-thumb{position: relative !important;flex: 0 0 30px !important;width: 30px !important;height: 30px !important;border-radius: 3px !important;overflow: hidden !important;background: var(--mh-hover) !important;transform-origin: center center !important;transition: transform .16s ease, box-shadow .16s ease !important}
#mh-cover-panel .mh-thumb img{display: block !important;width: 100% !important;height: 100% !important;object-fit: cover !important}
#mh-cover-panel .mh-batch-text{flex: 1 !important;min-width: 0 !important;line-height: 1.25 !important}
#mh-cover-panel .mh-batch-album,#mh-cover-panel .mh-batch-artist{white-space: nowrap !important;overflow: hidden !important;text-overflow: ellipsis !important}
#mh-cover-panel .mh-batch-album{font-size: 12px !important;font-weight: 600 !important;color: var(--mh-header) !important}
#mh-cover-panel .mh-batch-artist{font-size: 11px !important;color: var(--mh-label) !important}
#mh-cover-panel .mh-state{position: relative !important;flex: 0 0 14px !important;width: 14px !important;height: 14px !important;border-radius: 50% !important;box-sizing: border-box !important;transition: background-color .2s ease, border-color .2s ease, opacity .2s ease !important}
#mh-cover-panel .mh-state-idle{border: 2px solid rgba(213,16,7,.65) !important}
#mh-cover-panel .mh-state-ok{border: 2px solid #8a8a8a !important}
#mh-cover-panel .mh-state-skipped{border: 2px dashed #8a8a8a !important;opacity: .75 !important}
#mh-cover-panel .mh-state-searching{background: #d51007 !important;transform: scale(.62) !important;animation: mh-ping 1.35s cubic-bezier(.3,.6,.5,1) infinite !important}
#mh-cover-panel .mh-state-uploading{border: 2px solid rgba(213,16,7,.18) !important;border-top-color: #d51007 !important;border-right-color: #ff6a00 !important;animation: mh-spin .9s linear infinite !important}
#mh-cover-panel .mh-state-done{background: transparent !important;border: 2px solid #28a745 !important;background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2328a745' stroke-width='3.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m5 12.5 4.2 4.2L19 7'/%3E%3C/svg%3E") !important;background-repeat: no-repeat !important;background-position: center !important;background-size: 78% !important;animation: mh-pop .38s cubic-bezier(.25,1.5,.45,1) both !important}
#mh-cover-panel .mh-thumb[data-mh-open-idx]{cursor: pointer !important}
#mh-cover-panel .mh-thumb:hover,#mh-cover-panel .mh-thumb:focus-visible{transform: scale(1.07) !important;z-index: 5 !important;box-shadow: 0 2px 6px rgba(0,0,0,.18) !important}
#mh-cover-panel .mh-thumb:focus-visible{outline: 2px solid #ff6a00 !important;outline-offset: 1px !important}
@media (prefers-reduced-motion: reduce){
#mh-cover-panel .mh-thumb{transition: none !important}
#mh-cover-panel .mh-thumb:hover,#mh-cover-panel .mh-thumb:focus-visible{transform: none !important}
}
#mh-cover-panel .mh-state-error{background: #d32f2f !important;animation: mh-shake .45s ease-in-out both !important}
#mh-cover-panel .mh-state-retry{flex: 0 0 16px !important;width: 16px !important;height: 16px !important;background: #d32f2f !important;cursor: pointer !important;animation: mh-shake .45s ease-in-out both !important}
#mh-cover-panel .mh-state-retry:hover,#mh-cover-panel .mh-state-retry:focus-visible{background: #b71c1c !important;outline: none !important}
#mh-cover-panel .mh-state-retry::after{content: "\\21BB" !important;position: absolute !important;inset: 0 !important;font: 700 12px/16px Arial,sans-serif !important;text-align: center !important;color: #fff !important}
#mh-cover-panel .mh-state-error::after{content: "!" !important;position: absolute !important;inset: 0 !important;font: 700 10px/14px Arial,sans-serif !important;text-align: center !important;color: #fff !important}



#mh-fab{--mh-bg: #fff !important;--mh-border: #ccc !important}
#mh-fab[data-theme="dark"]{--mh-bg: #0f1113 !important;--mh-border: #222 !important}
#mh-fab{position: fixed !important;right: 0 !important;top: 100px !important;z-index: 2147483646 !important;display: flex !important;align-items: center !important;justify-content: flex-start !important;box-sizing: border-box !important;width: 44px !important;height: 50px !important;padding: 0 0 0 1px !important;margin: 0 !important;border: 2px solid var(--mh-border) !important;border-right: 0 !important;border-radius: 12px 0 0 12px !important;background: var(--mh-bg) !important;box-shadow: none !important;cursor: pointer !important;visibility: hidden !important;pointer-events: none !important;transform: translateX(100%) !important;transition: transform .24s cubic-bezier(.5,0,.8,.4),width .18s ease,background-color .18s ease,box-shadow .18s ease,visibility 0s linear .3s !important;opacity: .92 !important}
#mh-fab.is-visible{visibility: visible !important;pointer-events: auto !important;transform: translateX(0) !important;transition: transform .32s cubic-bezier(.2,.9,.3,1.15) .1s,width .18s ease,background-color .18s ease,box-shadow .18s ease,visibility 0s linear 0s !important}
#mh-cover-panel.mh-no-anim,#mh-cover-panel.mh-no-anim.is-collapsed{transition: none !important}
#mh-fab.mh-no-anim{transition: none !important}
#mh-fab:hover{width: 50px !important;box-shadow: 0 0 0 2px rgba(255,106,0,.22),0 0 12px rgba(213,16,7,.12) !important}
#mh-fab:focus-visible{box-shadow: 0 0 0 2px rgba(255,106,0,.35),0 0 14px rgba(213,16,7,.18) !important;outline: none !important}
#mh-fab img{display: block !important;width: 40px !important;height: 40px !important;border-radius: 50% !important;pointer-events: none !important}
#mh-cover-panel{transition: transform .3s cubic-bezier(.2,.8,.3,1),opacity .2s ease,visibility 0s linear 0s !important}
#mh-cover-panel.is-collapsed{transform: translateX(calc(100% + 24px)) !important;opacity: 0 !important;visibility: hidden !important;pointer-events: none !important;transition: transform .26s cubic-bezier(.5,0,.8,.4),opacity .2s ease .08s,visibility 0s linear .3s !important}
html body .mh-missing-border{position: absolute !important;top: 0 !important;left: 0 !important;right: 0 !important;bottom: 0 !important;border: 3px solid #d32f2f !important;border-radius: inherit !important;pointer-events: none !important;z-index: 10 !important}
html body .mh-missing-border[data-mh-state="done"]{border-color: #28a745 !important}
html body .mh-missing-badge{position: absolute !important;top: -10px !important;right: -10px !important;width: 24px !important;height: 24px !important;display: flex !important;align-items: center !important;justify-content: center !important;border: 2px solid #fff !important;border-radius: 50% !important;background: #d32f2f !important;color: #fff !important;font: 300 20px/24px Arial,sans-serif !important;cursor: pointer !important;z-index: 11 !important;box-shadow: 0 0 1px rgba(0,0,0,.04) !important;transition: transform .2s,background .2s !important}
html body .mh-missing-badge:hover{background: #e53935 !important;transform: scale(1.1) !important}
html body .mh-missing-badge[data-mh-state="done"]{background: #28a745 !important;font-size: 15px !important}
html body .mh-missing-badge[data-mh-state="done"]:hover{background: #2e7d32 !important}
@keyframes mh-spin{to{transform: rotate(360deg)}}
@keyframes mh-pulse{0%,100%{opacity: 1}50%{opacity: .35}}
@keyframes mh-ping{0%{box-shadow: 0 0 0 0 rgba(213,16,7,.42)}70%{box-shadow: 0 0 0 7px rgba(213,16,7,0)}100%{box-shadow: 0 0 0 0 rgba(213,16,7,0)}}
@keyframes mh-pop{0%{transform: scale(.4)}60%{transform: scale(1.12)}100%{transform: scale(1)}}
@keyframes mh-shake{0%,100%{transform: translateX(0)}20%{transform: translateX(-2px)}40%{transform: translateX(2px)}60%{transform: translateX(-1.5px)}80%{transform: translateX(1px)}}
#mh-cover-panel .mh-state.mh-settled{animation: none !important}
@media (prefers-reduced-motion: reduce){
#mh-cover-panel .mh-state,#mh-cover-panel .mh-state::after{animation: none !important}
}
`;

    function ensurePanelStyles() {
        if ($mh('#mh-panel-styles')) return;
        const style = document.createElement('style');
        style.id = 'mh-panel-styles';
        style.className = 'darkreader';
        style.setAttribute('data-darkreader-ignore', '');
        style.textContent = PANEL_CSS;
        (document.head || document.documentElement).appendChild(style);
    }

    function panelTheme() {
        if (MH_CONFIG.theme === 'auto') {
            try { return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; }
            catch (e) { return 'light'; }
        }
        return MH_CONFIG.theme === 'dark' ? 'dark' : 'light';
    }

    function buildSettingsPanelHtml() {
        return `
            <div id="mh-settings-panel" class="mh-settings" style="display:none;">
                <div class="mh-field mh-field-block">
                    <label for="mh-search-engine">Search Engine:</label>
                    <select id="mh-search-engine" class="mh-input">
                        <option value="builtin">Built-in Search</option>
                        <option value="website">covers.musichoarders.xyz (Website)</option>
                    </select>
                </div>
                <div class="mh-field">
                    <label>Sources: <span id="mh-source-counter" class="mh-source-count">0/9</span></label>
                    <div id="mh-sources-checkboxes" class="mh-sources">
                        ${ALL_SOURCES.map(source => {
                            const slug = createSourceSlug(source);
                            return `
                                <div class="mh-source" data-source-name="${esc(source)}">
                                    <input type="checkbox" id="mh-source-${slug}" name="mh-sources" value="${esc(source)}" class="mh-source-checkbox">
                                    <label for="mh-source-${slug}">${esc(source)}</label>
                                </div>
                            `;
                        }).join('')}
                    </div>
                    <div id="mh-source-warning" class="mh-warn" style="display:none;">Maximum 9 sources allowed</div>
                </div>
                <details class="mh-details">
                    <summary>Display &amp; Behaviour</summary>
                    <div class="mh-options-scroll">
                    <div class="mh-field-sm">
                        <label class="mh-check"><input type="checkbox" id="mh-show-missing"> Show Missing Artwork Indicators</label>
                    </div>
                    <div class="mh-field-sm">
                        <label class="mh-check"><input type="checkbox" id="mh-open-new-tab"> Open Upload Page In New Tab</label>
                    </div>
                    <div class="mh-field-sm">
                        <label class="mh-check"><input type="checkbox" id="mh-open-cov"> Open Search Instead Of Upload Page</label>
                    </div>
                    <div class="mh-field-sm">
                        <label class="mh-check"><input type="checkbox" id="mh-compress-images"> Compress Large Images</label>
                    </div>
                    <div class="mh-field-sm">
                        <label class="mh-check"><input type="checkbox" id="mh-animate"> Animate FAB/Panel</label>
                    </div>
                    <div class="mh-field-sm">
                        <label class="mh-check"><input type="checkbox" id="mh-show-batch-panel"> Batch Mode: Show Batch Window/FAB</label>
                    </div>
                    <div class="mh-field-sm">
                        <label class="mh-check"><input type="checkbox" id="mh-start-collapsed-batch"> Batch Mode: Start Panel Collapsed</label>
                    </div>
                    <div class="mh-field-sm">
                        <label class="mh-check"><input type="checkbox" id="mh-batch-only-missing"> Batch Mode: Only Missing Artwork</label>
                    </div>
                    <div class="mh-field-sm">
                        <label class="mh-check"><input type="checkbox" id="mh-hide-uploaded-next-run"> Batch Mode: Hide Uploaded Next Run</label>
                    </div>
                    </div>
                </details>
                <div class="mh-field mh-field-inline">
                    <label for="mh-batch-pages">Pages To Scan In Batch Mode:</label>
                    <input type="number" id="mh-batch-pages" class="mh-input" min="1" max="50">
                </div>
                <div class="mh-field mh-field-inline">
                    <label for="mh-res-input">Minimal Resolution:</label>
                    <input type="number" id="mh-res-input" class="mh-input" min="0">
                </div>
                <div class="mh-field mh-field-inline">
                    <label for="mh-country-select">Country:</label>
                    <select id="mh-country-select" class="mh-input">
                        <option value="au">Australia</option>
                        <option value="br">Brazil</option>
                        <option value="ca">Canada</option>
                        <option value="cn">China</option>
                        <option value="fr">France</option>
                        <option value="de">Germany</option>
                        <option value="in">India</option>
                        <option value="it">Italy</option>
                        <option value="jp">Japan</option>
                        <option value="kr">Korea</option>
                        <option value="es">Spain</option>
                        <option value="tw">Taiwan</option>
                        <option value="gb">United Kingdom</option>
                        <option value="us">United States</option>
                    </select>
                </div>
                <div class="mh-field mh-field-inline">
                    <label for="mh-theme-select">Theme:</label>
                    <select id="mh-theme-select" class="mh-input">
                        <option value="auto">Auto (System)</option>
                        <option value="dark">Dark Mode</option>
                        <option value="light">Light Mode</option>
                    </select>
                </div>
                <button id="mh-save-settings" class="mh-save">Save Settings</button>
            </div>
        `;
    }

    function buildHeaderActionsHtml() {
        const dark = panelTheme() === 'dark';
        const themeLabel = dark ? 'Switch to light mode' : 'Switch to dark mode';
        return `
                    <button id="mh-theme-btn" class="mh-icon-btn mh-icon-theme" title="${themeLabel}" aria-label="${themeLabel}"></button>
                    <button id="mh-settings-btn" class="mh-icon-btn mh-icon-settings" title="Settings" aria-label="Settings"></button>
                    <button id="mh-collapse-btn" class="mh-icon-btn mh-icon-collapse" title="Collapse" aria-label="Collapse" aria-expanded="true"></button>
                    <button id="mh-close-btn" class="mh-icon-btn mh-icon-close" title="Close" aria-label="Close"></button>`;
    }

    function bindHeaderActions(panel) {
        const head = panel.querySelector('.mh-head');
        if (head) {
            head.addEventListener('click', (e) => {
                if (e.target.closest('.mh-head-actions')) return;
                setPanelCollapsed(true);
            });
            head.addEventListener('mousedown', (e) => {
                if (e.detail > 1 && !e.target.closest('.mh-head-actions')) e.preventDefault();
            });
        }
        $mh('#mh-theme-btn').addEventListener('click', toggleTheme);
        $mh('#mh-settings-btn').addEventListener('click', toggleSettingsPanel);
        $mh('#mh-collapse-btn').addEventListener('click', () => setPanelCollapsed(true));
        $mh('#mh-close-btn').addEventListener('click', () => { panel.remove(); $mh('#mh-fab')?.remove(); });
    }

    function applyPanelTheme() {
        const theme = panelTheme();
        const panel = $mh('#mh-cover-panel');
        if (panel) panel.dataset.theme = theme;
        const fab = $mh('#mh-fab');
        if (fab) fab.dataset.theme = theme;
        const btn = $mh('#mh-theme-btn');
        if (btn) {
            const label = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
            btn.title = label;
            btn.setAttribute('aria-label', label);
        }
        const select = $mh('#mh-theme-select');
        if (select) select.value = theme;
        pushThemeToPicker();
    }

    function pushThemeToPicker() {
        if (MH_CONFIG.searchEngine !== 'builtin' || !BUILTIN.iframe || !BUILTIN.iframe.contentWindow) return;
        try { BUILTIN.iframe.contentWindow.postMessage({ type: 'LASTFM_THEME', theme: panelTheme() }, '*'); } catch (e) { mhDebug(e); }
    }

    async function toggleTheme() {
        MH_CONFIG.theme = panelTheme() === 'dark' ? 'light' : 'dark';
        applyPanelTheme();
        await saveConfig();
    }

    function ensureFab() {
        if ($mh('#mh-fab')) return;
        const fab = document.createElement('button');
        fab.id = 'mh-fab';
        fab.type = 'button';
        fab.title = 'Expand Last.fm Artwork Upload Helper';
        fab.setAttribute('aria-label', 'Expand panel');
        fab.setAttribute('aria-expanded', 'false');
        fab.dataset.theme = panelTheme();
        const img = document.createElement('img');
        img.alt = '';
        img.src = 'data:image/png;base64,' + FAB_ICON_PNG;
        fab.appendChild(img);
        fab.addEventListener('click', () => setPanelCollapsed(false));
        fab.classList.toggle('mh-no-anim', MH_CONFIG.animate === false);
        document.body.appendChild(fab);
    }

    function setPanelCollapsed(collapsed) {
        UI.collapsed = !!collapsed;
        const panel = $mh('#mh-cover-panel');
        const fab = $mh('#mh-fab');
        if (!panel) return;
        panel.classList.toggle('is-collapsed', !!collapsed);
        if (fab) {
            fab.classList.toggle('is-visible', !!collapsed);
            fab.dataset.theme = panel.dataset.theme;
            fab.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
        }
        const btn = $mh('#mh-collapse-btn');
        if (btn) {
            btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
            btn.title = collapsed ? 'Expand' : 'Collapse';
            btn.setAttribute('aria-label', collapsed ? 'Expand panel' : 'Collapse panel');
        }
    }

    function createPanel() {
        $mh('#mh-cover-panel')?.remove();

        currentInfo = extractArtistAlbum();
        if (!currentInfo) return null;

        ensurePanelStyles();

        const panel = document.createElement('div');
        panel.id = 'mh-cover-panel';
        panel.setAttribute('data-darkreader-ignore', '');
        panel.dataset.theme = panelTheme();
        panel.dataset.mode = 'upload';

        panel.innerHTML = `
            <div class="mh-head">
                <div class="mh-title" title="Last.fm Artwork Upload Helper">Artwork Upload Helper</div>
                <div class="mh-head-actions">${buildHeaderActionsHtml()}
                </div>
            </div>
            <div class="mh-scroll">
            <div class="mh-body">
                <div id="mh-artist-album-info" class="mh-info">
                    Artist: <b>${esc(currentInfo.artist)}</b>${currentInfo.album ? `<br>
                    Album: <b>${esc(currentInfo.album)}</b>` : ''}
                </div>
                <div class="mh-row">
                    <button id="mh-load-images" class="mh-btn mh-btn-lg">Open Artwork Search</button>
                </div>
                <div id="mh-status" class="mh-status">Ready</div>
            </div>
            ${buildSettingsPanelHtml()}
            </div>
        `;
        const collapseForArtistUpload = isArtistUploadPath() && UI.collapsed !== false;
        if (collapseForArtistUpload) panel.classList.add('is-collapsed');
        document.body.appendChild(panel);

        $mh('#mh-load-images').addEventListener('click', loadCoverImages);
        $mh('#mh-save-settings').addEventListener('click', saveAndCloseSettings);
        bindHeaderActions(panel);

        ensureFab();
        panel.classList.toggle('mh-no-anim', MH_CONFIG.animate === false);
        if (collapseForArtistUpload) setPanelCollapsed(true);
        return panel;
    }

    function toggleSettingsPanel() {
        const settingsPanel = $mh('#mh-settings-panel');
        const mainContent = $mh('#mh-batch-main') || $mh('#mh-artist-album-info')?.parentElement;
        if (!settingsPanel) return;

        const statusBar = $mh('#mh-batch-statusbar');
        const opening = settingsPanel.style.display === 'none';
        if (opening) {
            loadSettingsIntoPanel();
            settingsPanel.style.display = 'block';
            if (mainContent) mainContent.style.display = 'none';
            if (statusBar) statusBar.style.display = 'none';
        } else {
            settingsPanel.style.display = 'none';
            if (mainContent) mainContent.style.display = 'block';
            if (statusBar) statusBar.style.display = '';
            syncStatusOverflow();
        }
    }

    function syncOpenCovSetting() {
        const cov = $mh('#mh-open-cov');
        const tab = $mh('#mh-open-new-tab');
        if (!cov || !tab) return;
        tab.disabled = cov.checked;
        const label = tab.closest('label');
        if (label) label.classList.toggle('is-disabled', cov.checked);
        cov.onchange = syncOpenCovSetting;
    }

    function syncBatchPanelSetting() {
        const show = $mh('#mh-show-batch-panel');
        const collapsed = $mh('#mh-start-collapsed-batch');
        const onlyMissing = $mh('#mh-batch-only-missing');
        const hideUploaded = $mh('#mh-hide-uploaded-next-run');
        if (!show) return;
        const disabled = !show.checked;
        [collapsed, onlyMissing, hideUploaded].forEach(el => {
            if (!el) return;
            el.disabled = disabled;
            const label = el.closest('label');
            if (label) label.classList.toggle('is-disabled', disabled);
        });
        show.onchange = syncBatchPanelSetting;
    }

    function syncShowMissingSetting() {
        const show = $mh('#mh-show-missing');
        const openNewTab = $mh('#mh-open-new-tab');
        const openCov = $mh('#mh-open-cov');
        if (!show) return;
        const disabled = !show.checked;
        [openNewTab, openCov].forEach(el => {
            if (!el) return;
            el.disabled = disabled;
            const label = el.closest('label');
            if (label) label.classList.toggle('is-disabled', disabled);
        });
        show.onchange = syncShowMissingSetting;
    }

    function loadSettingsIntoPanel() {
        const showMissingCheckbox = $mh('#mh-show-missing');
        if (showMissingCheckbox) showMissingCheckbox.checked = MH_CONFIG.showMissingIndicators;

        syncShowMissingSetting();

        const openNewTabCheckbox = $mh('#mh-open-new-tab');
        if (openNewTabCheckbox) openNewTabCheckbox.checked = MH_CONFIG.openInNewTab;

        const openCovCheckbox = $mh('#mh-open-cov');
        if (openCovCheckbox) openCovCheckbox.checked = !!MH_CONFIG.openCovInstead;
        syncOpenCovSetting();

        const compressImagesCheckbox = $mh('#mh-compress-images');
        if (compressImagesCheckbox) compressImagesCheckbox.checked = MH_CONFIG.compressImages;

        const animateCheckbox = $mh('#mh-animate');
        if (animateCheckbox) animateCheckbox.checked = MH_CONFIG.animate !== false;

        const batchOnlyMissing = $mh('#mh-batch-only-missing');
        if (batchOnlyMissing) batchOnlyMissing.checked = MH_CONFIG.batchOnlyMissing !== false;

        const hideUploadedNextRun = $mh('#mh-hide-uploaded-next-run');
        if (hideUploadedNextRun) hideUploadedNextRun.checked = MH_CONFIG.hideUploadedNextRun !== false;

        const batchPages = $mh('#mh-batch-pages');
        if (batchPages) batchPages.value = MH_CONFIG.batchPages || 6;

        const showBatchPanel = $mh('#mh-show-batch-panel');
        if (showBatchPanel) showBatchPanel.checked = MH_CONFIG.showBatchPanel !== false;

        syncBatchPanelSetting();

        const startCollapsedBatch = $mh('#mh-start-collapsed-batch');
        if (startCollapsedBatch) startCollapsedBatch.checked = MH_CONFIG.startCollapsedBatch !== false;

        const searchEngineSelect = $mh('#mh-search-engine');
        if (searchEngineSelect) searchEngineSelect.value = MH_CONFIG.searchEngine || 'builtin';

        applyEngineSourceList(MH_CONFIG.searchEngine || 'builtin');
        if (searchEngineSelect) {
            searchEngineSelect.dataset.engine = MH_CONFIG.searchEngine || 'builtin';
            searchEngineSelect.onchange = () => {
                const prev = searchEngineSelect.dataset.engine || 'builtin';
                const prevKey = prev === 'builtin' ? 'builtinSources' : 'websiteSources';
                MH_CONFIG[prevKey] = Array.from(
                    document.querySelectorAll('#mh-sources-checkboxes input[name="mh-sources"]:checked')
                ).map(cb => cb.value);
                searchEngineSelect.dataset.engine = searchEngineSelect.value;
                applyEngineSourceList(searchEngineSelect.value);
            };
        }

        $mh('#mh-country-select').value = MH_CONFIG.country;
        $mh('#mh-res-input').value = MH_CONFIG.resolution;
        $mh('#mh-theme-select').value = MH_CONFIG.theme;

        updateSourceCounter();
        setupSourceCheckboxListeners();
    }

    function applyEngineSourceList(engine) {
        const allowed = sourceListForEngine(engine);
        const selected = savedSourcesForEngine(MH_CONFIG, engine);

        document.querySelectorAll('#mh-sources-checkboxes .mh-source').forEach(row => {
            const name = row.getAttribute('data-source-name');
            row.classList.toggle('is-hidden', !allowed.includes(name));
        });

        ALL_SOURCES.forEach(source => {
            const checkbox = $mh(`#mh-source-${createSourceSlug(source)}`);
            if (!checkbox) return;
            checkbox.checked = selected.includes(source);
            checkbox.disabled = false;
        });

        updateSourceCounter();
    }

    function updateSourceCounter() {
        const counter = $mh('#mh-source-counter');
        const warning = $mh('#mh-source-warning');
        if (!counter) return;

        const visibleRows = Array.from(document.querySelectorAll('#mh-sources-checkboxes .mh-source'))
            .filter(row => !row.classList.contains('is-hidden'));
        const visibleBoxes = visibleRows
            .map(row => row.querySelector('input[name="mh-sources"]'))
            .filter(Boolean);
        const checkedCount = visibleBoxes.filter(cb => cb.checked).length;
        counter.textContent = `${checkedCount}/9`;

        if (warning) {
            warning.style.display = checkedCount > 9 ? 'block' : 'none';
        }

        visibleBoxes.forEach(cb => {
            const blocked = checkedCount >= 9 && !cb.checked;
            cb.disabled = blocked;
            cb.style.cursor = blocked ? 'not-allowed' : 'pointer';
            const label = cb.nextElementSibling;
            if (label) {
                label.style.opacity = blocked ? '0.5' : '1';
                label.style.cursor = blocked ? 'not-allowed' : 'pointer';
            }
        });
    }

    function setupSourceCheckboxListeners() {
        const checkboxes = document.querySelectorAll('#mh-sources-checkboxes input[name="mh-sources"]');
        checkboxes.forEach(cb => {
            cb.addEventListener('change', updateSourceCounter);
        });
    }

    async function saveAndCloseSettings() {
        const checkedSources = Array.from(document.querySelectorAll('#mh-sources-checkboxes input[name="mh-sources"]:checked'))
            .map(cb => cb.value);

        if (checkedSources.length > 9) {
            alert('Select a maximum of 9 sources');
            return;
        }

        const prevHideUploaded = MH_CONFIG.hideUploadedNextRun !== false;
        const prevOnlyMissing = MH_CONFIG.batchOnlyMissing !== false;

        const showMissingCheckbox = $mh('#mh-show-missing');
        if (showMissingCheckbox) MH_CONFIG.showMissingIndicators = showMissingCheckbox.checked;

        const openNewTabCheckbox = $mh('#mh-open-new-tab');
        if (openNewTabCheckbox) MH_CONFIG.openInNewTab = openNewTabCheckbox.checked;

        const openCovCheckbox = $mh('#mh-open-cov');
        if (openCovCheckbox) MH_CONFIG.openCovInstead = openCovCheckbox.checked;

        const searchEngineSelect = $mh('#mh-search-engine');
        if (searchEngineSelect) MH_CONFIG.searchEngine = searchEngineSelect.value || 'builtin';

        const engineKey = MH_CONFIG.searchEngine === 'builtin' ? 'builtinSources' : 'websiteSources';
        MH_CONFIG[engineKey] = checkedSources;
        MH_CONFIG.sources = checkedSources.slice();
        MH_CONFIG.country = $mh('#mh-country-select').value;

        const compressImagesCheckbox = $mh('#mh-compress-images');
        if (compressImagesCheckbox) MH_CONFIG.compressImages = compressImagesCheckbox.checked;

        const animateCheckbox = $mh('#mh-animate');
        if (animateCheckbox) MH_CONFIG.animate = animateCheckbox.checked;

        const animateEnabled = MH_CONFIG.animate !== false;
        document.querySelectorAll('#mh-cover-panel, #mh-fab').forEach(el => {
            el.classList.toggle('mh-no-anim', !animateEnabled);
        });

        const batchOnlyMissing = $mh('#mh-batch-only-missing');
        if (batchOnlyMissing) MH_CONFIG.batchOnlyMissing = batchOnlyMissing.checked;

        const hideUploadedNextRun = $mh('#mh-hide-uploaded-next-run');
        if (hideUploadedNextRun) MH_CONFIG.hideUploadedNextRun = hideUploadedNextRun.checked;

        const batchPages = $mh('#mh-batch-pages');
        if (batchPages) MH_CONFIG.batchPages = clampBatchPages(batchPages.value);

        const showBatchPanel = $mh('#mh-show-batch-panel');
        if (showBatchPanel) MH_CONFIG.showBatchPanel = showBatchPanel.checked;
        const startCollapsedBatchEl = $mh('#mh-start-collapsed-batch');
        if (startCollapsedBatchEl) MH_CONFIG.startCollapsedBatch = startCollapsedBatchEl.checked;
        if (MH_CONFIG.showBatchPanel === false && BATCH.active) {
            BATCH.active = false;
            BATCH.auto = false;
            await saveBatchState();
        }

        MH_CONFIG.sources = checkedSources;
        MH_CONFIG.resolution = $mh('#mh-res-input').value.trim();
        MH_CONFIG.theme = $mh('#mh-theme-select').value;

        await saveConfig();

        const panel = $mh('#mh-cover-panel');
        if (panel) {
            const layoutState = applyBatchLayout.state;
            if (layoutState) {
                if (layoutState.mo) { layoutState.mo.disconnect(); layoutState.mo = null; }
                if (layoutState.ro) { layoutState.ro.disconnect(); layoutState.ro = null; }
            }
            panel.remove();
            setTimeout(() => {
                const newPanel = createPagePanel();
                applyPanelTheme();
                applyBatchLayout();
                if (newPanel) {
                    setBatchStatus('Settings saved');
                    setTimeout(() => {
                        const statusEl = $mh('#mh-batch-status');
                        if (statusEl && statusEl.textContent === 'Settings saved') showIdleStatus();
                    }, 2500);
                }

                if (MH_CONFIG.showMissingIndicators || BATCH.active) {
                    scanPageForMissingArtwork();
                }
                applyBatchModeStyles();
                if (prevHideUploaded !== (MH_CONFIG.hideUploadedNextRun !== false) || prevOnlyMissing !== (MH_CONFIG.batchOnlyMissing !== false)) refreshBatchQueueView();
            }, 100);
        }
    }

    let singleWatcher = null;

    function stopSingleWatcher() {
        if (singleWatcher) {
            clearInterval(singleWatcher);
            singleWatcher = null;
        }
    }

    function watchSingleSearch(popup) {
        stopSingleWatcher();
        const openedText = 'Search opened, pick an artwork';
        let closedTicks = 0;
        singleWatcher = setInterval(() => {
            const statusEl = $mh('#mh-status');
            if (!statusEl) {
                stopSingleWatcher();
                return;
            }
            let closed = false;
            if (MH_CONFIG.searchEngine === 'builtin') {
                closed = !BUILTIN.iframe || !BUILTIN.busy;
            } else {
                try { closed = !popup || popup.closed; } catch (e) { closed = true; }
            }
            closedTicks = closed ? closedTicks + 1 : 0;
            if (closedTicks < 2) return;

            stopSingleWatcher();
            if (statusEl.textContent === openedText) {
                statusEl.textContent = 'Search was closed, reopen to continue';
            }
        }, 500);
    }

    async function loadCoverImages() {
        if (!currentInfo) {
            alert('Cannot determine artist/album info for this page');
            return;
        }

        const statusEl = $mh('#mh-status');
        const loadBtn = $mh('#mh-load-images');

        stopSingleWatcher();
        if (statusEl) statusEl.textContent = 'Opening artwork search…';
        if (loadBtn) loadBtn.disabled = true;

        const url = buildMhUrl(currentInfo, {
            remoteText: `Pick an artwork for ${currentInfo.album ? currentInfo.artist + ' - ' + currentInfo.album : currentInfo.artist}`
        });

        let popup;
        if (MH_CONFIG.searchEngine === 'builtin') {
            popup = openBuiltinSearchWindow(url);
        } else {
            const popupWidth = 1000, popupHeight = 800;
            const left = (screen.width - popupWidth) / 2;
            const top = (screen.height - popupHeight) / 2;
            popup = window.open(url, 'CoverSearchEngine',
                `width=${popupWidth},height=${popupHeight},left=${left},top=${top},resizable=yes,scrollbars=yes`);
        }

        if (!popup) {
            if (statusEl) statusEl.textContent = 'Popup blocked, allow popups for Last.fm and try again';
            if (loadBtn) loadBtn.disabled = false;
            return;
        }

        if (statusEl) statusEl.textContent = 'Search opened, pick an artwork';
        if (loadBtn) {
            loadBtn.textContent = 'Reopen Artwork Search';
            loadBtn.disabled = false;
        }
        watchSingleSearch(popup);
    }

    function getPageMode() {
        if (isUploadPath()) return 'upload';
        if (getBatchScope()) return MH_CONFIG.showBatchPanel === false ? null : 'batch';
        return null;
    }

    function refreshPagePanel() {
        $mh('#mh-cover-panel')?.remove();
        $mh('#mh-fab')?.remove();
        if (getPageMode()) createPagePanel();
    }

    function createPagePanel() {
        const mode = getPageMode();
        if (mode === 'upload') return createPanel();
        if (mode === 'batch') return createBatchPanel();
        return null;
    }

    function showMhToast(text) {
        let el = document.getElementById('mh-toast');
        if (!el) {
            el = document.createElement('div');
            el.id = 'mh-toast';
            el.style.cssText = 'position:fixed;left:12px;bottom:12px;max-width:320px;z-index:2147483647;background:#d32f2f;color:#fff;border-radius:5px;padding:8px 12px;font:600 12px/1.35 system-ui,-apple-system,"Segoe UI",Roboto,Arial;';
            document.body.appendChild(el);
        }
        el.textContent = trimStatus(text);
        clearTimeout(el._mhTimer);
        el._mhTimer = setTimeout(() => el.remove(), 6000);
    }

    function showIdleStatus() {
        const el = $mh('#mh-batch-status');
        if (!el) return;
        const count = visibleQueue().length;
        el.textContent = count ? `${count} album${count === 1 ? '' : 's'}` : 'Ready';
        el.title = el.textContent;
        el.classList.remove('mh-error');
        el.dataset.idle = '1';
        syncStatusOverflow();
    }

    function setActionNeeded(url) {
        BATCH.actionUrl = url;
        if (url) console.warn('[MH] Action needed, clear the anti-bot check at', url);
        renderActionNotice();
    }

    function renderActionNotice() {
        $mh('#mh-action')?.remove();
        if (!BATCH.actionUrl) return;
        const anchor = $mh('#mh-batch-statusbar') || $mh('#mh-status');
        if (!anchor) return;
        const box = document.createElement('div');
        box.id = 'mh-action';
        box.className = 'mh-action';
        const link = document.createElement('a');
        link.href = BATCH.actionUrl;
        link.target = '_blank';
        link.rel = 'noopener';
        link.textContent = BATCH.actionUrl;
        box.append('Action needed: open this page, clear the anti-bot check, then try again:', document.createElement('br'), link);
        anchor.after(box);
    }

    function setBatchStatus(text, isError = false) {
        text = trimStatus(text);
        const el = $mh('#mh-batch-status') || $mh('#mh-status');
        if (!el) {
            if (isError) showMhToast(text);
            return;
        }
        delete el.dataset.idle;
        el.textContent = text;
        el.classList.toggle('mh-error', !!isError);
        if (el.id === 'mh-batch-status') {
            el.title = text;
            syncStatusOverflow();
            dedupeEmptyStatus();
        }
    }

    function dedupeEmptyStatus() {
        const el = $mh('#mh-batch-status');
        if (!el || el.dataset.idle || el.classList.contains('mh-error')) return;
        if (visibleQueue().length) return;
        const empty = emptyBatchMessage();
        const current = el.textContent;
        if (current === empty) {
            showIdleStatus();
        } else if (current.startsWith(empty + ' (') && current.endsWith(')')) {
            const rest = current.slice(empty.length + 2, -1);
            el.textContent = rest.charAt(0).toUpperCase() + rest.slice(1);
            el.title = el.textContent;
            syncStatusOverflow();
        }
    }

    function syncStatusOverflow() {
        const el = $mh('#mh-batch-status');
        const btn = $mh('#mh-status-toggle');
        const bar = $mh('#mh-batch-statusbar');
        if (!el || !btn || !bar || bar.style.display === 'none') return;

        const wasExpanded = el.classList.contains('is-expanded');
        if (wasExpanded) el.classList.remove('is-expanded');
        btn.classList.remove('is-on');
        const overflows = el.scrollHeight > el.clientHeight + 1;
        if (wasExpanded && overflows) el.classList.add('is-expanded');

        btn.classList.toggle('is-on', overflows);
        bar.classList.toggle('is-expanded', overflows && wasExpanded);
        const expanded = overflows && wasExpanded;
        btn.title = expanded ? 'Show less' : 'Show more';
        btn.setAttribute('aria-label', btn.title);
        btn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    }

    function toggleStatusExpanded() {
        const el = $mh('#mh-batch-status');
        if (!el) return;
        el.classList.toggle('is-expanded');
        const bar = $mh('#mh-batch-statusbar');
        const btn = $mh('#mh-status-toggle');
        const expanded = el.classList.contains('is-expanded');
        if (bar) bar.classList.toggle('is-expanded', expanded);
        if (btn) {
            btn.title = expanded ? 'Show less' : 'Show more';
            btn.setAttribute('aria-label', btn.title);
            btn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
        }
    }

    function uploadingItems() {
        return BATCH.queue.filter(item => item.status === 'uploading');
    }

    function activityText() {
        const uploading = uploadingItems();
        const pending = BATCH.pending;
        const upText = uploading.length === 1
            ? `Uploading “${uploading[0].album}”`
            : `Uploading ${uploading.length} albums`;
        if (pending && uploading.length) return `${upText} · pick artwork for “${pending.album}”`;
        if (pending) return `Pick artwork for “${pending.album}”…`;
        if (uploading.length) return `${upText}…`;
        return '';
    }

    function scanSuffix() {
        const p = BATCH.scanning && BATCH.scanProgress;
        return p ? ` · scanning page ${p.page}${p.pages ? '/' + p.pages : ''}` : '';
    }

    function updateScanStatus() {
        const p = BATCH.scanProgress;
        if (!p) return;
        if (BATCH.pending) {
            setBatchStatus(`Pick artwork for “${BATCH.pending.album}”…${scanSuffix()}`);
        } else if (BATCH.openBlocked) {
            setBatchStatus(`Albums found, click Open Picker to start choosing artwork${scanSuffix()}`);
        } else {
            const pageText = `${p.page}${p.pages ? '/' + p.pages : ''}`;
            if (visibleQueue().length) {
                setBatchStatus(`Scanning ${BATCH.scope && BATCH.scope.noun === 'albums' ? 'albums' : 'library'} page ${pageText}…`);
            } else {
                setBatchStatus(`Page ${pageText}…`);
            }
        }
    }

    function emptyBatchMessage() {
        if (BATCH.scanning) return 'Scanning albums…';
        const scanned = BATCH.scanNext > 1;
        if (!BATCH.active && !scanned) return BATCH.scope ? BATCH.scope.emptyHint : 'Start to scan this library';
        return MH_CONFIG.batchOnlyMissing !== false ? 'No albums with missing artwork found' : 'No albums found';
    }

    function applyBatchModeStyles() {
        document.querySelectorAll('.mh-missing-badge').forEach(badge => {
            const albumUrl = normalizeAlbumUrl(badge.dataset.uploadUrl || '');
            const isDone = (albumUrl && BATCH.done.has(albumUrl)) || badge.dataset.mhBatchDone === 'true';
            let state = 'idle';

            if (isDone) {
                state = 'done';
                badge.dataset.mhBatchDone = 'true';
                badge.textContent = '✓';
                badge.title = 'Uploaded · click to view on Last.fm';
            } else if (BATCH.active) {
                badge.textContent = '+';
                badge.title = 'Batch mode - click to choose artwork';
            } else {
                badge.textContent = '+';
                badge.title = 'Missing Artwork - Click to upload';
            }

            badge.dataset.mhState = state;
            const border = badge.parentElement?.querySelector('.mh-missing-border');
            if (border) border.dataset.mhState = state;
        });

        if (BATCH.active && isBatchListingPath()) {
            document.querySelectorAll('td.chartlist-image, .cover-art, .grid-items-cover-image, .resource-list--release-list-item-preview').forEach(el => {
                el.style.cursor = 'pointer';
            });
            document.querySelectorAll('td.chartlist-image img, .cover-art img, .grid-items-cover-image img, .resource-list--release-list-item-preview img').forEach(img => {
                img.style.cursor = 'pointer';
            });
        }
    }

    function applyUploadedToPage(item) {
        document.querySelectorAll('.mh-missing-badge').forEach(badge => {
            const albumUrl = normalizeAlbumUrl(badge.dataset.uploadUrl || '');
            if (albumUrl !== item.albumUrl) return;

            badge.dataset.mhBatchDone = 'true';
            const img = badge.parentElement?.querySelector('img');
            if (img && item.coverUrl) img.src = item.coverUrl;
        });
        applyBatchModeStyles();
    }

    function batchStateInfo(item) {
        if (item.status === 'uploading') return { cls: 'uploading', text: 'Uploading…' };
        if (item.status === 'searching') return { cls: 'searching', text: 'Pick artwork…' };
        if (item.status === 'error' && item.retry) return { cls: 'retry', text: `${trimStatus(item.error || 'Failed')} · click to retry upload` };
        if (item.status === 'error') return { cls: 'error', text: trimStatus(item.error || 'Failed') };
        if (item.status === 'skipped') return { cls: 'skipped', text: 'Skipped · click to pick artwork' };
        if (item.done || item.status === 'done') return { cls: 'done', text: 'Uploaded · click to view on Last.fm' };
        if (item.missing === false) return { cls: 'ok', text: 'Has artwork' };
        return { cls: 'idle', text: 'Missing artwork' };
    }

    function renderBatchQueue() {
        const list = $mh('#mh-batch-list');
        if (!list) return;

        const items = visibleQueue();
        const statusEl = $mh('#mh-batch-status');
        if (statusEl && statusEl.dataset.idle) showIdleStatus();

        if (!items.length) {
            list.innerHTML = `<div class="mh-empty">${emptyBatchMessage()}</div>`;
            dedupeEmptyStatus();
            return;
        }

        const shown = items.slice(0, 150);
        const seenStates = renderBatchQueue.seen || (renderBatchQueue.seen = new Set());
        list.innerHTML = shown.map(item => {
            const index = BATCH.queue.indexOf(item);
            const state = batchStateInfo(item);
            const stateKey = `${item.albumUrl}|${state.cls}`;
            const settled = (state.cls === 'done' || state.cls === 'error' || state.cls === 'retry') && seenStates.has(stateKey);
            seenStates.add(stateKey);
            const isDone = item.done || item.status === 'done';
            return `
                <div class="mh-batch-item${isDone ? ' mh-done' : (item.status === 'skipped' ? ' mh-skipped' : '')}" data-mh-batch-idx="${index}" title="${esc(item.artist)} – ${esc(item.album)}">
                    <div class="mh-thumb" data-mh-open-idx="${index}" role="link" tabindex="0" title="${isDone ? 'Uploaded · click to view on Last.fm' : 'Open upload page'}">${item.coverUrl ? `<img src="${esc(item.coverUrl)}" alt=""${item.coverUrl.indexOf('data:') === 0 ? '' : ' loading="lazy"'}>` : ''}</div>
                    <div class="mh-batch-text">
                        <div class="mh-batch-album">${esc(item.album)}</div>
                        <div class="mh-batch-artist">${esc(item.artist)}</div>
                    </div>
                    <span class="mh-state mh-state-${state.cls}${settled ? ' mh-settled' : ''}" title="${esc(state.cls === 'done' ? 'Uploaded' : state.text)}"${state.cls === 'retry' ? ` data-mh-retry-idx="${index}" role="button" tabindex="0"` : ''}></span>
                </div>
            `;
        }).join('');

        if (items.length > shown.length) {
            list.innerHTML += `<div class="mh-empty">Showing first ${shown.length} of ${items.length}</div>`;
        }
    }

    function isScanOnly() {
        return !BATCH.active && !BATCH.starting && !!BATCH.scanning && BATCH.scanBy === 'manual';
    }

    function stopScanOnly() {
        cancelBatchScan(true);
        setBatchToggleButton();
        renderBatchQueue();
        setBatchStatus('Scan stopped.');
    }

    function setBatchToggleButton() {
        const btn = $mh('#mh-batch-toggle');
        if (!btn) return;
        const scanOnly = isScanOnly();
        const running = BATCH.active || BATCH.starting || scanOnly;
        const waiting = BATCH.active && BATCH.openBlocked;
        const label = waiting ? 'Open Picker' : (scanOnly ? 'Stop Scanning' : (running ? 'Stop Batch Mode' : 'Start Batch Mode'));
        if (btn.textContent !== label) btn.textContent = label;
        const splitEl = btn.closest('.mh-split');
        if (splitEl) splitEl.classList.toggle('is-red', running && !waiting);
        const arrow = $mh('#mh-batch-menu-btn');
        const scanItem = $mh('#mh-batch-scan');
        const batchRunning = BATCH.active || BATCH.starting;
        if (scanItem) scanItem.hidden = batchRunning;
        if (arrow) {
            arrow.disabled = batchRunning && !$mh('#mh-batch-menu .mh-preset-item');
            if (arrow.disabled) closeBatchMenu();
        }
        [btn, arrow, scanItem].forEach(el => {
            if (!el) return;
            el.classList.toggle('mh-btn-red', running && !waiting);
            el.classList.toggle('mh-btn-green', !running || waiting);
        });
    }

    function createBatchPanel() {
        $mh('#mh-cover-panel')?.remove();

        const scope = getBatchScope();
        if (!scope) return null;

        if (BATCH.pageKey && BATCH.pageKey !== scope.key) resetBatchForScopeChange(scope);
        BATCH.pageKey = scope.key;
        BATCH.scope = scope;
        ensurePanelStyles();

        const panel = document.createElement('div');
        panel.id = 'mh-cover-panel';
        panel.setAttribute('data-darkreader-ignore', '');
        const startCollapsed = UI.collapsed === null
            ? (MH_CONFIG.startCollapsedBatch !== false && !BATCH.active)
            : UI.collapsed;
        UI.collapsed = startCollapsed;

        panel.className = 'mh-batch' + (startCollapsed ? ' is-collapsed' : '');
        panel.classList.toggle('mh-no-anim', MH_CONFIG.animate === false);
        panel.dataset.theme = panelTheme();
        panel.dataset.mode = 'batch';
        panel.dataset.scope = scope.key;

        const presetMenuHtml = scope.type === 'library'
            ? '<button class="mh-btn mh-menu-item mh-preset-item" data-mh-preset="LAST_7_DAYS" role="menuitem">Batch Last 7 Days Top Albums</button>'
              + '<button class="mh-btn mh-menu-item mh-preset-item" data-mh-preset="LAST_30_DAYS" role="menuitem">Batch Last 30 Days Top Albums</button>'
              + '<button class="mh-btn mh-menu-item mh-preset-item" data-mh-preset="LAST_90_DAYS" role="menuitem">Batch Last 90 Days Top Albums</button>'
              + '<button class="mh-btn mh-menu-item mh-preset-item" data-mh-preset="LAST_180_DAYS" role="menuitem">Batch Last 180 Days Top Albums</button>'
              + '<button class="mh-btn mh-menu-item mh-preset-item" data-mh-preset="LAST_365_DAYS" role="menuitem">Batch Last 365 Days Top Albums</button>'
              + '<button class="mh-btn mh-menu-item mh-preset-item" data-mh-preset="ALL" role="menuitem">Batch All Time Top Albums</button>'
            : '';

        panel.innerHTML = `
            <div class="mh-head">
                <div class="mh-title" title="${esc(scope.tooltip)}">${scope.type === 'library' ? 'Batch Mode' : 'Batch'} <span class="mh-user">· ${esc(scope.label)}</span></div>
                <div class="mh-head-actions">${buildHeaderActionsHtml()}
                </div>
            </div>
            <div class="mh-scroll">
            <div id="mh-batch-main">
            <div class="mh-batch-actions">
                <div class="mh-split${(BATCH.active || BATCH.starting) ? ' is-red' : ''}">
                    <button id="mh-batch-toggle" class="mh-btn mh-btn-grow mh-split-main ${(BATCH.active || BATCH.starting) ? 'mh-btn-red' : 'mh-btn-green'}">${(BATCH.active || BATCH.starting) ? 'Stop Batch Mode' : 'Start Batch Mode'}</button>
                    <button id="mh-batch-menu-btn" class="mh-btn mh-split-arrow ${(BATCH.active || BATCH.starting) ? 'mh-btn-red' : 'mh-btn-green'}" title="More actions" aria-label="More actions" aria-haspopup="menu" aria-expanded="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></button>
                    <div id="mh-batch-menu" class="mh-split-menu" role="menu" hidden>
                        <button id="mh-batch-scan" class="mh-btn mh-menu-item ${(BATCH.active ||
           BATCH.starting) ? 'mh-btn-red' : 'mh-btn-green'}" role="menuitem">Scan Current Page (Non-Batch)</button>
                        ${presetMenuHtml}
                    </div>
                </div>
                <button id="mh-batch-reset" class="mh-btn mh-btn-tinted-square mh-icon-action" title="Reset scan" aria-label="Reset scan"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg></button>
            </div>
            <div id="mh-batch-list"></div>
            </div>
            ${buildSettingsPanelHtml()}
            </div>
            <div id="mh-batch-statusbar" class="mh-statusbar">
                <div id="mh-batch-status" class="mh-batch-status"${BATCH.active ? '' : ' data-idle="1"'}>${BATCH.active ? 'Batch mode active' : ''}</div>
                <button id="mh-status-toggle" class="mh-icon-btn mh-icon-chevron mh-status-toggle" title="Show more" aria-label="Show more" aria-expanded="false"></button>
            </div>
        `;

        document.body.appendChild(panel);

        $mh('#mh-batch-toggle').addEventListener('click', toggleBatchMode);
        $mh('#mh-batch-menu-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            toggleBatchMenu();
        });
        $mh('#mh-batch-scan').addEventListener('click', () => {
            closeBatchMenu();
            scanLibrary({ fresh: true });
        });
        $mh('#mh-batch-menu').querySelectorAll('.mh-preset-item').forEach(btn => {
            btn.addEventListener('click', async () => {
                closeBatchMenu();
                const preset = btn.dataset.mhPreset;
                const user = scope.user;
                const presetScope = getBatchScope(`/user/${encodeURIComponent(user)}/library/albums`, `?date_preset=${preset}`);
                if (!presetScope) return;
                BATCH.scope = presetScope;
                const panelEl = $mh('#mh-cover-panel');
                if (panelEl) panelEl.dataset.scope = presetScope.key;
                const titleEl = $mh('#mh-cover-panel .mh-title');
                if (titleEl) titleEl.innerHTML = `${presetScope.type === 'library' ? 'Batch Mode' : 'Batch'} <span class="mh-user">\u00b7 ${esc(presetScope.label)}</span>`;
                resetBatchContext();
                const runId = ++BATCH.runId;
                BATCH.starting = true;
                BATCH.runPicks = 0;
                BATCH.runDone.clear();
                BATCH.skipped.clear();
                BATCH.queue.forEach(item => {
                    if (item.status === 'skipped') item.status = 'idle';
                });
                BATCH.finishPending = false;
                BATCH.openBlocked = false;
                BATCH.active = true;
                BATCH.auto = true;
                if (BATCH.scanning) BATCH.scanBy = 'batch';
                applyBatchModeStyles();
                setBatchToggleButton();
                renderBatchQueue();
                tryStartAutoSearch(true);
                BATCH.starting = false;
                if (!BATCH.active) {
                    setBatchToggleButton();
                    return;
                }
                await saveBatchState();
                if (runId !== BATCH.runId || !BATCH.active) return;
                const needsScan = BATCH.scanning || BATCH.scanNext <= clampBatchPages(MH_CONFIG.batchPages || 6);
                if (needsScan) {
                    await scanLibrary({ by: 'batch' });
                }
                if (runId === BATCH.runId) settleAutoRun();
            });
        });
        $mh('#mh-batch-reset').addEventListener('click', () => {
            closeBatchMenu();
            resetBatchScan();
        });
        if (!BATCH.menuBound) {
            BATCH.menuBound = true;
            document.addEventListener('click', (e) => {
                if (!e.target.closest('.mh-split')) closeBatchMenu();
            });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') closeBatchMenu();
            });
        }
        $mh('#mh-save-settings').addEventListener('click', saveAndCloseSettings);
        $mh('#mh-status-toggle').addEventListener('click', toggleStatusExpanded);
        renderActionNotice();
        bindHeaderActions(panel);
        if (BATCH.scanning) $mh('#mh-batch-scan').disabled = true;
        setBatchToggleButton();

        ensureFab();
        if (startCollapsed) {
            const collapsedPanel = $mh('#mh-cover-panel');
            if (collapsedPanel) collapsedPanel.classList.add('is-collapsed');
            UI.collapsed = true;
            const collapsedBtn = $mh('#mh-collapse-btn');
            if (collapsedBtn) {
                collapsedBtn.setAttribute('aria-expanded', 'false');
                collapsedBtn.title = 'Expand';
                collapsedBtn.setAttribute('aria-label', 'Expand');
            }
            const collapsedFab = $mh('#mh-fab');
            if (collapsedFab) {
                collapsedFab.classList.remove('is-visible');
                collapsedFab.dataset.theme = collapsedPanel ? collapsedPanel.dataset.theme : collapsedFab.dataset.theme;
                if (MH_CONFIG.animate === false) {
                    collapsedFab.classList.add('is-visible');
                    collapsedFab.setAttribute('aria-expanded', 'false');
                } else {
                    void collapsedFab.offsetWidth;
                    requestAnimationFrame(() => {
                        requestAnimationFrame(() => {
                            collapsedFab.classList.add('is-visible');
                            collapsedFab.setAttribute('aria-expanded', 'false');
                        });
                    });
                }
            }
        }

        const batchList = $mh('#mh-batch-list');
        batchList.addEventListener('click', (e) => {
            const retryEl = e.target.closest('[data-mh-retry-idx]');
            if (retryEl) {
                e.preventDefault();
                e.stopPropagation();
                retryBatchUpload(BATCH.queue[parseInt(retryEl.dataset.mhRetryIdx, 10)], true);
                return;
            }
            const open = e.target.closest('[data-mh-open-idx]');
            if (open) {
                e.preventDefault();
                e.stopPropagation();
                const doneItem = BATCH.queue[parseInt(open.dataset.mhOpenIdx, 10)];
                if (doneItem) openItemPage(doneItem);
                return;
            }
            const row = e.target.closest('[data-mh-batch-idx]');
            if (!row) return;
            const item = BATCH.queue[parseInt(row.dataset.mhBatchIdx, 10)];
            if (item) startBatchSearch(item);
        });
        batchList.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            const retryEl = e.target.closest('[data-mh-retry-idx]');
            if (retryEl) {
                e.preventDefault();
                retryBatchUpload(BATCH.queue[parseInt(retryEl.dataset.mhRetryIdx, 10)], true);
                return;
            }
            const open = e.target.closest('[data-mh-open-idx]');
            if (!open) return;
            e.preventDefault();
            const doneItem = BATCH.queue[parseInt(open.dataset.mhOpenIdx, 10)];
            if (doneItem) openItemPage(doneItem);
        });

        if (BATCH.active) {
            if (isBatchListingPath()) {
                mergeBatchQueue(collectScopeAlbums(document));
                scanPageForMissingArtwork(true);
            }
            applyBatchModeStyles();
        }

        renderBatchQueue();
        syncStatusOverflow();
        return panel;
    }

    function nextAutoItem() {
        return visibleQueue().find(item => !item.done && item.status === 'idle' && item.missing !== false) || null;
    }

    function cancelBatchScan(force = false) {
        if (!force && (!BATCH.scanning || BATCH.scanBy !== 'batch')) return;
        BATCH.scanToken++;
        BATCH.scanning = false;
        BATCH.scanPromise = null;
        BATCH.scanProgress = null;
        const scanBtn = $mh('#mh-batch-scan');
        if (scanBtn) scanBtn.disabled = false;
    }

    function closeBatchMenu() {
        const menu = $mh('#mh-batch-menu');
        const btn = $mh('#mh-batch-menu-btn');
        if (menu) menu.hidden = true;
        if (btn) btn.setAttribute('aria-expanded', 'false');
    }

    function toggleBatchMenu() {
        const menu = $mh('#mh-batch-menu');
        const btn = $mh('#mh-batch-menu-btn');
        if (!menu || !btn) return;
        const open = menu.hidden;
        menu.hidden = !open;
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    async function resetBatchScan() {
        resetBatchContext();
        BATCH.starting = false;
        BATCH.active = false;
        BATCH.skipped.clear();
        BATCH.runPicks = 0;
        setBatchToggleButton();
        renderBatchQueue();
        setBatchStatus('Scan reset');
        await saveBatchState();
    }

    function resetBatchForScopeChange(scope) {
        resetBatchContext();
        BATCH.starting = false;
        BATCH.runPicks = 0;
        BATCH.runDone.clear();
        BATCH.skipped.clear();
        BATCH.stats = { uploaded: 0, failed: 0 };
        BATCH.scope = scope;
        BATCH.pageKey = scope.key;
        if (BATCH.active) return stopBatchRun();
    }

    function resetBatchContext() {
        cancelBatchScan(true);
        BATCH.runId++;
        BATCH.auto = false;
        BATCH.finishPending = false;
        BATCH.openBlocked = false;
        BATCH.single = false;
        BATCH.resumeRun = false;
        if (BATCH.pending && BATCH.pending.status === 'searching') BATCH.pending.status = restingStatus(BATCH.pending);
        BATCH.pending = null;
        closeSearchWindow();
        BATCH.queue.forEach(entry => {
            if (entry.retry && entry.retry.timer) clearTimeout(entry.retry.timer);
        });
        BATCH.queue = [];
        BATCH.scanNext = 1;
        BATCH.lastScan = null;
        setActionNeeded(null);
    }

    function closeSearchWindow() {
        if (MH_CONFIG.searchEngine === 'builtin') {
            try {
                if (BUILTIN.iframe) {
                    try { BUILTIN.iframe.remove(); } catch (e) { mhDebug(e); }
                    BUILTIN.iframe = null;
                }
                if (BUILTIN.overlay) {
                    try { BUILTIN.overlay.remove(); } catch (e) { mhDebug(e); }
                    BUILTIN.overlay = null;
                }
            } catch (e) { mhDebug(e); }
            BUILTIN.busy = false;
            clearBatchLayout();
        } else {
            try {
                if (BATCH.popup && !BATCH.popup.closed) BATCH.popup.close();
            } catch (e) { mhDebug(e); }
        }
        BATCH.popup = null;
    }

    function ensureLayoutStyles() {
        if ($mh('#mh-layout-style')) return;
        const style = document.createElement('style');
        style.id = 'mh-layout-style';
        style.textContent = `
html[data-mh-layout="side"] #mh-builtin-search-overlay{z-index: 2147483645 !important;box-sizing: border-box !important;padding-right: var(--mh-side-w, 0px) !important}
html[data-mh-layout="side"] #mh-builtin-search-iframe{width: min(960px, calc(100% - 16px)) !important}
`;
        (document.head || document.documentElement).appendChild(style);
    }

    function updateSideWidth() {
        const root = document.documentElement;
        if (root.getAttribute('data-mh-layout') !== 'side') {
            root.style.removeProperty('--mh-side-w');
            return;
        }
        const panel = $mh('#mh-cover-panel');
        let width = 0;
        if (panel) {
            if (panel.classList.contains('is-collapsed')) {
                width = 80;
            } else {
                const rect = panel.getBoundingClientRect();
                width = Math.max(0, window.innerWidth - rect.left + 8);
            }
        }
        root.style.setProperty('--mh-side-w', width + 'px');
    }

    function applyBatchLayout(expand = false) {
        const root = document.documentElement;
        const batchPanel = $mh('#mh-cover-panel');
        const side = !BATCH.single && !!batchPanel && batchPanel.dataset.mode === 'batch';
        const state = applyBatchLayout.state || (applyBatchLayout.state = { mo: null, ro: null, bound: false, timer: 0 });
        if (state.mo) { state.mo.disconnect(); state.mo = null; }
        if (state.ro) { state.ro.disconnect(); state.ro = null; }
        if (!side) {
            root.removeAttribute('data-mh-layout');
            root.style.removeProperty('--mh-side-w');
            return;
        }
        ensureLayoutStyles();
        root.setAttribute('data-mh-layout', 'side');
        if (expand && UI.collapsed) setPanelCollapsed(false);
        const panel = $mh('#mh-cover-panel');
        if (typeof MutationObserver === 'function') {
            state.mo = new MutationObserver(updateSideWidth);
            state.mo.observe(panel, { attributes: true, attributeFilter: ['class'] });
        }
        if (typeof ResizeObserver === 'function') {
            state.ro = new ResizeObserver(updateSideWidth);
            state.ro.observe(panel);
        }
        if (!state.bound) {
            state.bound = true;
            window.addEventListener('resize', updateSideWidth);
        }
        updateSideWidth();
        clearTimeout(state.timer);
        state.timer = setTimeout(updateSideWidth, 350);
    }

    function clearBatchLayout() {
        document.documentElement.removeAttribute('data-mh-layout');
        document.documentElement.style.removeProperty('--mh-side-w');
        const state = applyBatchLayout.state;
        if (state) {
            if (state.mo) state.mo.disconnect();
            if (state.ro) state.ro.disconnect();
            state.mo = null;
            state.ro = null;
        }
    }

    function openSearchWindow(url) {
        if (MH_CONFIG.searchEngine === 'builtin') {
            return openBuiltinSearchWindow(url);
        }

        const width = 1000, height = 800;
        const features = `width=${width},height=${height},left=${(screen.width - width) / 2},top=${(screen.height - height) / 2},resizable=yes,scrollbars=yes`;

        const existing = BATCH.popup;
        if (existing && !existing.closed) {
            try {
                if (url !== 'about:blank') existing.location.href = url;
                existing.focus();
                return existing;
            } catch (e) { mhDebug(e); }
        }

        const popup = window.open(url, 'CoverSearchEngine', features);
        BATCH.popup = popup || null;
        return popup;
    }

    function openBuiltinSearchWindow(url) {
        if (BUILTIN.iframe) {
            try {
                setBuiltinFrameSrc(BUILTIN.iframe, url);
                BUILTIN.busy = true;
                applyBatchLayout();
                return BUILTIN.iframe;
            } catch (e) { mhDebug(e); }
        }

        const overlay = document.createElement('div');
        overlay.id = 'mh-builtin-search-overlay';
        overlay.style.cssText =
            'position:fixed;top:0;left:0;right:0;bottom:0;z-index:2147483647;' +
            'background:rgba(0,0,0,0.7);display:flex;align-items:center;justify-content:center;';

        const iframe = document.createElement('iframe');
        iframe.id = 'mh-builtin-search-iframe';
        iframe.setAttribute('sandbox', 'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals');
        setBuiltinFrameSrc(iframe, url);
        iframe.style.cssText =
            'width:min(960px,94vw);height:min(1200px,92vh);border:none;border-radius:8px;' +
            'box-shadow:0 8px 32px rgba(0,0,0,0.4);background:#111;';
        iframe.setAttribute('aria-label', 'Artwork search');
        overlay.appendChild(iframe);
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) closeSearchWindow();
        });

        document.documentElement.appendChild(overlay);

        iframe.addEventListener('load', () => { try { iframe.focus(); } catch (e) { mhDebug(e); } });

        BUILTIN.iframe = iframe;
        BUILTIN.overlay = overlay;
        BUILTIN.busy = true;
        applyBatchLayout(true);

        return iframe;
    }


    function ensureBatchWatcher() {
        if (BATCH.watcher) return;
        let closedTicks = 0;
        BATCH.watcher = setInterval(() => {
            let open = false;
            if (MH_CONFIG.searchEngine === 'builtin') {
                open = !!BUILTIN.iframe && BUILTIN.busy;
            } else {
                try { open = !!BATCH.popup && !BATCH.popup.closed; } catch (e) { open = false; }
            }
            if (open || (BATCH.active && BATCH.auto && !BATCH.pending && BATCH.scanning)) {
                closedTicks = 0;
                return;
            }
            closedTicks++;
            if (closedTicks < 2) return;

            clearInterval(BATCH.watcher);
            BATCH.watcher = null;
            BATCH.popup = null;

            const pending = BATCH.pending;
            const interrupted = BATCH.auto || (!!pending && pending.status === 'searching');
            BATCH.auto = false;

            let closedWhileSearching = false;
            if (pending && pending.status === 'searching') {
                pending.status = restingStatus(pending);
                BATCH.pending = null;
                closedWhileSearching = true;
            }

            if (interrupted && BATCH.active) {
                BATCH.resumeRun = true;
                stopBatchRun('Search was closed, press Start to continue');
            } else if (closedWhileSearching) {
                BATCH.single = false;
                renderBatchQueue();
                setBatchStatus('Search was closed, click an album to pick artwork');
            }
        }, 1000);
    }

    async function stopBatchRun(message, isError = false) {
        BATCH.runId++;
        BATCH.starting = false;
        BATCH.active = false;
        BATCH.auto = false;
        BATCH.finishPending = false;
        BATCH.openBlocked = false;
        BATCH.single = false;
        if (BATCH.pending && BATCH.pending.status === 'searching') BATCH.pending.status = restingStatus(BATCH.pending);
        BATCH.pending = null;
        cancelBatchScan();
        closeSearchWindow();
        setBatchToggleButton();
        applyBatchModeStyles();
        renderBatchQueue();
        if (message) setBatchStatus(message, isError);
        await saveBatchState();
    }

    function maybeFinishBatchRun(prefix = '') {
        if (!BATCH.finishPending || !BATCH.active) return false;
        if (BATCH.auto || BATCH.pending || BATCH.scanning || uploadingItems().length) return false;

        BATCH.finishPending = false;
        const failed = BATCH.queue.filter(item => item.status === 'error').length;
        const parts = [];
        if (prefix) parts.push(trimStatus(prefix));
        parts.push('Batch finished');
        if (failed) parts.push(`${failed} upload${failed === 1 ? '' : 's'} failed, click the red icon to retry`);
        else if (!prefix) parts.push('all selected artwork uploaded');
        const message = parts.join(' · ');

        const popup = BATCH.popup;
        BATCH.popup = null;
        stopBatchRun(message, failed > 0);
        setTimeout(() => { try { if (popup && !popup.closed) popup.close(); } catch (e) { mhDebug(e); } }, 3000);
        return true;
    }

    function tryStartAutoSearch(viaClick = false) {
        if (!BATCH.active || !BATCH.auto || BATCH.pending || BATCH.openBlocked) return false;
        const next = nextAutoItem();
        if (!next) return false;
        startBatchSearch(next, { auto: true, viaClick });
        return !!BATCH.pending;
    }

    function openPickerFromClick() {
        if (!BATCH.active || !BATCH.openBlocked) return;
        BATCH.openBlocked = false;
        setBatchToggleButton();
        tryStartAutoSearch(true);
        if (BATCH.active && !BATCH.pending) settleAutoRun();
    }


    function settleAutoRun() {
        if (!BATCH.active || !BATCH.auto || BATCH.pending || BATCH.openBlocked) return;
        if (tryStartAutoSearch()) return;
        if (!BATCH.auto) return;
        if (BATCH.scanning) return;

        BATCH.auto = false;

        if (BATCH.runPicks === 0) {
            const scan = BATCH.lastScan;
            if (scan && scan.fetched === 0 && scan.error) {
                stopBatchRun(`Scan failed: ${scan.error}`, true);
                return;
            }
            let text = MH_CONFIG.batchOnlyMissing !== false ? 'No albums with missing artwork found' : 'No albums found';
            if (scan && scan.failed > 0) text += ` (${scan.failed} page${scan.failed === 1 ? '' : 's'} could not be read)`;
            stopBatchRun(text);
            return;
        }

        closeSearchWindow();
        const activity = activityText();
        setBatchStatus(activity || 'No more albums with missing artwork.');
        BATCH.finishPending = true;
        maybeFinishBatchRun('No more albums with missing artwork.');
    }

    async function toggleBatchMode() {
        if (isScanOnly()) {
            stopScanOnly();
            return;
        }
        const liveScope = getBatchScope();
        if (liveScope && BATCH.pageKey && BATCH.pageKey !== liveScope.key) await resetBatchForScopeChange(liveScope);
        if (BATCH.active) {
            if (BATCH.openBlocked) {
                openPickerFromClick();
                return;
            }
            await stopBatchRun('Batch mode stopped.');
            return;
        }

        const needsScan = BATCH.scanning || BATCH.scanNext <= clampBatchPages(MH_CONFIG.batchPages || 6);

        const resuming = BATCH.resumeRun;
        BATCH.resumeRun = false;
        const runId = ++BATCH.runId;
        BATCH.starting = true;
        if (!resuming) {
            BATCH.runPicks = 0;
            BATCH.runDone.clear();
            BATCH.skipped.clear();
            BATCH.queue.forEach(item => {
                if (item.status === 'skipped') item.status = 'idle';
            });
        }
        BATCH.finishPending = false;
        BATCH.openBlocked = false;
        BATCH.active = true;
        BATCH.auto = true;
        BATCH.scope = BATCH.scope || getBatchScope();
        if (BATCH.scanning) BATCH.scanBy = 'batch';

        if (isBatchListingPath()) {
            scanPageForMissingArtwork(true);
            mergeBatchQueue(collectScopeAlbums(document));
        }
        applyBatchModeStyles();
        setBatchToggleButton();
        renderBatchQueue();

        tryStartAutoSearch(true);
        BATCH.starting = false;
        if (!BATCH.active) {
            setBatchToggleButton();
            return;
        }

        await saveBatchState();
        if (runId !== BATCH.runId || !BATCH.active) return;

        if (needsScan) {
            await scanLibrary({ by: 'batch' });
        }
        if (runId === BATCH.runId) settleAutoRun();
    }

    function scanLibrary(opts = {}) {
        if (!BATCH.scope) return Promise.resolve();
        if (BATCH.scanning) return BATCH.scanPromise || Promise.resolve();
        BATCH.scanPromise = runLibraryScan(BATCH.scope, opts);
        return BATCH.scanPromise;
    }

    async function runLibraryScan(scope, opts = {}) {
        if (opts.fresh) BATCH.scanNext = 1;

        const maxPages = clampBatchPages(MH_CONFIG.batchPages || 6);
        if (BATCH.scanNext > maxPages) return;
        let pages = maxPages;
        let totalPages = 0;

        BATCH.scanning = true;
        BATCH.scanBy = opts.by || (BATCH.active ? 'batch' : 'manual');
        const token = ++BATCH.scanToken;
        const scanBtn = $mh('#mh-batch-scan');
        if (scanBtn) scanBtn.disabled = true;
        setBatchToggleButton();
        renderBatchQueue();

        let fetched = 0;
        let failed = 0;
        let consecutiveFailures = 0;
        let firstError = null;
        let lastError = null;
        let stopped = false;
        let resumeAt = null;
        let ended = false;
        let rateLimited = false;
        let blockedPage = 0;
        setActionNeeded(null);

        const aborter = new AbortController();
        const blockedError = (page) => {
            const err = new Error('Last.fm blocked the request');
            err.blocked = true;
            err.url = scope.pageUrl(page).replace(/[?&]page=1$/, '');
            return err;
        };
        const fetchPage = async (page) => {
            await lastfmGate();
            scanFetchTimes.push(Date.now());
            const res = await fetch(scope.pageUrl(page), {
                credentials: 'same-origin',
                signal: aborter.signal
            });

            if (res.status === 429) {
                throw makeRateLimitError(parseInt(res.headers.get('retry-after'), 10) || 0);
            }
            if (res.status === 404 && page > 1) return null;
            if (!res.ok) {
                let body = '';
                try { body = await res.text(); } catch (e) { mhDebug(e); }
                if (isBlockedResponse(body)) throw blockedError(page);
                if (isRateLimitedResponse(body, res.status)) throw makeRateLimitError();
                throw new Error(`HTTP ${res.status}`);
            }

            const html = await res.text();
            if (isRateLimitedResponse(html, res.status)) throw makeRateLimitError();
            if (isDbErrorResponse(html)) {
                const dbErr = new Error('Last.fm database error: "There was a problem loading your top albums"');
                dbErr.dbError = true;
                throw dbErr;
            }
            if (isBlockedResponse(html)) throw blockedError(page);

            return new DOMParser().parseFromString(html, 'text/html');
        };

        try {
            for (let page = BATCH.scanNext; page <= pages; page++) {
                if (BATCH.scanToken !== token) return;
                BATCH.scanProgress = { page, pages: totalPages ? pages : null };
                updateScanStatus();

                try {
                    let pageDoc;
                    let rateWaits = 0;
                    let attempt = 0;
                    let dbRetries = 0;
                    while (true) {
                        try {
                            pageDoc = await fetchPage(page);
                            break;
                        } catch (attemptError) {
                            if (BATCH.scanToken !== token) return;
                            if (attemptError && attemptError.blocked) throw attemptError;
                            if (attemptError && attemptError.rateLimited) {
                                if (rateWaits >= RATE_LIMIT_MAX_WAITS) throw attemptError;
                                rateWaits++;
                                const waitS = Math.max(RATE_LIMIT_COOLDOWN_S, attemptError.retryAfter || 0);
                                console.warn(`[MH] Rate limited on page ${page}, waiting ${waitS}s (${rateWaits}/${RATE_LIMIT_MAX_WAITS})`);
                                for (let left = waitS; left > 0; left--) {
                                    if (BATCH.scanToken !== token) return;
                                    setBatchStatus(`Rate limited at page ${page} \u00b7 resuming in ${left}s (${rateWaits}/${RATE_LIMIT_MAX_WAITS})`, true);
                                    await sleep(1000);
                                }
                                continue;
                            }
                            if (attemptError && attemptError.dbError) {
                                if (dbRetries >= DB_ERROR_MAX_RETRIES) throw attemptError;
                                dbRetries++;
                                console.warn(`[MH] Last.fm database error on page ${page}, retrying (${dbRetries}/${DB_ERROR_MAX_RETRIES})`);
                                setBatchStatus(`Last.fm database error at page ${page} \u00b7 retrying (${dbRetries}/${DB_ERROR_MAX_RETRIES})`, true);
                                continue;
                            }
                            if (attempt++ >= 1) throw attemptError;
                            await sleep(1500);
                        }
                    }

                    if (BATCH.scanToken !== token) return;
                    if (pageDoc === null) {
                        ended = true;
                        break;
                    }
                    const lastPage = detectLastPage(pageDoc);
                    if (lastPage) totalPages = lastPage;
                    else if (page === 1) totalPages = 1;
                    if (totalPages) {
                        pages = Math.min(maxPages, totalPages);
                        BATCH.scanProgress = { page, pages };
                        updateScanStatus();
                    }
                    const pageAlbums = collectScopeAlbums(pageDoc);
                    const added = mergeBatchQueue(pageAlbums);

                    BATCH.scanNext = resumeAt !== null ? resumeAt : page + 1;
                    fetched++;
                    consecutiveFailures = 0;
                    if (totalPages && page >= totalPages) ended = true;
                    const pastEnd = scope.type === 'library' ? pageAlbums.length === 0 : (page > 1 && added === 0);
                    if (pastEnd) {
                        ended = true;
                        break;
                    }
                } catch (e) {
                    failed++;
                    consecutiveFailures++;
                    lastError = e.message || String(e);
                    if (!firstError) firstError = lastError;
                    if (resumeAt === null) resumeAt = page;
                    console.warn('[MH] Batch scan failed for page', page, e);
                    if (e && e.blocked) {
                        blockedPage = page;
                        setActionNeeded(e.url);
                        stopped = true;
                        break;
                    }
                    if (e && e.rateLimited) {
                        rateLimited = true;
                        stopped = true;
                        break;
                    }
                    if (consecutiveFailures >= 3) {
                        stopped = true;
                        break;
                    }
                }

                renderBatchQueue();
                tryStartAutoSearch();
                if (page < pages) {
                    const until = Date.now() + scanDelayMs();
                    while (BATCH.scanToken === token && Date.now() < until) {
                        await sleep(Math.max(0, Math.min(250, until - Date.now())));
                    }
                }
            }

            if (BATCH.scanToken !== token) return;

            if (resumeAt !== null) BATCH.scanNext = resumeAt;
            else if (ended) BATCH.scanNext = maxPages + 1;
            BATCH.lastScan = { fetched, failed, stopped, error: firstError };

            const missing = visibleQueue().length;
            const albumText = `${missing} album${missing === 1 ? '' : 's'}`;

            let text;
            let isError = false;
            if (blockedPage) {
                text = `Blocked by Last.fm at page ${blockedPage} \u00b7 scanned ${fetched} page${fetched === 1 ? '' : 's'}${missing ? ` \u00b7 ${albumText} found` : ''}`;
                isError = true;
            } else if (rateLimited) {
                text = `Rate limited by Last.fm at page ${resumeAt || BATCH.scanNext} \u00b7 scanned ${fetched} page${fetched === 1 ? '' : 's'}${missing ? ` \u00b7 ${albumText} found` : ''} \u00b7 wait a few minutes, then scan again to resume`;
                isError = true;
            } else if (fetched === 0) {
                text = `Scan failed: ${firstError || 'no library pages could be read'}`;
                isError = true;
            } else if (stopped && failed > 0) {
                text = `Scanned ${fetched} page${fetched === 1 ? '' : 's'}${missing ? ` \u00b7 ${albumText} found` : ''} \u00b7 scan stopped: ${lastError}`;
                isError = true;
            } else if (failed > 0) {
                text = `Scanned ${fetched}/${pages} pages${missing ? ` \u00b7 ${albumText} to review` : ''} (${failed} skipped)`;
            } else {
                text = `Scanned ${fetched} page${fetched === 1 ? '' : 's'}${missing ? ` \u00b7 ${albumText} to review` : ''}`;
            }

            if (BATCH.pending && !isError) {
                setBatchStatus(`Pick artwork for “${BATCH.pending.album}”… \u00b7 ${albumText} to review.`);
            } else if (BATCH.openBlocked && !isError) {
                setBatchStatus(`${albumText} to review, click Open Picker to start choosing artwork`);
            } else {
                setBatchStatus(text, isError);
            }
        } finally {
            try { aborter.abort(); } catch (e) { mhDebug(e); }
            if (BATCH.scanToken === token) {
                BATCH.scanning = false;
                BATCH.scanProgress = null;
                const btn = $mh('#mh-batch-scan');
                if (btn) btn.disabled = false;
                setBatchToggleButton();
                renderBatchQueue();
                settleAutoRun();
            }
        }
    }

    function startCoverOnlySearch(badge) {
        const albumUrl = normalizeAlbumUrl(badge.dataset.uploadUrl || '');
        if (!albumUrl) return false;
        const img = badge.parentElement?.querySelector('img');
        const item = ensureBatchItem(albumUrl, { coverUrl: img ? img.src : '' });
        BATCH.auto = false;
        startBatchSearch(item, { single: true });
        return true;
    }

    function startBatchSearch(item, opts = {}) {
        if (!item) return;
        if (item.status === 'uploading') return;

        const keepAuto = !opts.auto && !opts.single && BATCH.active && BATCH.auto;
        if (!opts.auto && !keepAuto) BATCH.auto = false;

        const previous = BATCH.pending;
        if (keepAuto) {
            const skipItem = (target) => {
                target.status = 'skipped';
                target.error = null;
                BATCH.skipped.add(target.albumUrl);
            };
            let changed = false;
            if (previous && previous !== item && previous.status === 'searching') {
                skipItem(previous);
                BATCH.runPicks++;
                changed = true;
            }
            const ordered = visibleQueue();
            const targetIndex = ordered.indexOf(item);
            if (targetIndex > 0) {
                ordered.slice(0, targetIndex).forEach(entry => {
                    if (entry !== previous && !entry.done && entry.status === 'idle' && entry.missing !== false) {
                        skipItem(entry);
                        changed = true;
                    }
                });
            }
            if (changed) saveBatchState();
        } else if (previous && previous !== item && previous.status === 'searching') {
            previous.status = restingStatus(previous);
        }

        BATCH.pending = item;
        BATCH.single = !!opts.single;
        item.status = 'searching';
        item.error = null;
        renderBatchQueue();
        setBatchStatus(`Pick artwork for “${item.album}”…${scanSuffix()}`);

        const url = buildMhUrl({ artist: item.artist, album: item.album }, {
            remoteText: `Pick an artwork for ${item.artist} - ${item.album}`
        });

        const popup = openSearchWindow(url);

        if (!popup) {
            BATCH.pending = null;
            BATCH.single = false;

            if (opts.auto && !opts.viaClick) {
                item.status = restingStatus(item);
                item.error = null;
                BATCH.openBlocked = true;
                setBatchToggleButton();
                setBatchStatus(`Found “${item.album}”, click Open Picker to start choosing artwork`);
                renderBatchQueue();
                return;
            }

            if (opts.auto) {
                item.status = restingStatus(item);
                item.error = null;
                stopBatchRun('Popup blocked, allow popups for Last.fm and press Start again', true);
                return;
            }

            item.status = 'error';
            item.error = 'Popup blocked';
            BATCH.auto = false;
            setBatchStatus('Popup blocked, allow popups for Last.fm and try again', true);
            renderBatchQueue();
            return;
        }

        ensureBatchWatcher();
        pushPickerMode(popup);
    }

    function detectLastPage(doc) {
        let last = 0;
        doc.querySelectorAll('.pagination a[href], nav[class*="pagination"] a[href], [class*="pagination-list"] a[href], [class*="pagination-page"] a[href]').forEach(a => {
            const m = /[?&]page=(\d+)/i.exec(a.getAttribute('href') || '');
            if (m) last = Math.max(last, parseInt(m[1], 10));
        });
        if (!last) {
            doc.querySelectorAll('[class*="pagination-page"]').forEach(el => {
                const n = parseInt((el.textContent || '').trim(), 10);
                if (n > last) last = n;
            });
        }
        return last;
    }

    const DB_ERROR_MAX_RETRIES = 3;
    const RATE_LIMIT_COOLDOWN_S = 10;
    const RATE_LIMIT_MAX_WAITS = 6;

    const SCAN_FAST_PAGES = 5;
    const SCAN_FAST_DELAY_MS = [500, 1100];
    const SCAN_SLOW_BASE_MS = 2000;
    const SCAN_GROWTH = 1.1;
    const SCAN_DELAY_CAP_MS = 4500;
    const SCAN_MEMORY_MS = 5 * 60 * 1000;
    const LASTFM_MIN_GAP_MS = [500, 1000];
    const LASTFM_MAX_PER_MIN = 16;
    const scanFetchTimes = [];
    const lastfmGateState = { nextAt: 0, slots: [] };

    function randBetween(min, max) {
        return min + Math.random() * (max - min);
    }

    function jitterFactor(sigma = 0.4) {
        const u = 1 - Math.random();
        const v = Math.random();
        const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
        return Math.min(2.2, Math.max(0.55, Math.exp(sigma * z)));
    }

    function scanDelayMs() {
        const now = Date.now();
        while (scanFetchTimes.length && now - scanFetchTimes[0] > SCAN_MEMORY_MS) scanFetchTimes.shift();
        const recent = scanFetchTimes.length;
        if (recent < SCAN_FAST_PAGES) return randBetween(SCAN_FAST_DELAY_MS[0], SCAN_FAST_DELAY_MS[1]);
        const base = Math.min(SCAN_DELAY_CAP_MS, SCAN_SLOW_BASE_MS * Math.pow(SCAN_GROWTH, recent - SCAN_FAST_PAGES));
        return Math.min(base * jitterFactor(), SCAN_DELAY_CAP_MS * 1.25);
    }

    async function lastfmGate() {
        let at = Math.max(Date.now(), lastfmGateState.nextAt);
        const slots = lastfmGateState.slots.filter(t => at - t < 60000);
        if (slots.length >= LASTFM_MAX_PER_MIN) {
            at = Math.max(at, slots[slots.length - LASTFM_MAX_PER_MIN] + 60000 + randBetween(200, 800));
        }
        slots.push(at);
        lastfmGateState.slots = slots;
        lastfmGateState.nextAt = at + randBetween(LASTFM_MIN_GAP_MS[0], LASTFM_MIN_GAP_MS[1]);
        const wait = at - Date.now();
        if (wait > 0) await sleep(wait);
    }

    function isRateLimitedResponse(html, status) {
        if (status === 429) return true;
        return /requesting too many pages|requesting a lot of pages|enjoy a cup of tea|too many requests/i.test(html || '');
    }

    function isDbErrorResponse(html) {
        return /there was a problem loading your/i.test(html || '');
    }

    function makeRateLimitError(retryAfterS) {
        const err = new Error('Last.fm rate limit: "You\u2019re requesting too many pages"');
        err.rateLimited = true;
        err.retryAfter = retryAfterS || 0;
        return err;
    }

    function isBlockedResponse(html) {
        const head = (html || '').slice(0, 4000);
        return /<title>\s*(Client Challenge|Last\.fm - Temporarily Unavailable|Just a moment\.\.\.|Attention Required)/i.test(head) ||
               /client challenge|temporarily unavailable|cf-browser-verification|cf-challenge|challenge-platform/i.test(head);
    }

    const pageFetch = (typeof content !== 'undefined' && content && typeof content.fetch === 'function')
        ? content.fetch.bind(content)
        : fetch;

    function uploadViaHiddenForm(uploadUrl, file, meta = {}) {
        return new Promise((resolve) => {
            const iframe = document.createElement('iframe');
            iframe.setAttribute('aria-hidden', 'true');
            iframe.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;border:0;opacity:0;pointer-events:none;';
            let stage = 'load';
            let finished = false;
            const timer = setTimeout(() => finish({ success: false, error: 'Timed out waiting for Last.fm to answer the upload' }), 60000);

            function finish(result) {
                if (finished) return;
                finished = true;
                clearTimeout(timer);
                setTimeout(() => { try { iframe.remove(); } catch (e) { mhDebug(e); } }, 500);
                resolve(result);
            }

            iframe.addEventListener('load', () => {
                try {
                    const win = iframe.contentWindow;
                    const href = win.location.href;
                    if (!href || href === 'about:blank') return;
                    const doc = iframe.contentDocument;

                    if (stage === 'load') {
                        const fileInput = doc.querySelector('input#id_image[type="file"][name="image"]') ||
                                          doc.querySelector('input[type="file"][name="image"]');
                        const form = fileInput && fileInput.closest('form');
                        if (!form) return finish({ success: false, error: 'Upload form not found (are you signed in to Last.fm?)' });

                        const titleField = form.querySelector('[name="title"]');
                        const descField = form.querySelector('[name="description"]');
                        if (titleField && meta.title != null) titleField.value = meta.title;
                        if (descField && meta.description != null) descField.value = meta.description;

                        const dt = new DataTransfer();
                        dt.items.add(file);
                        fileInput.files = dt.files;
                        if (!fileInput.files || !fileInput.files.length) {
                            return finish({ success: false, error: 'Could not attach the image to the upload form' });
                        }

                        stage = 'submit';
                        win.HTMLFormElement.prototype.submit.call(form);
                        return;
                    }

                    if (/\/\+images\/[0-9a-f]{32}/i.test(href)) return finish({ success: true, url: href });
                    const title = (doc.title || '').trim();
                    const errs = Array.from(doc.querySelectorAll('.errorlist li, .errorlist, .alert-danger, [role="alert"]'))
                        .map(el => el.textContent.trim().replace(/\s+/g, ' ')).filter(Boolean);
                    console.warn('[MH] Hidden-form upload response:', { url: href, title, errs });
                    finish({ success: false, error: errs.length ? errs.join(' ') : `Last.fm rejected the upload (\u201c${title}\u201d)` });
                } catch (e) {
                    finish({ success: false, error: `Hidden-form upload failed (${e.message})` });
                }
            });

            iframe.src = uploadUrl;
            document.body.appendChild(iframe);
        });
    }

    async function albumHasImages(albumUrl) {
        try {
            const res = await pageFetch(albumUrl.replace(/\/+$/, '') + '/+images', { credentials: 'same-origin' });
            if (!res.ok || /\/login(\?|$)/i.test(res.url)) return null;
            const html = await res.text();
            if (isBlockedResponse(html)) return null;
            const doc = new DOMParser().parseFromString(html, 'text/html');
            return Array.from(doc.querySelectorAll('a[href*="/+images/"]'))
                .some(a => /\/\+images\/[0-9a-f]{32}/i.test(a.getAttribute('href') || ''));
        } catch (e) {
            return null;
        }
    }

    async function uploadArtworkToLastFm(albumUrl, file, meta = {}, attempt = 0) {
        await lastfmGate();

        if (meta.sent) {
            const landed = await albumHasImages(albumUrl);
            if (landed === true) return { success: true, url: albumUrl.replace(/\/+$/, '') + '/+images', verified: true };
            if (landed === null) return { success: false, error: 'Could not confirm whether the earlier upload went through' };
        }

        const uploadUrl = albumUrl.replace(/\/+$/, '') + '/+images/upload';

        const retryLater = async (message) => {
            if (attempt >= 1) return { success: false, error: message };
            console.warn('[MH] Retrying upload in a moment:', message);
            await sleep(3500);
            return uploadArtworkToLastFm(albumUrl, file, meta, attempt + 1);
        };

        let pageRes;
        try {
            pageRes = await pageFetch(uploadUrl, { credentials: 'same-origin' });
        } catch (e) {
            return retryLater(`Could not open the upload page (${e.message})`);
        }

        if (!pageRes.ok) return { success: false, error: `Upload page HTTP ${pageRes.status}` };
        if (/\/login(\?|$)/i.test(pageRes.url)) return { success: false, error: 'You are not signed in to Last.fm' };

        const html = await pageRes.text();
        if (isBlockedResponse(html)) {
            setActionNeeded(uploadUrl);
            return { success: false, error: 'Last.fm blocked the request' };
        }

        const doc = new DOMParser().parseFromString(html, 'text/html');

        const fileInput = doc.querySelector('input#id_image[type="file"][name="image"]') ||
                          doc.querySelector('input[type="file"][name="image"]');
        const form = fileInput?.closest('form');
        if (!form) return { success: false, error: 'Upload form not found (are you signed in to Last.fm?)' };

        const formData = new FormData();
        const appended = new Set();

        const appendField = (name, value) => {
            formData.append(name, value);
            appended.add(name);
        };

        form.querySelectorAll('input[name], textarea[name], select[name]').forEach(field => {
            const name = field.getAttribute('name');
            if (!name) return;
            if (field.tagName === 'INPUT' && field.type === 'file') return;
            if ((field.type === 'checkbox' || field.type === 'radio') && !field.checked) return;

            if (name === 'title' && meta.title != null) {
                appendField(name, meta.title);
            } else if (name === 'description' && meta.description != null) {
                appendField(name, meta.description);
            } else if (field.tagName === 'SELECT') {
                const option = field.options[field.selectedIndex];
                appendField(name, option ? option.value : '');
            } else {
                appendField(name, field.value);
            }
        });

        if (!appended.has('title') && meta.title != null) appendField('title', meta.title);
        if (!appended.has('description') && meta.description != null) appendField('description', meta.description);

        formData.append(fileInput.getAttribute('name') || 'image', file, file.name);

        const action = new URL(form.getAttribute('action') || uploadUrl, uploadUrl).href;

        meta.sent = true;
        let postRes;
        try {
            postRes = await pageFetch(action, {
                method: 'POST',
                body: formData,
                credentials: 'same-origin',
                redirect: 'follow'
            });
        } catch (e) {
            return retryLater(`Upload request failed (${e.message})`);
        }

        const postHtml = await postRes.text();
        if (isBlockedResponse(postHtml)) {
            setActionNeeded(uploadUrl);
            return { success: false, error: 'Last.fm blocked the upload' };
        }
        if (/\/login(\?|$)/i.test(postRes.url)) return { success: false, error: 'You are not signed in to Last.fm' };

        const postDoc = new DOMParser().parseFromString(postHtml, 'text/html');

        const errors = Array.from(postDoc.querySelectorAll('.errorlist li, .errorlist, .alert-danger, [role="alert"]'))
            .map(el => el.textContent.trim().replace(/\s+/g, ' '))
            .filter(Boolean)
            .filter((text, index, list) => list.indexOf(text) === index);

        const uploadInfo = { status: postRes.status, redirected: postRes.redirected, url: postRes.url, title: postDoc.title, errors };

        if (postRes.redirected && /\/\+images\/[0-9a-f]{32}/i.test(postRes.url)) {
            console.debug('[MH] Upload response:', uploadInfo);
            return { success: true, url: postRes.url };
        }

        if (errors.length) {
            console.warn('[MH] Upload response:', uploadInfo);
            return { success: false, error: errors.join(' ') };
        }
        if (!postDoc.querySelector('input#id_image') && !/\/\+images\/upload/i.test(postRes.url)) {
            console.debug('[MH] Upload response:', uploadInfo);
            return { success: true, url: postRes.url };
        }
        console.warn('[MH] Upload response:', uploadInfo);

        const pageTitle = postDoc.title ? ` — \u201c${postDoc.title.trim()}\u201d` : '';
        console.warn('[MH] Upload response body:', postHtml.slice(0, 600));
        if (!errors.length && /error/i.test(postDoc.title || '')) {
            console.warn('[MH] Direct upload was rejected; retrying through a hidden native form');
            return uploadViaHiddenForm(uploadUrl, file, meta);
        }
        const retryable = postRes.status >= 500;
        if (retryable && attempt < 1) {
            return retryLater('Last.fm returned an error page, retrying once');
        }
        const bodySnippet = postDoc.body ? (postDoc.body.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200) : '';
        return { success: false, error: `Last.fm did not confirm the upload (HTTP ${postRes.status}${pageTitle})${bodySnippet ? ' · ' + trimStatus(bodySnippet) : ''}, try again or choose a different image` };
    }

    function claimBatchSelection() {
        const item = BATCH.pending;
        if (!item || item.status !== 'searching') return null;

        item.status = 'uploading';
        item.error = null;
        BATCH.pending = null;

        BATCH.runPicks++;
        if (BATCH.skipped.delete(item.albumUrl)) saveBatchState();

        const { next, waiting, ranOut } = advanceAutoRun();
        if (ranOut) BATCH.finishPending = true;
        return { item, next, waiting };
    }

    function advanceAutoRun() {
        let next = null;
        let waiting = false;
        let ranOut = false;
        if (BATCH.auto && BATCH.active) {
            next = nextAutoItem();
            if (next) {
                next.status = 'searching';
                next.error = null;
                BATCH.pending = next;
            } else if (BATCH.scanning) {
                waiting = true;
            } else {
                BATCH.auto = false;
                ranOut = true;
            }
        }
        return { next, waiting, ranOut };
    }

    function handleBatchSkip(event) {
        const item = BATCH.pending;
        if (!item || item.status !== 'searching') {
            ackSelection(event, { keepOpen: false });
            return;
        }

        item.status = 'skipped';
        item.error = null;
        BATCH.skipped.add(item.albumUrl);
        BATCH.pending = null;
        BATCH.runPicks++;

        const { next, waiting, ranOut } = advanceAutoRun();
        ackSelection(event, {
            keepOpen: !!next || waiting,
            waiting,
            nextUrl: next ? buildMhUrl({ artist: next.artist, album: next.album }, {
                remoteText: `Pick an artwork for ${next.artist} - ${next.album}`
            }) : null
        });

        renderBatchQueue();
        saveBatchState();
        const activity = activityText();
        setBatchStatus(`Skipped “${item.album}”${activity ? ' · ' + activity : '.'}${waiting ? scanSuffix() : ''}`);
        if (ranOut) {
            BATCH.finishPending = true;
            maybeFinishBatchRun(`Skipped “${item.album}”.`);
        }
    }

    function pickerModeNow() {
        return !!(BATCH.pending && BATCH.pending.status === 'searching') && !BATCH.single;
    }

    function pushPickerMode(win) {
        if (!win) return;
        const targetWindow = MH_CONFIG.searchEngine === 'builtin' && win.contentWindow
            ? win.contentWindow : win;
        const targetOrigin = MH_CONFIG.searchEngine === 'builtin' ? '*' : 'https://covers.musichoarders.xyz';
        try {
            if (targetWindow.location && targetWindow.location.origin) {
                if (targetOrigin !== '*' && targetWindow.location.origin !== targetOrigin) return;
            }
        } catch (e) { mhDebug(e); }
        [500, 1200, 2400, 4000, 6000].forEach(delay => setTimeout(() => {
            try {
                if (targetWindow.closed) return;
                targetWindow.postMessage({ type: 'LASTFM_PICKER_MODE', batch: pickerModeNow() }, targetOrigin);
            } catch (e) { mhDebug(e); }
        }, delay));
    }

    function replyPickerMode(event) {
        try {
            if (!event.source) return;
            const searching = pickerModeNow();
            event.source.postMessage({ type: 'LASTFM_PICKER_MODE', batch: searching }, event.origin === 'null' ? '*' : event.origin);
            pushThemeToPicker();
        } catch (e) { mhDebug(e); }
    }

    function ackSelection(event, payload) {
        try {
            if (MH_CONFIG.searchEngine === 'builtin') {
                if (payload && payload.nextUrl) {
                    if (BUILTIN.iframe) {
                        try { setBuiltinFrameSrc(BUILTIN.iframe, payload.nextUrl); } catch (e) { mhDebug(e); }
                    }
                    pushPickerMode(BUILTIN.iframe);
                } else if (!payload || !payload.keepOpen || payload.waiting) {
                    closeSearchWindow();
                }
                return;
            }
            if (event.source) {
                event.source.postMessage(Object.assign({ type: 'LASTFM_ARTWORK_ACK' }, payload), event.origin);
                if (payload && payload.nextUrl) pushPickerMode(event.source);
            }
        } catch (e) {
            console.warn('[MH] Could not acknowledge selection:', e);
        }
    }

    function nextPaint() {
        return new Promise(resolve => {
            let done = false;
            const finish = () => { if (!done) { done = true; resolve(); } };
            requestAnimationFrame(() => setTimeout(finish, 0));
            setTimeout(finish, 120);
        });
    }

    async function acquireUploadSlot() {
        if (activeUploads < BATCH_MAX_PARALLEL_UPLOADS) {
            activeUploads++;
            return;
        }
        await new Promise(resolve => uploadWaiters.push(resolve));
    }

    function releaseUploadSlot() {
        const next = uploadWaiters.shift();
        if (next) next();
        else activeUploads = Math.max(0, activeUploads - 1);
    }

    function queueBatchUpload(item, data) {
        return uploadBatchItem(item, data);
    }

    async function makeThumbDataUrl(file, max = 256) {
        try {
            const bitmap = await createImageBitmap(file);
            const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(bitmap.width * scale));
            canvas.height = Math.max(1, Math.round(bitmap.height * scale));
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#fff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            if (bitmap.close) bitmap.close();
            return canvas.toDataURL('image/jpeg', 0.85);
        } catch (e) {
            return '';
        }
    }

    function scheduleAutoRetry(item) {
        const retry = item.retry;
        if (!retry || retry.tries >= BATCH_RETRY_DELAYS_MS.length) return 0;
        const delay = BATCH_RETRY_DELAYS_MS[retry.tries];
        retry.tries++;
        if (retry.timer) clearTimeout(retry.timer);
        retry.timer = setTimeout(() => retryBatchUpload(item, false), delay);
        return delay;
    }

    function retryBatchUpload(item, manual) {
        if (!item || item.status !== 'error' || !item.retry) return;
        if (item.retry.timer) clearTimeout(item.retry.timer);
        item.retry.timer = null;
        if (manual) item.retry.tries = 0;
        item.status = 'uploading';
        item.error = null;
        renderBatchQueue();
        setBatchStatus(activityText() || `Uploading “${item.album}”…`);
        uploadBatchItem(item, item.retry.data, item.retry);
    }

    async function uploadBatchItem(item, data, cached) {
        await acquireUploadSlot();
        try {
            let retry = cached;
            if (!retry) {
                if (item.retry && item.retry.timer) clearTimeout(item.retry.timer);
                retry = item.retry = { data, file: null, tries: 0, timer: null };
            }
            if (!retry.file) retry.file = (await resolveSelectionFile(data)).file;
            const file = retry.file;

            const uploadMeta = {
                title: `${item.artist} - ${item.album}`,
                description: `Artwork of "${item.album}" by ${item.artist}`,
                sent: !!retry.sent
            };
            let result;
            try {
                result = await uploadArtworkToLastFm(item.albumUrl, file, uploadMeta);
            } finally {
                retry.sent = !!uploadMeta.sent;
            }

            if (!result.success) throw new Error(result.error || 'Upload failed');

            const thumb = await makeThumbDataUrl(file);
            item.done = true;
            item.missing = false;
            item.status = 'done';
            item.coverUrl = thumb || data.url || URL.createObjectURL(file) || item.coverUrl;
            BATCH.done.add(item.albumUrl);
            BATCH.runDone.add(item.albumUrl);
            BATCH.uploaded[item.albumUrl] = data.url || 'builtin-file';
            if (result.url && /\/\+images\/[0-9a-f]{32}/i.test(result.url)) {
                BATCH.pages[item.albumUrl] = result.url;
            }
            BATCH.stats.uploaded = (BATCH.stats.uploaded || 0) + 1;
            if (cached) BATCH.stats.failed = Math.max(0, (BATCH.stats.failed || 0) - 1);
            if (item.retry && item.retry.timer) clearTimeout(item.retry.timer);
            item.retry = null;

            await saveBatchState();
            applyUploadedToPage(item);
            setBatchStatus(activityText() || (result.verified ? `Found “${item.album}” on Last.fm, the earlier upload had gone through.` : `Uploaded “${item.album}”.`));
        } catch (e) {
            console.error('[MH] Batch upload failed:', e);
            item.status = 'error';
            item.error = e.message;
            if (!cached) BATCH.stats.failed = (BATCH.stats.failed || 0) + 1;
            const retryDelay = scheduleAutoRetry(item);
            await saveBatchState();
            const hint = !item.retry ? '' : (retryDelay ? ` · retrying in ${retryDelay >= 60000 ? Math.round(retryDelay / 60000) + ' min' : Math.round(retryDelay / 1000) + 's'}, or click the red icon` : ' · click the red icon to retry');
            setBatchStatus(`Upload failed for “${item.album}”: ${e.message}${hint}`, true);
        } finally {
            releaseUploadSlot();
        }
        renderBatchQueue();
        maybeFinishBatchRun();
    }

    window.addEventListener('message', async (event) => {
        const okOrigin = event.origin === 'https://covers.musichoarders.xyz' || isBuiltinFrameEvent(event);
        if (!okOrigin) return;
        if (event.data?.type === 'LASTFM_PICKER_READY') { replyPickerMode(event); return; }
        if (event.data?.type === 'LASTFM_BUILTIN_CLOSE') { closeSearchWindow(); return; }
        if (event.data?.type === 'LASTFM_THEME') {
            const picked = event.data.theme;
            if ((picked === 'dark' || picked === 'light') && MH_CONFIG.theme !== picked) {
                MH_CONFIG.theme = picked;
                applyPanelTheme();
                saveConfig();
            }
            return;
        }
        if (event.data?.type === 'LASTFM_ARTWORK_SKIP') { handleBatchSkip(event); return; }
        if ((event.data?.type === 'LASTFM_ARTWORK_SELECTED' && event.data.url) || (event.data?.type === 'LASTFM_ARTWORK_FILE' && event.data.buffer)) {
            const selectionKey = event.data.url || `file:${event.data.name}:${event.data.size}`;
            const nowTs = Date.now();
            if (selectionKey === lastSelectionUrl && nowTs - lastSelectionAt < 3000) {
                console.warn('[MH] Ignoring duplicate artwork selection');
                return;
            }
            lastSelectionUrl = selectionKey;
            lastSelectionAt = nowTs;

            const claim = BATCH.pending ? claimBatchSelection() : null;
        if (claim) {
            const next = claim.next;
            ackSelection(event, {
                keepOpen: !!next || claim.waiting,
                waiting: claim.waiting,
                nextUrl: next ? buildMhUrl({ artist: next.artist, album: next.album }, {
                    remoteText: `Pick an artwork for ${next.artist} - ${next.album}`
                }) : null
            });
            renderBatchQueue();
            setBatchStatus((activityText() || `Uploading “${claim.item.album}”…`) + (claim.waiting ? scanSuffix() : ''));
            await nextPaint();
            await queueBatchUpload(claim.item, event.data);
            return;
        }

        if (BATCH.pending) {
            ackSelection(event, { keepOpen: false });
            return;
        }

        ackSelection(event, { keepOpen: false });

            const statusEl = $mh('#mh-status');
            try {
                const fileInput = await findLastFmFileInput();
                if (!fileInput) {
                    const errMsg = 'Upload input not found, open the upload dialog first';
                    if (statusEl) statusEl.textContent = trimStatus(errMsg);
                    return;
                }

                if (statusEl) statusEl.textContent = 'Artwork selected, processing…';

                const { file } = await resolveSelectionFile(event.data);

                const dataTransfer = new DataTransfer();
                dataTransfer.items.add(file);
                fileInput.files = dataTransfer.files;
                fileInput.dispatchEvent(new Event('change', { bubbles: true }));
                fileInput.dispatchEvent(new Event('input', { bubbles: true }));
                await fillLastFmMetadata();

                if (statusEl) statusEl.textContent = '✓ Artwork set, you can now upload';
            } catch (e) {
                console.error('Failed to set artwork:', e);
                if (statusEl) statusEl.textContent = trimStatus(`Error: ${e.message}`);
            }
        }
    });

    async function fillLastFmMetadata() {
        try {
            await sleep(500);
            const pageInfo = extractArtistAlbum();
            if (!pageInfo) return;

            const titleInput = $mh('input#id_title[name="title"], input[name="title"]');
            const descInput = $mh('textarea#id_description[name="description"], textarea[name="description"]');

            if (titleInput) {
                const titleValue = pageInfo.album ? `${pageInfo.artist} - ${pageInfo.album}` : pageInfo.artist;
                titleInput.value = titleValue;
                titleInput.dispatchEvent(new Event('input', { bubbles: true }));
                titleInput.dispatchEvent(new Event('change', { bubbles: true }));
            }

            if (descInput) {
                const descValue = pageInfo.album ? `Artwork of "${pageInfo.album}" by ${pageInfo.artist}` : `Artwork of ${pageInfo.artist}`;
                descInput.value = descValue;
                descInput.dispatchEvent(new Event('input', { bubbles: true }));
                descInput.dispatchEvent(new Event('change', { bubbles: true }));
            }
        } catch (e) {
            console.warn('Error filling metadata:', e);
        }
    }

    async function findLastFmFileInput(timeout = 10000) {
        const start = Date.now();
        while (Date.now() - start < timeout) {
            const fileInput = $mh('input#id_image[type="file"][name="image"]');
            if (fileInput?.offsetParent !== null) return fileInput;
            await sleep(500);
        }
        return null;
    }

    function getExtensionFromUrl(url) {
        try {
            const parts = url.split('?')[0].split('.');
            if (parts.length > 1) {
                const ext = parts[parts.length - 1].toLowerCase();
                if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'tiff', 'svg'].includes(ext)) return ext;
            }
        } catch (e) { mhDebug(e); }
        return null;
    }

    function getExtensionFromMime(mime) {
        const map = {
            'image/jpeg': 'jpg',
            'image/jpg': 'jpg',
            'image/png': 'png',
            'image/gif': 'gif',
            'image/webp': 'webp',
            'image/bmp': 'bmp',
            'image/tiff': 'tiff',
            'image/svg+xml': 'svg'
        };
        return map[mime.toLowerCase()] || null;
    }
    async function prepareBuiltinFile(data) {
        if (!data.buffer || !data.buffer.byteLength) throw new Error('The selected file is empty.');
        if (data.buffer.byteLength > 80 * 1024 * 1024) throw new Error('The selected file is too large.');
        const blob = new Blob([data.buffer], { type: data.mime || 'application/octet-stream' });
        return processImageBlob(blob, data.name || '', { builtin: true, source: data.source || 'Uploaded file' });
    }

    async function resolveSelectionFile(data) {
        if (data.buffer) return prepareBuiltinFile(data);
        return downloadImageAsFile(data.url, data.source);
    }

    function upgradeItunesArtworkUrl(url) {
        if (!url || url.indexOf('mzstatic.com') === -1) return url;
        const qIdx = url.indexOf('?');
        const base = qIdx === -1 ? url : url.slice(0, qIdx);
        const qs = qIdx === -1 ? '' : url.slice(qIdx);

        let path = base.replace(/^https?:\/\/[^/]+\//i, '');
        path = path.replace(/^r\d+\//i, '');
        path = path.replace(/^image\/thumb\//i, '');

        path = path.replace(/\/\d+x\d+[a-z0-9-]*\.[a-zA-Z]+$/i, '');
        path = path.replace(/\.[a-zA-Z]+$/, (m) => m);
        const full = 'https://is1-ssl.mzstatic.com/image/thumb/' + path + '/10000x0w-999.png';
        return full + qs;
    }

    async function downloadImageAsFile(url, source = 'Unknown Source') {
        const candidates = [];
        const upgraded = upgradeItunesArtworkUrl(url);
        if (upgraded && upgraded !== url) candidates.push(upgraded);
        candidates.push(url);

        let lastError = null;
        for (const cand of candidates) {
            try {
                const fetchBlob = () => {
                    if (typeof GM_xmlhttpRequest === 'function') {
                        return new Promise((resolve, reject) => {
                            GM_xmlhttpRequest({
                                method: 'GET',
                                url: cand,
                                responseType: 'arraybuffer',
                                onload: (res) => {
                                    const hdrs = res.responseHeaders || '';
                                    const m = hdrs.match(/content-type:\s*([^\r\n;]+)/i);
                                    const mime = m?.[1] || 'image/jpeg';
                                    resolve(new Blob([res.response], { type: mime }));
                                },
                                onerror: (err) => reject(new Error(`Failed to download: ${err.status || 'network error'}`)),
                                ontimeout: () => reject(new Error('Download timed out'))
                            });
                        });
                    } else {
                        return fetch(cand, { credentials: 'omit' })
                            .then(r => r.ok ? r.blob() : Promise.reject(new Error(`HTTP ${r.status}`)));
                    }
                };
                const originalBlob = await fetchBlob();
                const sniffed = await (async (blob) => {
                    if (!blob || blob.size < 12) return null;
                    const buf = await blob.slice(0, 12).arrayBuffer();
                    const b = new Uint8Array(buf);
                    if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) return 'image/png';
                    if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'image/jpeg';
                    if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'image/gif';
                    if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
                    return null;
                })(originalBlob);
                if (!sniffed) { lastError = new Error('Downloaded file is not a valid image (got ' + (originalBlob.type || 'unknown type') + ', ' + originalBlob.size + ' bytes) from: ' + cand); continue; }
                return processImageBlob(originalBlob, cand, { source });
            } catch (e) {
                lastError = e;
            }
        }
        throw lastError || new Error('Download failed');
    }

    async function processImageBlob(originalBlob, nameHint = '', opts = {}) {
        let wasModified = false;
        const url = nameHint;
        const detectImageType = async (blob) => {
            if (!blob || blob.size < 12) return null;
            const buf = await blob.slice(0, 12).arrayBuffer();
            const b = new Uint8Array(buf);
            if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) return 'image/png';
            if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'image/jpeg';
            if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'image/gif';
            if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
            if (b[0] === 0x42 && b[1] === 0x4D) return 'image/bmp';
            if ((b[0] === 0x49 && b[1] === 0x49 && b[2] === 0x2A && b[3] === 0x00) || (b[0] === 0x4D && b[1] === 0x4D && b[2] === 0x00 && b[3] === 0x2A)) return 'image/tiff';
            if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) {
                const brand = String.fromCharCode(b[8], b[9], b[10], b[11]);
                if (brand === 'avif' || brand === 'avis') return 'image/avif';
                if (brand === 'heic' || brand === 'heix') return 'image/heic';
            }
            return null;
        };

        const sniffedType = await detectImageType(originalBlob);
    if (!sniffedType) {
        throw new Error(opts.builtin ? 'That file is not a valid image (got ' + (originalBlob.type || 'unknown type') + ').' : 'The downloaded file is not a valid image (got ' + (originalBlob.type || 'unknown type') + '). The source may be blocking downloads; try another artwork.');
    }
        const allowedTypes = ['image/jpeg', 'image/png', 'image/gif'];
        if (sniffedType && !allowedTypes.includes(sniffedType)) {
            try {
                const converted = await compressImage(originalBlob, 5, false, 'image/jpeg');
                originalBlob = converted.blob;
                wasModified = converted.wasModified || true;
            } catch (e) {
                console.warn('[MH] Could not convert image to JPEG:', e);
            }
        } else if (sniffedType && originalBlob.type !== sniffedType) {
            originalBlob = new Blob([originalBlob], { type: sniffedType });
        }

        let processedBlob = originalBlob;
        const originalSizeMB = originalBlob.size / (1024 * 1024);

        try {
            if (MH_CONFIG.compressImages && originalSizeMB > 5) {
                const result = await compressImage(originalBlob, 5, true, 'image/jpeg');
                processedBlob = result.blob;
                wasModified = result.wasModified;
            } else if (!MH_CONFIG.compressImages && (processedBlob.type !== 'image/jpeg' || originalSizeMB > 5)) {
                const result = await compressImage(processedBlob, 5, false, 'image/jpeg');
                processedBlob = result.blob;
                wasModified = result.wasModified;
            }
        } catch (e) {
            console.error('[MH] Image processing failed:', e);
            processedBlob = originalBlob;
            wasModified = false;
        }

        const dimensions = await getImageDimensions(processedBlob);
        const mime = processedBlob.type || 'image/jpeg';
        const ext = getExtensionFromUrl(url) || getExtensionFromMime(mime) || 'jpg';

        const fileSizeMB = Math.max(0.1, parseFloat((processedBlob.size / (1024 * 1024)).toFixed(1)));
        const sourceName = opts.source || 'Unknown Source';

        const fileName = `${sourceName}, ${dimensions.width}x${dimensions.height}, ${fileSizeMB}MB${wasModified ? ' (Compressed)' : ''}.${ext}`;

        try {
            return { file: new File([processedBlob], fileName, { type: mime }), wasModified };
        } catch {
            processedBlob.name = fileName;
            processedBlob.type = mime;
            return { file: processedBlob, wasModified };
        }
    }

    (async () => {
        await loadConfig();
        try {
            const mq = window.matchMedia('(prefers-color-scheme: dark)');
            const onScheme = () => { if (MH_CONFIG.theme === 'auto') applyPanelTheme(); };
            if (mq.addEventListener) mq.addEventListener('change', onScheme);
            else if (mq.addListener) mq.addListener(onScheme);
        } catch (e) { mhDebug(e); }
        await loadBatchState();
        ensurePanelStyles();

        function shouldScanForMissing() {
            return MH_CONFIG.showMissingIndicators || BATCH.active;
        }

        function checkAndCreatePanel() {
            const mode = getPageMode();
            const panel = $mh('#mh-cover-panel');

            if (!mode) {
                if (panel) {
                    panel.remove();
                    $mh('#mh-fab')?.remove();
                }
                return;
            }

            if (!panel) {
                setTimeout(() => {
                    if (getPageMode() === mode && !$mh('#mh-cover-panel')) createPagePanel();
                }, 500);
                return;
            }

            const pageScope = getBatchScope();
            const scopeChanged = mode === 'batch' && !!pageScope && (BATCH.pageKey || panel.dataset.scope) !== pageScope.key;

            if (panel.dataset.mode !== mode || scopeChanged) {
                if (scopeChanged) resetBatchForScopeChange(pageScope);
                refreshPagePanel();
            }
        }

        checkAndCreatePanel();

        document.addEventListener('click', (e) => {
            const badge = e.target.closest('.mh-missing-badge');

            if (badge && badge.dataset.mhState === 'done') {
                const doneAlbumUrl = normalizeAlbumUrl(badge.dataset.uploadUrl || '');
                if (doneAlbumUrl) {
                    e.preventDefault();
                    e.stopPropagation();
                    e.stopImmediatePropagation();
                    openUploadedPage(doneAlbumUrl);
                    return;
                }
            }

            if (BATCH.active && isBatchListingPath()) {
                const cover = e.target.closest('.mh-missing-badge, td.chartlist-image, .cover-art, .grid-items-cover-image, .resource-list--release-list-item-preview');

                if (cover) {
                    const uploadUrl = badge?.dataset.uploadUrl || '';
                    let albumUrl = normalizeAlbumUrl(uploadUrl);

                    if (!albumUrl) {
                        const row = cover.closest('tr, .chartlist-row, li, .grid-items-item') || cover;
                        albumUrl = getAlbumUrlFromContainer(row);
                    }

                    const container = cover.closest('td.chartlist-image, .cover-art, .grid-items-cover-image, .resource-list--release-list-item-preview') || cover;
                    const img = container.querySelector('img');

                    if (albumUrl && (badge || !MH_CONFIG.batchOnlyMissing || (img && isMissingArtwork(img)))) {
                        e.preventDefault();
                        e.stopPropagation();
                        e.stopImmediatePropagation();

                        const item = ensureBatchItem(albumUrl, { coverUrl: img ? img.src : '' });
                        startBatchSearch(item);
                        return;
                    }
                }
            }

            if (!badge) return;
            e.preventDefault();
            e.stopPropagation();
            const url = badge.dataset.uploadUrl;
            if (url) {
                if (MH_CONFIG.openCovInstead && startCoverOnlySearch(badge)) return;
                if (MH_CONFIG.openInNewTab) {
                    window.open(url, '_blank');
                } else {
                    window.location.href = url;
                }
            }
        }, { capture: true });

        setTimeout(() => {
            if (shouldScanForMissing()) {
                scanPageForMissingArtwork();
            }

            if (BATCH.active && isBatchListingPath()) {
                mergeBatchQueue(collectScopeAlbums(document));
                applyBatchModeStyles();
                renderBatchQueue();
            }
        }, 2500);

        let lastUrl = location.href;
        let scanTimeout = null;

        const observer = new MutationObserver(() => {
            if (location.href !== lastUrl) {
                lastUrl = location.href;
                checkAndCreatePanel();

                if (shouldScanForMissing()) {
                    setTimeout(() => scanPageForMissingArtwork(), 1500);
                }
            } else {
                if (shouldScanForMissing()) {
                    if (scanTimeout) clearTimeout(scanTimeout);

                    scanTimeout = setTimeout(() => {
                        scanPageForMissingArtwork();
                    }, 500);
                }
            }
        });

        observer.observe(document.body, {
            subtree: true,
            childList: true,
            attributes: false
        });

        window.addEventListener('popstate', () => {
            checkAndCreatePanel();
            if (shouldScanForMissing()) {
                setTimeout(() => scanPageForMissingArtwork(), 1000);
            }
        });

        document.addEventListener('visibilitychange', () => {
            if (!document.hidden && shouldScanForMissing()) {
                setTimeout(() => scanPageForMissingArtwork(), 500);
            }
        });

        window._CoverFinder = {
            buildMhUrl: () => {
                const info = extractArtistAlbum();
                return info ? buildMhUrl(info) : 'Artist/Album info not available';
            },
            config: MH_CONFIG,
            saveConfig,
            loadConfig,
            createPanel,
            createPagePanel,
            scanForMissing: scanPageForMissingArtwork,
            batch: BATCH
        };
    })();

})();
