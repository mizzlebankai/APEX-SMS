# Quarter Turn Spinner

Four separated quarter rings take turns sliding to the next radius. The bright outer stroke leads and the inset strokes follow in a staggered rotation.

## Install

Load `src/styles.css` and give the indicator a host element such as `<div id="loading" aria-label="Loading results"></div>`. The artwork has a transparent background and fits its container.

```js
import { mountQuarterTurnSpinner } from './src/quarter-turn-spinner.js';
const indicator = mountQuarterTurnSpinner(document.querySelector('#loading'));
await indicator.ready;
// Pause and resume the current pose if your application needs to.
indicator.pause();
indicator.play();
// When the host unmounts:
indicator.destroy();
```

## React and Next.js

Import the client component from `adapters/react/QuarterTurnSpinner.js` and the stylesheet in your application. Pass `options` for declarative updates. Its ref exposes `setProgress`, `getState`, `pause`, `play`, `togglePause`. The adapter cleans up on unmount.

Reduced motion uses a still pose. Forced colors and unavailable canvas use a native progress or text fallback. The accessible progressbar leaves the value open in activity mode and exposes completion when a percentage is selected.

## Percentage and status text

Set `readout` to `off`, `loading`, `up` or `down`. Supply actual completion with `indicator.setProgress(30)`; the ascending readout shows 30% and the descending readout shows 70%. The accessible value tracks completed work and describes the remaining percentage in countdown mode. The optional editor replay is excluded from the installed runtime.
