export const PAGE_WIDTHS = [
  { id: "compact", label: "Compact", maxWidth: 832 },
  { id: "medium", label: "Medium", maxWidth: 1040 },
  { id: "wide", label: "Wide", maxWidth: null },
] as const;

export type PageWidth = (typeof PAGE_WIDTHS)[number];

/** 이름(id)에 맞는 본문 폭을 찾는다. 모르는 이름이면 가장 좁은 폭을 쓴다. */
export function findPageWidth(id: string | null): PageWidth {
  return PAGE_WIDTHS.find((width) => width.id === id) ?? PAGE_WIDTHS[0];
}
