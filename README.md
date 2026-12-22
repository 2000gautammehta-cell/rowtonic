<p align="center">
  <img src="public/mark.svg" width="62" alt="" />
</p>

<h1 align="center">RowTonic</h1>
<p align="center"><strong>Check trade-show leads before importing them into your CRM.</strong></p>

<p align="center">
  <a href="https://2000gautammehta-cell.github.io/rowtonic/"><strong>Open RowTonic</strong></a>
  · <a href="https://2000gautammehta-cell.github.io/rowtonic/demo/">Watch the CSV demo</a>
  · <a href="#privacy-and-file-handling">Privacy</a>
  · <a href="https://github.com/2000gautammehta-cell/rowtonic/issues/new">Report an issue</a>
</p>

RowTonic helps sales teams clean a badge scanner export before a CRM import. Spot repeated scans, missing contact names and malformed emails. Compare duplicates side by side and save a new Excel or CSV file. Your original stays on your device.

**Free and open source · Public beta**

No sign-up, spreadsheet upload or API key. The same checks work on other CSV and Excel tables.

## From ten badge scans to nine leads

[![RowTonic results for the fictional lead list. The score rises from 30 to 78 with two issues still open.](https://2000gautammehta-cell.github.io/rowtonic/demo/results.png)](https://2000gautammehta-cell.github.io/rowtonic/demo/)

**[Watch the recording and view all six screenshots](https://2000gautammehta-cell.github.io/rowtonic/demo/)** · [Source CSV](demo/trade-show-leads.csv) · [Excel copy](https://2000gautammehta-cell.github.io/rowtonic/demo/leads-clean.xlsx) · [Redacted report](https://2000gautammehta-cell.github.io/rowtonic/demo/quality-report.xlsx)

This automated Chromium walkthrough opens a separate CSV with fictional leads and runs offline after the page loads. It trims two fields, standardises one date and removes one exact duplicate after comparison. A missing name and an invalid email remain flagged. The recording script checks every exported cell and verifies the report before publication.

| Scan | Compare |
| --- | --- |
| [![Seven rows need attention](https://2000gautammehta-cell.github.io/rowtonic/demo/quality.png)](https://2000gautammehta-cell.github.io/rowtonic/demo/quality.png) | [![Rows 4 and 9 match in all fields](https://2000gautammehta-cell.github.io/rowtonic/demo/duplicate.png)](https://2000gautammehta-cell.github.io/rowtonic/demo/duplicate.png) |

**Tried it on your own file?** [Share what happened](https://github.com/2000gautammehta-cell/rowtonic/issues/new?template=file-trial.yml). Please keep actual files and contact details private.

### Try it in a minute

1. [Open RowTonic](https://2000gautammehta-cell.github.io/rowtonic/) and choose **Try a sample**.
2. Select **Check data**. The 30 fictional registrations have nine issues across nine rows.
3. Select **Preview 5 safe fixes**. Compare the original spaces and date formats, then apply the batch.
4. The score rises from **70 to 87**. Two potential duplicates, one blank name and one malformed email remain for review.
5. Choose **View results** to download a copy and a report. **Undo last action** reverses the batch.

## What gets checked

| Check | How RowTonic handles it |
| --- | --- |
| Duplicates | Compare entire rows or selected columns. Review matching records before removing a row. |
| Missing values | Choose required fields. Optional blanks are reported separately. |
| Email and phone | Check syntax and review international phone formatting using a selected country. Delivery and ownership are unverified. |
| Dates and spacing | Preview clear date conversions and trim outer spaces in selected text columns. Ambiguous dates stay open for review. |
| Import settings | Adjust the worksheet, header row, column types, text encoding and CSV separator. Mark identifiers as ID to keep leading zeros. |

**Quality score** is the percentage of rows passing every selected check, rounded to a whole number. A row with several problems counts once. All rows in a duplicate group are flagged. Skipping an issue leaves it unresolved.

## Privacy and file handling

The app reads your file in the current tab. A local worker performs the checks and creates the downloads. RowTonic has no file-upload server, analytics or account system. GitHub Pages receives ordinary requests for the site and its static assets.

- After the page loads, cleaning works offline in that tab. A fresh visit or refresh requires a connection.
- Download before closing, refreshing or resetting. Edits and undo history are held in memory.
- Only the selected table is exported. Hidden records are included. Other worksheets, formula logic, links and workbook styling are omitted. Recalculate and save formula results in Excel before importing.
- Choose XLSX for IDs, international phone numbers and formula-like text. Spreadsheet software can reinterpret CSV values.
- The XLSX report includes **Summary**, **Issues** and **Changes**. Names and raw values are hidden by default. Check record positions and settings before sharing.

## Limits and beta status

CSV and XLSX only. The input limits are 10 MB, 50,000 data rows, 200 columns and one million data cells. Expanded workbook size, text length, issue counts and available device memory can limit a file sooner. Split large tables into smaller files if needed.

The processing engine has [synthetic benchmarks](guides/measurements.md). The beta has been tested in Chromium, Firefox, WebKit and a mobile viewport. Physical-device and first-time-user testing is still pending. Two-file comparison and similar company names are planned for later versions.

## Project structure

| Path | Purpose |
| --- | --- |
| `src/core` | Rules, scoring, edit history and undo |
| `src/io` | CSV and XLSX import, workbook checks and exports |
| `src/worker` | Browser worker and session validation |
| `src/app` and `src/ui` | React interface and review screens |
| `tests` | Unit, component and browser tests with fictional inputs |
| `public` | Static assets and third-party notices |
| `.github/workflows/ci.yml` | Checks and deployment to GitHub Pages |

Maintainer commands use Node.js 24 and npm.

```sh
npm ci
npm run lint
npm test
npm run build
npm run preview
```

Run `npm run size` for the [JavaScript breakdown](guides/bundle.md) and `npm run measure` for the processing benchmarks. For browser tests, install the Playwright engines with `npx playwright install chromium firefox webkit` and run `npm run test:e2e`.

## Reproduce the demo

After building, install Chromium with `npx playwright install chromium` and ensure FFmpeg with H.264 encoding is on your path. Run `npm run demo` to record the production UI, compare both downloads with the expected results and write the gallery under `dist/demo/`. Serve it with `npm run preview` and open `/demo/`. Only the fictional CSV in this repository is used.

## Publishing

GitHub Actions runs lint, unit tests, a production build and browser tests. Only pushes to `main` can publish the tested `dist/` artifact to GitHub Pages. Keep the Pages source set to **GitHub Actions**. For a local preview, use the build commands above.

## Contributing

Small pull requests are welcome. See the [contribution guide](CONTRIBUTING.md) for development checks and the [design decisions](guides/decisions.md) for the reasoning behind the app.

## Feedback

[Open an issue](https://github.com/2000gautammehta-cell/rowtonic/issues/new) with your browser, device, expected result and a small fictional example. **Never attach a real customer list or confidential workbook.** For sensitive reports, follow [the security policy](SECURITY.md).

## License

© 2026 Gautam Mehta. RowTonic is released under the [MIT License](LICENSE). Third-party components retain their [own licenses](public/THIRD_PARTY_NOTICES.txt), including [Inter](public/OFL.txt).
