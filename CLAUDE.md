# CLAUDE.md

Read `docs/START-HERE.md` first, every session. It is the guide for every agent:
scope, branches, rules, working with the maintainer, build, tests, deployment.
If this file and START-HERE disagree, START-HERE wins; fix this file.

Reminders, because they were missed before:

- Base branch `rebuild`. `main` is reference only.
- Design approved before code. Never merge unless asked.
- Independent review posted on every pull request, each finding answered.
- Keep `docs/protocol.md`, `docs/architecture.md` and `docs/web-api.md` true in the same pull request.
- No hostnames, IP addresses, domains, names, emails or document titles anywhere.
- Features that need an SSH connection to the tablet are out of scope.
- Sister project rM Manager (a desktop manager that talks to the tablet directly over SSH or USB) is
  separate code. Protocol and file-format findings are shared: they go in `docs/protocol.md` with
  their marks, so either project can use them.
