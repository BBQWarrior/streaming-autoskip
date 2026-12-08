// AutoSkip content script: polls the player for skip / next-episode buttons
// and clicks the ones enabled in the popup.
//
// Polling (not a MutationObserver) on purpose: Disney+ renders its buttons inside
// shadow roots, and mutations there never reach an observer on the document.
(() => {
  'use strict';

  const POLL_MS = 500;
  const COOLDOWN_MS = 3000; // per action, so one button is never clicked twice in a row

  // Open shadow roots via .shadowRoot, closed ones via the extension-only API.
  const shadowOf = (el) => el.shadowRoot || chrome.dom?.openOrClosedShadowRoot?.(el) || null;

  // Follow a chain of selectors, stepping into each match's shadow root when it has one.
  function queryPath(path) {
    let scope = document;
    let el = null;
    for (const selector of path) {
      el = scope.querySelector(selector);
      if (!el) return null;
      scope = shadowOf(el) || el;
    }
    return el;
  }

  // Text of a button plus its shadow host, so slotted labels are included.
  const textOf = (el) => `${el.textContent} ${el.getRootNode().host?.textContent ?? ''}`;

  const disneySkipButton = () =>
    queryPath(['skip-overlay', 'skip-button', 'button']) || document.querySelector('button.skip__button');
  const isRecap = (el) => /recap|previously/i.test(textOf(el));

  // Each rule: the setting that enables it and how to find its button.
  const SITES = [
    {
      key: 'netflix',
      host: /(^|\.)netflix\.com$/,
      rules: [
        { setting: 'skipIntro', find: () => document.querySelector('[data-uia="player-skip-intro"]') },
        {
          setting: 'skipRecap',
          find: () => document.querySelector('[data-uia="player-skip-recap"], [data-uia="player-skip-preplay"]'),
        },
        {
          setting: 'nextEpisode',
          find: () =>
            document.querySelector(
              '[data-uia="next-episode-seamless-button-draining"], [data-uia="next-episode-seamless-button"]',
            ),
        },
        { setting: 'stillWatching', find: () => document.querySelector('[data-uia="interrupt-autoplay-continue"]') },
      ],
    },
    {
      key: 'disney',
      host: /(^|\.)disneyplus\.com$/,
      rules: [
        {
          setting: 'skipRecap',
          find: () => {
            const b = disneySkipButton();
            return b && isRecap(b) ? b : null;
          },
        },
        {
          setting: 'skipIntro',
          find: () => {
            const b = disneySkipButton();
            return b && !isRecap(b) ? b : null;
          },
        },
        {
          // The "UP NEXT IN n" card at the credits is <end-card-overlay>; its container
          // is marked .vod-episode when the next title is an episode of the series, so
          // recommendations after a movie are left alone. The play tile is targeted by
          // class because the card's Close button comes first.
          // up-next-lite(-v1) are the cards of older Disney+ players.
          setting: 'nextEpisode',
          find: () =>
            queryPath(['end-card-overlay', '.vod-episode button.end-card-overlay__content-tile']) ||
            queryPath(['up-next-lite', 'button.up-next-lite-overlay__button']) ||
            queryPath(['up-next-lite-v1', 'button']),
        },
      ],
    },
  ];

  // The test harness (test/harness.html) sets this; a real page cannot, since
  // content scripts run in their own isolated world.
  const forced = globalThis.AUTOSKIP_FORCE_SITES;
  const sites = SITES.filter((s) => s.host.test(location.hostname) || forced?.includes(s.key));
  if (!sites.length) return;

  // Marker for troubleshooting: <html data-autoskip="1.0.1"> means the script runs on this page.
  document.documentElement.dataset.autoskip = chrome.runtime?.getManifest?.().version ?? 'dev';

  let settings = { ...AUTOSKIP_DEFAULTS };
  const lastClick = new Map();

  const isClickable = (el) => el.isConnected && !el.disabled && el.getClientRects().length > 0;

  // Updates run one after another, so two skips in one tick don't overwrite each other.
  let counterQueue = Promise.resolve();
  function countSkip() {
    counterQueue = counterQueue
      .then(() => chrome.storage.local.get({ skipped: 0 }))
      .then(({ skipped }) => chrome.storage.local.set({ skipped: skipped + 1 }))
      .catch(() => {}); // extension reloaded mid-update: nothing to do
  }

  function tick() {
    const now = Date.now();
    for (const site of sites) {
      if (!settings[site.key]) continue;
      for (const rule of site.rules) {
        if (!settings[rule.setting]) continue;
        const id = `${site.key}:${rule.setting}`;
        if (now - (lastClick.get(id) ?? 0) < COOLDOWN_MS) continue;
        const el = rule.find();
        if (!el || !isClickable(el)) continue;
        lastClick.set(id, now);
        el.click();
        countSkip();
      }
    }
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    for (const [key, { newValue }] of Object.entries(changes)) settings[key] = newValue;
  });

  chrome.storage.sync.get(AUTOSKIP_DEFAULTS).then((stored) => {
    settings = stored;
    setInterval(tick, POLL_MS);
  });
})();
