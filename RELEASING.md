# How Avo Assure changes are made and released

Version 1.0.0 is the approved baseline. Every later change follows these rules, so that a working version is always available to go back to.

## The rules

1. **Nothing is committed straight to `master`.** Each add-on gets its own branch, named `feature/<short-name>` (for example `feature/backup-restore`). Fixes use `fix/<short-name>`.
2. **A branch is merged only through a pull request, and only when the "Five regression checks" pass.** GitHub runs the checks on every pull request. A red check means the change is not merged.
3. **A version is tagged only on `master`, after the merge.** Tags follow `vMAJOR.MINOR.PATCH`:
   - new add-on → minor (`v1.1.0`, `v1.2.0`)
   - fix to an existing feature → patch (`v1.1.1`)
4. **Tagging publishes the release.** Pushing a tag runs the five checks again, then builds and attaches to a GitHub Release:
   - `AvoAssure-vX.Y.Z.zip` (the app, ready to unzip and run)
   - `AvoAssure-vX.Y.Z-source.zip`
   - `SHA256SUMS-vX.Y.Z.txt`

   If the checks fail, no release is published.
5. **Every add-on brings its own check.** A new feature adds a test in `t/` and a line in `run_regression.sh`, so the safety net grows with the app.

## The five checks (`run_regression.sh`)

| # | Check | What it proves |
|---|---|---|
| 1 | Plan to Author (Infor M3) | A manual test document converts into the correct automated steps and test data |
| 2 | Every screen, pAIlot build | All screens and the Record dialog open with no errors |
| 3 | Every screen, Avo Assure build | The same for the branded build |
| 4 | Execute end to end | Folders, lists, preflight and a real run against the D365 mock, then the report |
| 5 | Insights dashboard | Dashboard widgets and prompt-built widgets render with no errors |
| – | RSAT migration import | A package made by rsat2avo imports through Author › Import JSON (preview, ready-only option), derived test cases become data rows, outputs link up, re-importing doesn't copy, one execution list per suite, and the pilot suite runs green on the D365 test page |
| – | Migrate workspace | Next to Knowledge Hub: the tool list, RSAT from an uploaded zip and from Azure DevOps (stand-in, through the live recorder; wrong token refused, token never saved), plain-language findings, ready-only import, an in-app pilot run on the D365 test page compared with RSAT's results from Azure DevOps and from a CSV, and the report downloads |

Run them locally with `npm install`, `npx playwright install chromium`, then `./run_regression.sh`.

## Going back to an earlier version

- **Easiest:** open the repository's **Releases** page and download `AvoAssure-v1.0.0.zip` (or any other version). Unzip it into its own folder and run `Start Avo Assure.bat` as before.
- **From Git:** `git checkout v1.0.0`.

Project data lives in the browser, not in the app files. Back up your projects before trying a new version.

## Building

```
python3 b/build.py        # base.html + ext18/19/20 → b/pailot.html
python3 avo/make_avo.py   # pAIlot → Avo Assure branding → avo/avo-assure.html
```

Both scripts are deterministic: building the `v1.0.0` source gives a byte-identical `index.html` to the 1.0.0 release.
