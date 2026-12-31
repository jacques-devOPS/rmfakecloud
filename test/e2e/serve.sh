#!/bin/sh
# Starts rmfakecloud with a throwaway data folder and test users: "e2e", and one per
# browser and spec file (e2e_<browser>_<file>) so tests running at the same time never
# share a library. All are admins, but e2e_<browser>_<file>_user, one per browser for the
# files that need someone who is not (login(page, { admin: false })).
set -e
BIN=${RMFAKECLOUD_BIN:-../../rmfakecloud}
DATADIR=$(mktemp -d)
export DATADIR JWT_SECRET_KEY=e2e PORT=3000
USERS=e2e
for b in chromium chromium_bars firefox webkit phone_chromium phone_webkit; do
  for f in library dnd order back layout viewer focus textselect position ui_lab pages app_layout thumbs screenshare; do USERS="$USERS e2e_${b}_${f}"; done
done
for u in $USERS; do
  "$BIN" setuser -u "$u" -p e2e-password -a
done
for b in chromium firefox webkit phone_chromium phone_webkit; do
  for f in ui_lab; do "$BIN" setuser -u "e2e_${b}_${f}_user" -p e2e-password; done
done
exec "$BIN"
