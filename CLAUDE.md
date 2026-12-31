# CLAUDE.md

Read `docs/START-HERE.md` first, every session. It is the guide for every agent:
scope, branches, rules, working with the maintainer, build, tests, deployment.
If this file and START-HERE disagree, START-HERE wins; fix this file.

Reminders, because they were missed before (details in START-HERE):

- Base branch `rebuild`. `main` is reference only.
- Design approved before code. An answer to one question is not an approval of the design.
  Never merge unless asked.
- Independent review by an agent that did not write the change, posted on the pull request
  before the maintainer reviews; each finding answered.
- Pull requests that follow one another are reviewed together in one run (details in
  START-HERE rule 3). The brief is full; no pull request skips the review.
- The lab first: look and layout are designed and built in the UI lab, then drawn by the app
  through the shared code; never the app first (START-HERE rule 9).
- Keep the docs true in the same pull request: `docs/protocol.md` for a protocol, endpoint or
  file-format change, `docs/architecture.md` for a module read or changed, `docs/web-api.md`
  for a web route; the START-HERE status when a plan step is finished.
- Record every finding, in the doc it belongs to or as an issue, and say where.
- Every issue or pull request number gets a few words and a link.
- Deploy requests: a copyable `bash` block and the expected version.
- No hostnames, IP addresses, domains, names, emails or document titles anywhere.
- Only features that work through the cloud; anything that needs an SSH connection to the
  tablet is out of scope for now.
- Findings shared with the separate desktop manager app: see START-HERE, "What this is".
