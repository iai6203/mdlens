import type { Block } from "@plannotator/ui/types";
import { useEffect, useRef } from "react";
import { locateLine } from "./locateLine.ts";

const USER_SCROLL_EVENTS = ["wheel", "touchmove", "pointerdown", "keydown"] as const;

/** 커서 줄(line)이 그려진 위치를 화면 가운데로 스크롤한다. */
export function useFollowCursor(viewport: HTMLElement | null, blocks: readonly Block[], line: number | null): void {
  const scrollToCursor = useRef<(behavior: ScrollBehavior) => void>(() => {});
  const following = useRef(false);

  useEffect(() => {
    scrollToCursor.current = (behavior) => {
      if (!viewport || line === null) return;
      const location = locateLine(blocks, line);
      // 첫 블록보다 앞(프론트매터 등)에 있으면 문서의 맨 위를 보여 준다.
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

  // 다이어그램과 이미지는 늦게 그려져 높이가 바뀐다. 사용자가 직접 스크롤하기 전까지는 위치를 다시 맞춘다.
  useEffect(() => {
    if (!viewport?.firstElementChild) return;
    const stopFollowing = () => void (following.current = false);
    const observer = new ResizeObserver(() => {
      if (following.current) scrollToCursor.current("instant");
    });
    observer.observe(viewport.firstElementChild);
    for (const type of USER_SCROLL_EVENTS) viewport.addEventListener(type, stopFollowing, { passive: true });
    return () => {
      observer.disconnect();
      for (const type of USER_SCROLL_EVENTS) viewport.removeEventListener(type, stopFollowing);
    };
  }, [viewport]);
}
