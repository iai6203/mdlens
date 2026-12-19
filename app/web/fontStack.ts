import { quoteFontFamily } from "@plannotator/ui/utils/cssFontFamily";

const UNQUOTED_NAME = /^-?[a-z_][\w-]*( +-?[a-z_][\w-]*)*$/i;

export function fontStack(font: string, generic: "sans-serif" | "monospace"): string {
  const names = font
    .split(",")
    .map((name) => name.trim().replace(/^["']|["']$/g, ""))
    .filter(Boolean)
    .map((name) => (UNQUOTED_NAME.test(name) ? name : quoteFontFamily(name)));
  return [...names, '"mdlens Icons"', generic].join(", ");
}
