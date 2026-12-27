# Letter navigation

Copy this folder into a project, load `letter-nav.css` and initialize once from a module after the body exists.

```js
import { initLetterNav } from './letter-nav/letter-nav.js';

initLetterNav({
    targets: 'nav a, article [tabindex]',
    shortcuts: { h: () => document.querySelector('#home') }
});
```

Command + Shift + X toggles the mode. Letters match the first English letter, skipping leading numbers and punctuation. Digits still match a leading digit, so both 2 and E reach “2. Example”. Targets must already be focusable. Shift reverses letter cycling. Inputs, editable text, dialogs and modified commands keep their normal behavior.

- Set `frames` to a selector for same-origin iframes. Load the stylesheet in those documents as well. Frames bind on load. To bind earlier, call `window.frameElement.dispatchEvent(new Event('letter-nav-ready'))` during frame initialization.
- Use `data-letter-nav-surface` on opaque panels to give them the mode background.
- `numbers(event, digit, matches)` can supply positional targets before text matches. Return `null` to leave a digit to the page's native shortcut handler.
- `passThrough(event)` can reserve additional application shortcuts.

The playlist configures these options in [playlist-letter-nav.js](../nav/playlist-letter-nav.js).
