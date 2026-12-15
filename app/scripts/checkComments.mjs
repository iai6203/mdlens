import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const MAX_LINES = 2;
const SOURCE = /\.(ts|tsx|mjs|css|lua)$/;
const TEST_ONLY = /\.test\.tsx?$|\/testHelpers\.ts$|^app\/nvim\//;

const SCRIPT_SYNTAX = { line: /^(\/\/|\{?\/\*)/, trailing: /\S\s+(\/\/|\/\*)/, open: "/*", close: "*/" };
const LUA_SYNTAX = { line: /^--(?!-\s*[@|])/, trailing: /\S\s+--(\s|\[\[)/, open: "--[[", close: "]]" };

function findProblems(source, syntax) {
  const problems = [];
  let inBlock = false;
  let run = 0;
  source.split("\n").forEach((raw, index) => {
    const text = raw.trim();
    const report = (message) => problems.push({ line: index + 1, message });
    const isComment = inBlock || syntax.line.test(text);
    if (!isComment) {
      run = 0;
      if (!text.startsWith("---") && syntax.trailing.test(text)) {
        report("코드 뒤에 주석을 붙이지 않는다");
      }
      return;
    }
    run += 1;
    if (run === MAX_LINES + 1) report(`주석은 연속 ${MAX_LINES}줄까지만 쓴다`);
    if (/\b(TODO|FIXME)\b/.test(text)) report("TODO와 FIXME를 남기지 않는다");
    inBlock = (inBlock || text.includes(syntax.open)) && !text.includes(syntax.close);
  });
  return problems;
}

const root = join(import.meta.dirname, "../..");
const listed = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
  cwd: root,
  encoding: "utf8",
});
const files = listed
  .split("\0")
  .filter((file) => SOURCE.test(file) && !TEST_ONLY.test(file) && existsSync(join(root, file)));

for (const file of files) {
  const syntax = file.endsWith(".lua") ? LUA_SYNTAX : SCRIPT_SYNTAX;
  for (const { line, message } of findProblems(readFileSync(join(root, file), "utf8"), syntax)) {
    console.error(`${file}:${line} ${message}`);
    process.exitCode = 1;
  }
}
