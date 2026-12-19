import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const MAX_LINES = 2;
const SOURCE = /\.(ts|tsx|mjs|css|lua)$/;
const TEST_ONLY = /\.test\.tsx?$|\/testHelpers\.ts$|^app\/nvim\//;
const ALLOWLIST = "app/scripts/allowedComments.json";

const SCRIPT_SYNTAX = { line: /^(\/\/|\{?\/\*)/, trailing: /\S\s+(\/\/|\/\*)/, open: "/*", close: "*/" };
const LUA_SYNTAX = { line: /^--(?!-\s*[@|])/, trailing: /\S\s+--(\s|\[\[)/, open: "--[[", close: "]]" };

function scan(source, syntax) {
  const problems = [];
  const comments = [];
  let inBlock = false;
  let run = 0;
  source.split("\n").forEach((raw, index) => {
    const text = raw.trim();
    const report = (message) => problems.push({ line: index + 1, message });
    const isComment = inBlock || syntax.line.test(text);
    if (!isComment) {
      run = 0;
      if (!text.startsWith("---") && syntax.trailing.test(text)) {
        report("Do not put a comment after code");
      }
      return;
    }
    comments.push({ line: index + 1, text });
    run += 1;
    if (run === MAX_LINES + 1) report(`Keep a comment to ${MAX_LINES} consecutive lines or fewer`);
    if (/\b(TODO|FIXME)\b/.test(text)) report("Do not leave TODO or FIXME");
    inBlock = (inBlock || text.includes(syntax.open)) && !text.includes(syntax.close);
  });
  return { problems, comments };
}

const root = join(import.meta.dirname, "../..");
const allowlist = JSON.parse(readFileSync(join(root, ALLOWLIST), "utf8"));
const listed = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
  cwd: root,
  encoding: "utf8",
});
const files = listed
  .split("\0")
  .filter((file) => SOURCE.test(file) && !TEST_ONLY.test(file) && existsSync(join(root, file)));

const fail = (message) => {
  console.error(message);
  process.exitCode = 1;
};

for (const file of files) {
  const syntax = file.endsWith(".lua") ? LUA_SYNTAX : SCRIPT_SYNTAX;
  const { problems, comments } = scan(readFileSync(join(root, file), "utf8"), syntax);
  for (const { line, message } of problems) fail(`${file}:${line} ${message}`);

  const unused = [...(allowlist[file] ?? [])];
  for (const { line, text } of comments) {
    const index = unused.indexOf(text);
    if (index === -1) {
      fail(
        `${file}:${line} Comment is not in ${ALLOWLIST}. Pin it with a test or a clearer name instead; ` +
          `allowlist it only if neither can express it:\n  ${text}`,
      );
    } else {
      unused.splice(index, 1);
    }
  }
  for (const text of unused) fail(`${ALLOWLIST} lists a comment that no longer exists in ${file}:\n  ${text}`);
}

for (const file of Object.keys(allowlist).filter((file) => !files.includes(file))) {
  fail(`${ALLOWLIST} lists ${file}, which is not a checked source file`);
}
