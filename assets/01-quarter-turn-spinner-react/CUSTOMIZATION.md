# Customizing Quarter Turn Spinner

Show that work is still in progress.

Size preserves the designed silhouette. Radial offset ranges from 7 to 24. Arc weight ranges from 3 to 12.

Leading arcs defaults to `#d0e8ff`. Following arcs defaults to `#4b84cd`. Supply six-digit hex colors. Loop duration is expressed in seconds. Edits preserve the current phase.

Use `update(options)` to change individual settings on an existing instance. The editor, exported settings and framework adapter use the same defaults and limits.

## Readout

Choose Off, Loading, Count up or Count down. At 30% completion the two numeric choices show 30% complete and 70% remaining respectively. The application supplies completed work in either direction. Set the initial percentage with Progress and call `setProgress(percentComplete)` when the job reports a new value. Replay progress runs a sample transfer in the editor, then restores the saved value.
