# Local processing measurements

One synthetic v0.1.1 run on Linux with Node 24.24.0. Each table has unique six-digit text IDs, one City needing an outer-space trim every 100 rows and short repeated text. Times are milliseconds, rounded to whole numbers. File creation is excluded. Reproduce with `npm run measure`.

| Format | Data rows × columns | Input bytes | Open | Check | Fix and recheck | Save copy | Report | Undo |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| CSV | 1,000 × 10 | 45,101 | 11 | 3 | 7 | 11 | 14 | 2 |
| CSV | 10,000 × 25 | 1,050,504 | 58 | 21 | 17 | 82 | 7 | 13 |
| CSV | 50,000 × 20 | 4,251,659 | 236 | 82 | 89 | 227 | 21 | 65 |
| XLSX | 1,000 × 10 | 101,281 | 97 | 1 | 8 | 35 | 3 | 1 |
| XLSX | 10,000 × 25 | 1,685,816 | 1187 | 18 | 16 | 888 | 5 | 10 |
| XLSX | 50,000 × 20 | 7,311,050 | 6276 | 76 | 139 | 3801 | 79 | 126 |

Each test checks the finding count, a move from 99 to 100, nonempty outputs and an undo back to 99. The report hides raw values. These numbers exclude browser rendering, worker startup and disk writes. Workbook compression, string length, device memory and the number of issues can all affect results.

Before launch, repeat in desktop and mobile browsers. Measure peak memory, cancellation and responsiveness with sparse workbooks, long fields and many failures. Include keyboard-only testing, user trials, offline operation and permission checks on the final host.
