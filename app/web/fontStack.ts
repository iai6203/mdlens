import { quoteFontFamily } from "@plannotator/ui/utils/cssFontFamily";

const UNQUOTED_NAME = /^-?[a-z_][\w-]*( +-?[a-z_][\w-]*)*$/i;

/** 설정한 글꼴(font) 뒤에 아이콘 글꼴과 기본 글꼴(generic)을 이은 CSS font-family 값을 만든다. */
export function fontStack(font: string, generic: "sans-serif" | "monospace"): string {
  const names = font
    .split(",")
    .map((name) => name.trim().replace(/^["']|["']$/g, ""))
    .filter(Boolean)
    // monospace 같은 CSS 키워드는 따옴표로 감싸면 글꼴 이름으로 바뀌므로, 꼭 필요한 이름만 감싼다.
    .map((name) => (UNQUOTED_NAME.test(name) ? name : quoteFontFamily(name)));
  return [...names, '"mdlens Icons"', generic].join(", ");
}
