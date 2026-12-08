# AutoSkip for Netflix & Disney+

A small Chrome extension that clicks the player buttons for you:

| Action | Netflix | Disney+ |
| --- | --- | --- |
| Skip intro | ✓ | ✓ |
| Skip recap | ✓ | ✓ |
| Skip credits → next episode | ✓ | ✓ (only the "Up next in …" card for the next episode, never recommendations after a movie) |
| Answer "Are you still watching?" | ✓ | – |

Each action and each site can be switched off in the toolbar popup, which also shows how many times it has skipped.

No tracking, no network requests, no build step. The only permission is `storage`, for the settings.

## Install

1. Download this repo (**Code → Download ZIP**, then unzip, or `git clone`).
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick the folder that contains `manifest.json`.
4. Pin the extension to the toolbar to reach its settings.

It also works in Edge, Brave and other Chromium browsers.

To update: pull or re-download, then press the reload icon on the extension's card in `chrome://extensions`.

## How it works

`content.js` checks the page every 500 ms for the known buttons and clicks the ones you have enabled, at most once every 3 seconds per action. It polls instead of observing DOM changes because Disney+ builds its player inside shadow roots, where a `MutationObserver` on the document sees nothing.

| Site | Button | Where it is |
| --- | --- | --- |
| Netflix | Skip intro | `[data-uia="player-skip-intro"]` |
| Netflix | Skip recap | `[data-uia="player-skip-recap"]`, `[data-uia="player-skip-preplay"]` |
| Netflix | Next episode | `[data-uia="next-episode-seamless-button-draining"]`, `[data-uia="next-episode-seamless-button"]` |
| Netflix | Still watching | `[data-uia="interrupt-autoplay-continue"]` |
| Disney+ | Skip intro / recap | `skip-overlay` → shadow → `skip-button` → shadow → `button` (recap if its label says "recap") |
| Disney+ | Next episode | `end-card-overlay` → shadow → `.vod-episode button.end-card-overlay__content-tile` (older players: `up-next-lite`, `up-next-lite-v1`) |

The Disney+ rows were checked against the live player in December 2026. The `.vod-episode` class marks the card as the next episode of a series. Recommendations after a movie don't carry it and are left alone.

Disney+ intro and recap use the same button. It counts as a recap if its label says "Recap". In other UI languages every skip counts as an intro, so the **Skip intro** switch controls both.

## When it stops working

Streaming sites change their player markup now and then. If a button stops being clicked:

1. Check that the extension runs on the page: in DevTools (F12) the `<html>` element should carry `data-autoskip="<version>"`. If it doesn't, the extension is off, not loaded in this Chrome profile, or its site access is limited (`chrome://extensions` → AutoSkip → Details → Site access).
2. Wait for the button to show in the player, then right-click it and choose **Inspect**.
3. Compare what you see with the table above, and update the matching `find` function in `content.js`.
4. Run the test page (below), then reload the extension.

## Test

`test/harness.html` fakes both players, including the nested shadow roots, and checks what gets clicked. Open it in Chrome, or run it headless:

```sh
chrome --headless=new --allow-file-access-from-files --virtual-time-budget=3000 --dump-dom test/harness.html
```

The `<pre id="result">` block should end in `PASS`.

## Credits

Selectors cross-checked against [Netflix-Prime-Auto-Skip](https://github.com/Dreamlinerm/Netflix-Prime-Auto-Skip), a fuller extension that covers more services.

## License

MIT
