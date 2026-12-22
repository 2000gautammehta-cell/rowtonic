# Contributing to RowTonic

Start with a small example that shows what went wrong. A report with two fictional rows and the expected result is useful even without a code change. For sensitive problems, use [SECURITY.md](SECURITY.md).

## Local setup

Use Node.js 24 and npm. Run `npm ci` once, then `npm run build` and `npm run preview`. To work with live changes, run `npx vite` after installation.

## Before a pull request

1. Keep each change focused. Explain the user-visible problem and why the proposed behaviour is safe.
2. Add a regression test that fails on the old behaviour. Use synthetic data and preserve the original input.
3. Run `npm run lint`, `npm test` and `npm run build`.
4. For changes to import, cleaning, download or navigation, run `npx playwright install chromium firefox webkit` and `npm run test:e2e`. Include any checks you could not run.

Keep file contents on the device. A user must be able to review changes before downloading, and an ambiguous value should stay open for review. See the [design decisions](guides/decisions.md) for examples.

Submit only work you have permission to share under the [MIT License](LICENSE).
