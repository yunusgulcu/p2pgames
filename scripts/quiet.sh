#!/bin/sh
# Runs a command as macOS's "utility" work, everything it starts too: what
# else the computer's doing (a video playing) goes first. Not a lower `nice`,
# which leaves a video as jerky, nor "background", too slow for the e2e's
# timing. Elsewhere (CI) it just runs it.
command -v taskpolicy >/dev/null && exec taskpolicy -c utility "$@"
exec "$@"
