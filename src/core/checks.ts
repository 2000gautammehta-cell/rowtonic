import isEmail from "validator/es/lib/isEmail";
import parsePhone, { type CountryCode } from "libphonenumber-js/max";
import {
  fail,
  limits,
  rules,
  type Counts,
  type Finding,
  type Kind,
  type Settings,
  type Table,
  type RecordRow,
} from "../contracts/types";
export function infer(t: Table): Settings {
  const types: Kind[] = t.meta.cols.map((c, i) => {
    // Only tokenize the lookup string. Preview and export keep the original headers.
    const name = c
      .replace(/[_-]/g, " ")
      .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
      .replace(/([A-Z])([A-Z][a-z])/g, "$1 $2");
    if (
      /\b(id|code|sku|pin|zip|iban|passport|postal|account|postcode|serial|reference)\b/i.test(
        name,
      )
    )
      return "ID";
    if (/e\s?mail/i.test(name)) return "Email";
    if (/\b(phone|tel|mobile|telephone|whatsapp|cell)\b/i.test(name))
      return "Phone";
    if (/\b(date|birthday|dob)\b/i.test(name)) return "Date";
    if (/\bname\b/i.test(name)) return "Name";
    if (/\b(note|notes|description|comment|address|comments)\b/i.test(name))
      return "Notes";
    const vals = t.rows
      .slice(0, 100)
      .map((r) => r.values[i])
      .filter(Boolean);
    if (vals.length && vals.every((v) => /^[^@\s]+@[^@\s]+$/.test(v)))
      return "Email";
    if (vals.length && vals.every((v) => /^\d{4}-\d\d-\d\d$/.test(v)))
      return "Date";
    if (vals.some((v) => /^0\d+/.test(v))) return "ID";
    if (vals.length && vals.every((v) => /^-?\d+(\.\d+)?$/.test(v)))
      return "Number";
    return "Text";
  });
  const first = types.indexOf("ID");
  return {
    types,
    keys: first < 0 ? [] : [first],
    order: t.meta.sample ? "dmy" : "auto",
    country: "",
    output: "iso",
    required: types.map((k) => ["Name", "ID", "Email"].includes(k)),
    trim: types.map((k) => ["Text", "Name", "Email"].includes(k)),
    enabled: {
      space: true,
      blank: true,
      phone: true,
      date: true,
      mail: true,
      copy: true,
    },
  };
}
export function dateText(s: string, settings: Settings) {
  const iso = s.match(/^(\d{4})-(\d\d)-(\d\d)$/);
  const m = s.match(/^(\d{1,2})([\/.-])(\d{1,2})\2(\d{4})$/);
  if (!iso && !m) return;
  let [y, month, d] = iso ? iso.slice(1).map(Number) : [+m![4], +m![3], +m![1]];
  if (m && settings.order === "auto" && d <= 12 && month <= 12 && d !== month)
    return;
  if (
    m &&
    (settings.order === "mdy" || (settings.order === "auto" && month > 12))
  )
    [month, d] = [d, month];
  if (
    y < 1 ||
    month < 1 ||
    month > 12 ||
    d < 1 ||
    d >
      [
        31,
        y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 29 : 28,
        31,
        30,
        31,
        30,
        31,
        31,
        30,
        31,
        30,
        31,
      ][month - 1]
  )
    return;
  const [Y, M, D] = [
    String(y).padStart(4, "0"),
    String(month).padStart(2, "0"),
    String(d).padStart(2, "0"),
  ];
  return settings.output === "iso"
    ? Y + "-" + M + "-" + D
    : settings.output === "dmy"
      ? D + "/" + M + "/" + Y
      : M + "/" + D + "/" + Y;
}
export function tuple(v: string[], keys: number[]) {
  if (keys.length && keys.some((i) => !v[i].trim())) return;
  return JSON.stringify(keys.length ? keys.map((i) => v[i]) : v);
}
export function scan(
  t: Table,
  rows: RecordRow[],
  s: Settings,
  skips: Set<string>,
  normalized = new Set<string>(),
) {
  const issues: Finding[] = [],
    groups = new Map<string, number[]>(),
    duplicates: number[][] = [];
  let optionalBlanks = 0,
    incompleteKeys = 0;
  const enabled = s.enabled;
  const applicable =
    enabled.copy ||
    (enabled.blank && s.required.some(Boolean)) ||
    (enabled.space && s.trim.some(Boolean)) ||
    (enabled.mail && s.types.includes("Email")) ||
    (enabled.date && s.types.includes("Date")) ||
    (enabled.phone && s.types.includes("Phone"));
  const add = (
    r: RecordRow,
    col: number,
    rule: Finding["rule"],
    why: string,
    proposed?: string,
    auto = false,
    group?: number,
  ) => {
    if (issues.length >= limits.issues)
      fail(
        "More than 60,000 findings. Split the table or select fewer checks. No partial scan was applied.",
      );
    const id = [r.id, col, rule].join("-");
    const old = col === -1 ? "Row " + r.id : r.values[col];
    issues.push({
      id,
      row: r.id,
      col,
      rule,
      old,
      why,
      proposed,
      safe: auto,
      group,
      skipped: skips.has(id),
    });
  };
  const byId = new Map<number, RecordRow>();
  for (const r of rows) {
    byId.set(r.id, r);
    if (enabled.copy) {
      const k = tuple(r.values, s.keys);
      if (k === undefined) incompleteKeys++;
      else {
        let group = groups.get(k);
        if (!group) groups.set(k, (group = []));
        group.push(r.id);
      }
    }
    r.values.forEach((v, i) => {
      const type = s.types[i],
        clean = v.trim();
      if (!clean) {
        if (enabled.blank && s.required[i])
          add(r, i, "blank", "Required field is empty.");
        else if (!s.required[i]) optionalBlanks++;
        return;
      }
      if (
        enabled.space &&
        s.trim[i] &&
        ["Text", "Email", "Name"].includes(type) &&
        v !== clean
      ) {
        const to = v.replace(/^ +| +$/g, "");
        if (to !== clean)
          add(
            r,
            i,
            "space",
            "Check tabs, line breaks or unusual spacing manually.",
          );
        else add(r, i, "space", "Trim spaces at the edges.", to, true);
      }
      if (
        enabled.mail &&
        type === "Email" &&
        !isEmail(clean, { allow_utf8_local_part: true })
      )
        add(
          r,
          i,
          "mail",
          "Check the address format. Delivery hasn’t been tested.",
        );
      if (enabled.date && type === "Date") {
        const to = normalized.has(r.id + ":" + i) ? v : dateText(v, s);
        const cell = t.typed.get(r.id + ":" + i);
        const warning =
          cell?.warning &&
          t.rows[r.id - t.meta.options.header - 1]?.values[i] === v
            ? cell.warning
            : undefined;
        if (warning) add(r, i, "date", warning);
        else if (!to)
          add(
            r,
            i,
            "date",
            "Check the calendar date, date order or time component.",
          );
        else if (to !== v)
          add(r, i, "date", "Use the confirmed date format.", to, true);
      }
      if (enabled.phone && type === "Phone") {
        if (!clean.startsWith("+") && !s.country) {
          add(
            r,
            i,
            "phone",
            "Select a country or include an international prefix.",
          );
          return;
        }
        const phone = parsePhone(clean, {
          defaultCountry: (s.country as CountryCode) || undefined,
          extract: false,
        });
        if (!phone?.isValid() || phone.ext)
          add(
            r,
            i,
            "phone",
            phone?.ext
              ? "Keep the extension separate."
              : "Check the phone number and country code.",
          );
        else if (phone.number !== v)
          add(r, i, "phone", "Confirm the international format.", phone.number);
      }
    });
  }
  for (const ids of groups.values())
    if (ids.length > 1) {
      const group = duplicates.push(ids) - 1;
      for (const id of ids)
        add(
          byId.get(id)!,
          s.keys.length === 1 ? s.keys[0] : -1,
          "copy",
          "Matches " +
            (ids.length - 1) +
            " other " +
            (ids.length === 2 ? "row." : "rows."),
          undefined,
          false,
          group,
        );
    }
  // Check final keys and original keys. A subset of the preview must also be safe.
  if (enabled.copy) {
    const proposed = new Map<number, string[]>(),
      collision = new Set<number>(),
      used = new Map<string, number>();
    for (const x of issues)
      if (x.safe && (!s.keys.length || s.keys.includes(x.col))) {
        let v = proposed.get(x.row);
        if (!v) proposed.set(x.row, (v = byId.get(x.row)!.values.slice()));
        v[x.col] = x.proposed!;
        const single = byId.get(x.row)!.values.slice();
        single[x.col] = x.proposed!;
        if (groups.has(tuple(single, s.keys) ?? "")) collision.add(x.row);
      }
    for (const [id, v] of proposed) {
      const k = tuple(v, s.keys);
      if (!k) continue;
      const earlier = used.get(k);
      if (earlier !== undefined || groups.has(k)) {
        collision.add(id);
        if (earlier !== undefined) collision.add(earlier);
      }
      used.set(k, id);
    }
    for (const x of issues)
      if (
        x.safe &&
        collision.has(x.row) &&
        (!s.keys.length || s.keys.includes(x.col))
      ) {
        x.safe = false;
        x.why = "Could create a duplicate. Check the matching fields.";
      }
  }
  const byRule = Object.fromEntries(
    rules.map((k) => [k, { n: 0, safe: 0 }]),
  ) as Counts["byRule"];
  let safe = 0,
    skipped = 0;
  const bad = new Set<number>(),
    manual = new Set<number>();
  for (const x of issues) {
    byRule[x.rule].n++;
    bad.add(x.row);
    if (x.safe && !x.skipped) {
      byRule[x.rule].safe++;
      safe++;
    } else manual.add(x.row);
    if (x.skipped) skipped++;
  }
  const passed = rows.length - bad.size;
  const stats: Counts = {
    optionalBlanks,
    incompleteKeys,
    total: issues.length,
    safe,
    review: issues.length - safe - skipped,
    skipped,
    byRule,
    passed,
    affected: bad.size,
    manualRows: manual.size,
    rows: rows.length,
    score:
      applicable && rows.length
        ? Math.round((passed * 100) / rows.length)
        : null,
  };
  return { stats, issues, duplicates };
}
