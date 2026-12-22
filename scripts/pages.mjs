import { cpSync, existsSync, rmSync, readFileSync } from "node:fs";
// The docs directory is reserved for the generated GitHub Pages site.
if (
  !existsSync("dist/.nojekyll") ||
  !readFileSync("dist/index.html", "utf8").includes("./assets/")
)
  throw Error("Expected a complete relative-path build");
if (existsSync("docs") && !existsSync("docs/.nojekyll"))
  throw Error("Refusing to replace a non-generated docs directory");
rmSync("docs", { recursive: true, force: true });
cpSync("dist", "docs", { recursive: true });
