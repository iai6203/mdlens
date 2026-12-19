import type { Block } from "@plannotator/ui/types";
import { useEffect, useRef, type RefObject } from "react";
import { locateLine } from "./locateLine.ts";

const USER_SCROLL_EVENTS = ["wheel", "touchmove", "pointerdown", "keydown"] as const;

export function useFollowCursor(
  viewport: HTMLElement | null,
  scrollControls: RefObject<HTMLElement | null>,
  blocks: readonly Block[],
  line: number | null,
): void {
  const scrollToCursor = useRef<(behavior: ScrollBehavior) => void>(() => {});
  const following = useRef(false);

  useEffect(() => {
    scrollToCursor.current = (behavior) => {
      if (!viewport || line === null) return;
      const location = locateLine(blocks, line);
      if (!location) return viewport.scrollTo({ top: 0, behavior });
      const element = viewport.querySelector(`[data-block-id="${location.blockId}"]`);
      if (!element) return;
      const block = element.getBoundingClientRect();
      const view = viewport.getBoundingClientRect();
      const cursorY = block.top + block.height * location.ratio - view.top + viewport.scrollTop;
      viewport.scrollTo({ top: cursorY - view.height / 2, behavior });
    };
    following.current = true;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    scrollToCursor.current(calm ? "instant" : "smooth");
  }, [viewport, blocks, line]);

  // 다이어그램과 이미지는 늦게 그려져 높이가 바뀜. 사용자가 직접 스크롤하기 전까지 위치를 다시 맞춤
  useEffect(() => {
    const controls = scrollControls.current;
    if (!viewport?.firstElementChild || !controls) return;
    const stopFollowing = () => void (following.current = false);
    const observer = new ResizeObserver(() => {
      if (following.current) scrollToCursor.current("instant");
    });
    observer.observe(viewport.firstElementChild);
    for (const type of USER_SCROLL_EVENTS) controls.addEventListener(type, stopFollowing, { passive: true, capture: true });
    return () => {
      observer.disconnect();
      for (const type of USER_SCROLL_EVENTS) controls.removeEventListener(type, stopFollowing, { capture: true });
    };
  }, [viewport, scrollControls]);
}
