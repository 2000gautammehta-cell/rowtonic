import { infer, scan } from "./checks";
import {
  labels,
  limits,
  fail,
  type Table,
  type ViewState,
  type Snapshot,
  type Settings,
  type Counts,
  type Finding,
  type Change,
  type Command,
} from "../contracts/types";

type Batch = {
  changes: Change[];
  skip?: string;
  normalized: string[];
  forgot: string[];
  cost: number;
};
export class Session {
  settings: Settings;
  original?: Counts;
  current?: ReturnType<typeof scan>;
  revision = 0;
  view: ViewState = { screen: 1, page: 0, filter: "all" };
  private readonly skipped = new Set<string>();
  private readonly normalized = new Set<string>();
  private readonly edits = new Map<number, Map<number, string>>();
  private readonly removed = new Set<number>();
  private readonly batches: Batch[] = [];
  private historyCost = 0;
  private editCount = 0;
  constructor(readonly table: Table) {
    this.settings = infer(table);
  }
  get rows() {
    return this.table.rows
      .filter((r) => !this.removed.has(r.id))
      .map((r) => {
        const edits = this.edits.get(r.id);
        if (!edits?.size) return r;
        const values = r.values.slice();
        edits.forEach((v, i) => (values[i] = v));
        return { id: r.id, values };
      });
  }
  get log() {
    return this.batches.flatMap((b) => b.changes);
  }
  get safe() {
    return this.current!.issues.filter((f) => f.safe && !f.skipped);
  }
  private clear() {
    this.skipped.clear();
    this.normalized.clear();
    this.edits.clear();
    this.removed.clear();
    this.batches.length = 0;
    this.historyCost = this.editCount = 0;
  }
  private find(id: string) {
    return (
      this.current?.issues.find((f) => f.id === id) ??
      fail("These results have changed. Review the latest scan.")
    );
  }
  private write(batch: Batch, reverse: boolean) {
    if (batch.skip) {
      if (this.skipped.has(batch.skip)) this.skipped.delete(batch.skip);
      else this.skipped.add(batch.skip);
    }
    for (const id of batch.forgot) {
      if (reverse) this.skipped.add(id);
      else this.skipped.delete(id);
    }
    for (const id of batch.normalized) {
      if (reverse) this.normalized.delete(id);
      else this.normalized.add(id);
    }
    for (const c of batch.changes) {
      if (c.removed) {
        if (reverse) this.removed.delete(c.row);
        else this.removed.add(c.row);
        continue;
      }
      const value = reverse ? c.before : c.after;
      let map = this.edits.get(c.row);
      if (!map) this.edits.set(c.row, (map = new Map()));
      if (
        this.table.rows[c.row - this.table.meta.options.header - 1].values[
          c.col
        ] === value
      )
        map.delete(c.col);
      else map.set(c.col, value);
    }
  }
  private transact(
    items: Finding[],
    action: "apply" | "batch" | "remove" | "edit" | "skip" | "undo",
    input?: string,
  ) {
    const undo = action === "undo";
    const batch: Batch = undo
      ? (this.batches.at(-1) ?? fail("There is nothing to undo."))
      : { changes: [], normalized: [], forgot: [], cost: 0 };
    if (action === "skip") batch.skip = items[0].id;
    else if (!undo) {
      if (!items.length) fail("There are no more safe fixes.");
      for (const issue of items) {
        if (issue.skipped) batch.forgot.push(issue.id);
        const removing = action === "remove";
        if (removing && issue.rule !== "copy")
          fail("Only a confirmed duplicate can be removed.");
        const value = removing
          ? "Removed"
          : action === "edit"
            ? input
            : issue.proposed;
        if (
          value === undefined ||
          value === issue.old ||
          (!removing && issue.col < 0)
        )
          fail("Choose a different value.");
        if (
          value.length > limits.field ||
          /[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(value)
        )
          fail("Use valid spreadsheet text up to 32,767 characters.");
        if (issue.rule === "date" && issue.proposed === value)
          batch.normalized.push(issue.row + ":" + issue.col);
        const before = removing ? "Original row " + issue.row : issue.old;
        batch.changes.push({
          row: issue.row,
          col: removing ? -1 : issue.col,
          before,
          after: value,
          reason: labels[issue.rule],
          removed: removing,
        });
        batch.cost += (before.length + value.length) * 2 + 100;
      }
    }
    if (
      !undo &&
      (this.editCount + batch.changes.length > limits.undo ||
        this.batches.length >= 5000 ||
        this.historyCost + batch.cost > limits.historyBytes)
    )
      fail(
        "Undo history is full. Download this copy before making more edits.",
      );
    this.write(batch, undo);
    try {
      const next = scan(
        this.table,
        this.rows,
        this.settings,
        this.skipped,
        this.normalized,
      );
      if (action === "batch" || (action === "apply" && items[0]?.safe)) {
        const originalDuplicates = new Set(
          this.current!.issues.filter((f) => f.rule === "copy").map(
            (f) => f.row,
          ),
        );
        if (
          next.issues.some(
            (f) => f.rule === "copy" && !originalDuplicates.has(f.row),
          )
        )
          fail(
            "These changes create a duplicate. Review the matching fields first.",
          );
      }
      this.current = next;
    } catch (e) {
      this.write(batch, !undo);
      throw e;
    }
    if (undo) this.batches.pop();
    else this.batches.push(batch);
    this.historyCost += batch.cost * (undo ? -1 : 1);
    this.editCount += batch.changes.length * (undo ? -1 : 1);
  }
  run(cmd: Exclude<Command, { op: "open" | "export" }>) {
    const changed = cmd.op !== "navigate";
    switch (cmd.op) {
      case "scan": {
        const result = scan(
          this.table,
          this.table.rows,
          cmd.settings,
          new Set(),
        );
        if (result.stats.score === null)
          fail("Select a check that applies to your column types.");
        this.clear();
        this.settings = cmd.settings;
        this.current = result;
        this.original = result.stats;
        this.view = { screen: 2, filter: "all", page: 0 };
        break;
      }
      case "settings":
        this.clear();
        this.original = undefined;
        this.current = undefined;
        this.view = { screen: 1, page: 0, filter: "all" };
        break;
      case "navigate":
        this.view = cmd.view;
        break;
      case "reset":
        this.clear();
        this.current = scan(
          this.table,
          this.table.rows,
          this.settings,
          this.skipped,
        );
        this.view = { screen: 3, page: 0, filter: "all" };
        break;
      case "preview":
        return {
          list: this.safe.slice(
            cmd.page * limits.page,
            (cmd.page + 1) * limits.page,
          ),
          page: cmd.page,
          total: this.safe.length,
        };
      case "compare": {
        const issue = this.find(cmd.id);
        const ids = this.current!.duplicates[issue.group!];
        const selection = new Set([
          issue.row,
          ...ids
            .filter((x) => x !== issue.row)
            .slice(cmd.page * 4, cmd.page * 4 + 4),
        ]);
        return {
          matches: this.rows.filter((r) => selection.has(r.id)),
          page: cmd.page,
          total: ids.length,
        };
      }
      case "batch":
        this.transact(this.safe, "batch");
        this.view = { screen: 3, page: 0, filter: "all" };
        break;
      case "undo":
        this.transact([], "undo");
        break;
      default:
        this.transact(
          [this.find(cmd.id)],
          cmd.op,
          cmd.op === "edit" ? cmd.value : undefined,
        );
    }
    if (changed) this.revision++;
    return { snapshot: this.snapshot() };
  }
  snapshot(): Snapshot {
    const { screen, filter } = this.view;
    const data = screen === 1 ? this.table.rows : [];
    const issues =
      screen === 3
        ? this.current!.issues.filter(
            (x) =>
              filter === "all" ||
              (typeof filter === "number" && x.row === filter) ||
              (filter === "safe"
                ? x.safe && !x.skipped
                : filter === "review"
                  ? !x.safe && !x.skipped
                  : filter === "skipped"
                    ? x.skipped
                    : filter === x.rule),
          )
        : [];
    const history = screen === 4 ? this.log : [];
    const shown = data.length + issues.length + history.length;
    this.view = {
      ...this.view,
      page: Math.min(
        this.view.page,
        Math.max(0, Math.ceil(shown / limits.page) - 1),
      ),
    };
    const start = this.view.page * limits.page;
    const chunk = <T>(v: T[]) => v.slice(start, start + limits.page);
    const notes: Record<string, string> = {};
    if (this.table.annotations.size)
      for (const row of chunk(data))
        row.values.forEach((_, i) => {
          const key = row.id + ":" + i;
          const label = this.table.annotations.get(key);
          if (label) notes[key] = label;
        });
    return {
      notes,
      view: this.view,
      revision: this.revision,
      meta: this.table.meta,
      settings: this.settings,
      data: chunk(data),
      issues: chunk(issues),
      history: chunk(history),
      shown,
      original: this.original,
      current: this.current?.stats,
      undo: this.batches.length > 0,
      changed: this.editCount,
    };
  }
}
