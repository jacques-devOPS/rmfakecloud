#!/bin/sh
# Starts rmfakecloud with a throwaway data folder and one test user.
set -e
BIN=${RMFAKECLOUD_BIN:-../../rmfakecloud}
DATADIR=$(mktemp -d)
export DATADIR JWT_SECRET_KEY=e2e PORT=3000
"$BIN" setuser -u e2e -p e2e-password -a
exec "$BIN"
