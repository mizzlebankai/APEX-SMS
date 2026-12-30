# Install Quarter Turn Spinner for React

Keep this extracted asset folder intact so relative runtime, media, and dependency paths continue to resolve.
The surrounding Example website HTML, CSS and JavaScript are not included.

Read `README.md` and `CUSTOMIZATION.md` for the asset's supported options, required host markup or content props, sizing, fallbacks, and lifecycle.

## React setup

The consuming application must already provide the host dependencies `react` and `react-dom`; they are not included here.
Import `src/styles.css` once from the application's root entry and import the lifecycle adapter from `adapters/react/QuarterTurnSpinner.js`:

```jsx
import { QuarterTurnSpinner } from "./adapters/react/QuarterTurnSpinner.js";
import options from "./quarter-turn-spinner.options.js";
import "./src/styles.css";

export function Example() { return <QuarterTurnSpinner options={options} />; }
```

Pass a new immutable `options` object when values change. React owns mount and teardown through this adapter.

## Package boundary

Read `WEBSITE-USE.md` for permission to use, modify and reuse this item and its bundled media in personal, commercial and client websites.
Bundled third-party software remains under its own license; retain the applicable notices and license files. See `THIRD_PARTY_NOTICES.md`. Declared local runtime dependencies and media remain in their original relative paths.

