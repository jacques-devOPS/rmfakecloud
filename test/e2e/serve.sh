#!/bin/sh
# Starts rmfakecloud with a throwaway data folder and test users: "e2e", and one per
# browser so browsers running at the same time never share a library.
set -e
BIN=${RMFAKECLOUD_BIN:-../../rmfakecloud}
DATADIR=$(mktemp -d)
export DATADIR JWT_SECRET_KEY=e2e PORT=3000
for u in e2e e2e_chromium e2e_firefox e2e_webkit; do
  "$BIN" setuser -u "$u" -p e2e-password -a
done
exec "$BIN"
