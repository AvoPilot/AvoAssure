# Avo Assure: instructions for working in this repository

Read RELEASING.md. Its rules are mandatory:

- Never commit to `master`. Create `feature/<name>` or `fix/<name>` from the latest `master`, push the branch, and ask the owner to open and merge a pull request.
- Run `./run_regression.sh` before every push. All five checks must pass. Never push a branch, or suggest merging, with a failing check.
- Add a test in `t/` and a `check` line in `run_regression.sh` for every new feature.
- Tag (`vX.Y.Z`) only commits that are on `master` and that passed the checks. Pushing the tag publishes the release.
- Version 1.0.0 is the approved baseline. Do not change existing behaviour on Plan, Author, Execute or Insights unless the owner asks for it.

## Code conventions

- The app is one HTML file built by `b/build.py` from `b/base.html` plus `b/ext18.js`, `b/ext19.js`, `b/ext20.js`, `b/ext22.js`, `b/ext23.js`, `b/ext24.js`, `b/ext25.js`, `b/ext26.js`, `b/ext20.css`, `b/ext24.css`, `b/ext25.css` and `b/ext26.css`.
  - `b/rsat2avo/` is the migration engine copied from the rsat2avo repository; `build.py` bundles it for the browser. Change rules in rsat2avo first, then copy them here.
  - Later function declarations override earlier ones.
  - To wrap an existing function, rename the original in `build.py` (for example `foo` → `fooBase`). Never use `const fooBase=foo`, because hoisting makes it recurse.
- New CSS classes must carry a unique prefix (Execute uses `x…`, the dashboard uses `d…`). A collision with a base class once broke the Record dialog in Author.
- Secrets (passwords, tokens, SMTP) are held in memory only. Never write them to saved state or files. Workers receive them through environment variables.
- Don't reproduce third-party logos. Use generic icons or monograms.
