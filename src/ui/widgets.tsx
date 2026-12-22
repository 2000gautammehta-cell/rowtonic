import {
  useLayoutEffect,
  useRef,
  type ReactNode,
  type ButtonHTMLAttributes,
} from "react";
import { shapes } from "./icons";
import { column, type Meta } from "../contracts/types";
export const many = (n: number, noun: string) =>
  n + " " + noun + (n === 1 ? "" : noun.endsWith("x") ? "es" : "s");
export const colName = (m: Meta, i: number) =>
  i < 0 ? "Full row" : column(i) + " · " + (m.cols[i] || "Untitled");
export function Icon({ name }: { name: keyof typeof shapes }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={shapes[name]} />
    </svg>
  );
}
export function Button({
  ico,
  className = "btn",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { ico?: keyof typeof shapes }) {
  return (
    <button className={className} {...props}>
      {ico && <Icon name={ico} />}
      {children}
    </button>
  );
}
export function Notice({
  children,
  warn = false,
}: {
  children: ReactNode;
  warn?: boolean;
}) {
  return (
    <div className={"notice" + (warn ? " warn" : "")}>
      <Icon name={warn ? "info" : "shield"} />
      <span>{children}</span>
    </div>
  );
}
export function Title({
  h,
  description,
  children,
}: {
  h: string;
  description: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="title flex">
      <div>
        <h1 tabIndex={-1}>{h}</h1>
        <p>{description}</p>
      </div>
      {children}
    </div>
  );
}
export function Grid({
  heads,
  children,
  className = "",
}: {
  heads: ReactNode[];
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className="scroll" tabIndex={0}>
      <table className={className}>
        <thead>
          <tr>
            {heads.map((h, i) => (
              <th scope="col" key={i}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
export function Pager({
  page,
  n,
  size,
  onChange,
}: {
  page: number;
  n: number;
  size: number;
  onChange: (p: number) => void;
}) {
  if (!n) return null;
  return (
    <div className="foot flex">
      <span>
        {page * size + 1}–{Math.min(n, (page + 1) * size)} of {n}
      </span>
      {n > size && (
        <div className="row">
          <Button
            className="btn tiny"
            disabled={!page}
            onClick={() => onChange(page - 1)}
          >
            Previous
          </Button>
          <Button
            className="btn tiny"
            disabled={(page + 1) * size >= n}
            onClick={() => onChange(page + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
export function Value({
  value,
  after = false,
}: {
  value: string;
  after?: boolean;
}) {
  return (
    <span className={after ? "after" : "before"}>
      {value.replace(/^ +| +$/g, (x) => "·".repeat(x.length)) || "Empty"}
    </span>
  );
}
export function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const opener = document.activeElement;
    el.showModal();
    return () => {
      el.close();
      if (opener instanceof HTMLElement && opener.isConnected)
        opener.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section className="pad">
        <div className="flex">
          <h2 id="dialog-title">{title}</h2>
          <Button
            aria-label="Close"
            className="close"
            ico="close"
            onClick={close}
          />
        </div>
        {children}
      </section>
    </dialog>
  );
}
export function Field({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  options: string[][];
}) {
  return (
    <label className="control">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([id, text]) => (
          <option key={id} value={id}>
            {text || id}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Toggle({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="option">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      {children}
    </label>
  );
}
