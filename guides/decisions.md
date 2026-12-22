# How RowTonic works

The initial public commit shipped a working beta in one snapshot. This guide explains the decisions behind that version and the changes that followed. The original commit remains intact.

## Keep a spreadsheet in the current tab

The interface reads a selected file and transfers its bytes to a worker. Parsing, validation and exports take place there. Only the current session and request can update the screen. This also lets users cancel work without waiting for a large file to finish. Closing the tab discards the session.

## Suggest types without changing the header

Column names provide clues even when values are ambiguous. For example, a numeric customer identifier might look like an amount. The matcher splits camelCase, PascalCase, underscores and hyphens before applying the rules. The original header is kept for preview and export. The first ID becomes the initial duplicate key. Users can change that choice before scanning.

## Make uncertainty visible

A safe batch can trim outer spaces and reformat unambiguous dates. If an edit could create a duplicate, RowTonic asks for review. Two different people can share an ID, so deleting a row always requires a decision. The score counts passing rows once each and says nothing about whether an email address can receive mail.

## Keep local validation available offline

The processing worker is bundled with the app so a cancelled session can restart without a network request. It carries the full phone validation rules. The country selector only needs the list of region codes, which the build derives from the same library. This removes a second copy of phone metadata while keeping the same validation and region coverage.

## Export a separate table

An exported copy contains values from the selected sheet. Rebuilding a workbook with its formulas, formatting and other sheets could imply that every reference was preserved. RowTonic keeps the source untouched and makes the export boundary explicit.

## Publish the build that passed the checks

The launch snapshot included a generated site in `docs/`. Committing a second copy of each asset made it easy for the live site to fall behind the source. The deployment job now publishes the build from the same run as the browser tests. Pull requests can run checks but cannot deploy. To undo a release, revert the source change on `main` and let the checks run again.
