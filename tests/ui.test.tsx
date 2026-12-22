// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { Review } from "../src/app/Review";
import { Preview } from "../src/app/Preview";
import { defaults } from "../src/contracts/types";
import { Session } from "../src/core/session";
import { open } from "../src/io/read";
afterEach(cleanup);
const sample = async () => new Session(await open(undefined, defaults));
test("The dashboard sends a separate preview command before changing rows", async () => {
  const session = await sample();
  session.run({ op: "scan", settings: session.settings });
  const send = vi.fn();
  render(
    <Review
      snapshot={session.snapshot()}
      send={send}
      clear={() => {}}
      scoreHelp={() => {}}
    />,
  );
  expect(
    screen.getByText("21 of 30 rows pass all selected checks."),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Preview 5 safe fixes" }));
  expect(send).toHaveBeenCalledWith({ op: "preview", page: 0 });
  fireEvent.click(
    screen.getByRole("button", { name: "Review Duplicate records" }),
  );
  expect(send).toHaveBeenLastCalledWith({
    op: "navigate",
    view: { screen: 3, filter: "copy", page: 0 },
  });
});
test("Import acknowledgement gates both preview actions", async () => {
  const s = (await sample()).snapshot();
  s.meta.needsConfirmation = true;
  const send = vi.fn();
  render(<Preview snapshot={s} send={send} reopen={() => {}} />);
  const scans = screen.getAllByRole("button", {
    name: "Check data",
  }) as HTMLButtonElement[];
  expect(scans.every((x) => x.disabled)).toBe(true);
  fireEvent.click(
    screen.getByRole("checkbox", { name: /reviewed the warnings/ }),
  );
  fireEvent.click(scans[0]);
  expect(send).toHaveBeenCalledWith({ op: "scan", settings: s.settings });
});
test("A results report excludes cell values by default", async () => {
  const session = await sample();
  session.run({ op: "scan", settings: session.settings });
  session.run({ op: "batch" });
  session.run({ op: "navigate", view: { screen: 4, filter: "all", page: 0 } });
  const send = vi.fn();
  render(
    <Review
      snapshot={session.snapshot()}
      send={send}
      clear={() => {}}
      scoreHelp={() => {}}
    />,
  );
  expect(screen.getByText("87/100")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /quality report/ }));
  expect(send).toHaveBeenCalledWith({
    op: "export",
    format: "report",
    redact: true,
  });
});

test("the phone picker covers every region supported by the worker", async () => {
  const { getCountries } = await import("libphonenumber-js/max");
  const bytes = new TextEncoder().encode("phoneNumber\n12345");
  const session = new Session(
    await open(
      {
        name: "phone.csv",
        size: bytes.byteLength,
        arrayBuffer: async () => bytes.buffer,
      },
      defaults,
    ),
  );
  render(
    <Preview snapshot={session.snapshot()} send={() => {}} reopen={() => {}} />,
  );
  const picker = screen.getByLabelText(
    /Phone country or region/,
  ) as HTMLSelectElement;
  const codes = Array.from(picker.options, (option) => option.value);
  expect(codes[0]).toBe("");
  expect(codes.slice(1).sort()).toEqual(getCountries().sort());
});
