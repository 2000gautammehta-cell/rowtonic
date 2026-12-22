# What the browser downloads

Run `npm run size` with Node 24 after `npm ci`. It runs the production build with in-memory source maps, groups generated code by package and prints the uncompressed size and gzip transfer estimate. It writes no maps to the public site.

The baseline for [9c85b4f](https://github.com/2000gautammehta-cell/rowtonic/commit/9c85b4fc74347ce7bbfe2eee57df79f8d8344c0a) is **1,133,593 bytes of JavaScript** or **372,186 bytes with gzip**. These figures exclude styles, images and fonts.

| Source | Approximate minified bytes | Share |
| --- | ---: | ---: |
| SheetJS (`xlsx`) | 491,742 | 43.4% |
| React DOM | 209,576 | 18.5% |
| Phone parsing and validation | 191,982 | 16.9% |
| ZIP processing | 132,145 | 11.7% |
| RowTonic source | 56,529 | 5.0% |
| CSV parser | 19,283 | 1.7% |
| Runtime, other modules and unmapped bytes | 32,336 | 2.9% |

The 863,170-byte processing worker is already included in the total. Attribution uses generated source-map spans and is approximate. Compression works across modules, so individual raw percentages do not predict transfer savings.

## What to investigate next

Workbook parsing and ZIP inspection account for about 55% together. Even a CSV user may need them later for Excel exports and reports. Loading them on demand could make first visits faster, but a first export after going offline could then fail. Compare time to first preview and offline export success on an ordinary phone before changing that behaviour. Preserve workbook expansion checks and strict phone validation.
