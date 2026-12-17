import { MarkdownContentsRail } from "@plannotator/ui/components/MarkdownContentsRail";
import { OverlayScrollArea } from "@plannotator/ui/components/OverlayScrollArea";
import { ThemeProvider } from "@plannotator/ui/components/ThemeProvider";
import { isThemeMode } from "@plannotator/ui/components/themeModes";
import { Viewer } from "@plannotator/ui/components/Viewer";
import { ScrollViewportProvider } from "@plannotator/ui/hooks/useScrollViewport";
import { extractFrontmatter, parseMarkdownToBlocks } from "@plannotator/ui/utils/parser";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { fontStack } from "./fontStack.ts";
import { pageTitle } from "./pageTitle.ts";
import { findPageWidth, type PageWidth } from "./pageWidth.ts";
import { useFollowCursor } from "./useFollowCursor.ts";
import { usePreview } from "./usePreview.ts";
import { WidthControl } from "./WidthControl.tsx";

const noop = () => {};
const noAnnotations: never[] = [];

/** 커서만 움직였을 때 문서 전체를 다시 그리지 않게 한다. */
const DocumentViewer = memo(Viewer);

/** 서버는 로컬 문서를 보여 주지 않으므로, 링크를 따라가면 미리보기가 404 화면으로 바뀐다. */
const resolveLocalLink = () => ({ kind: "unavailable", title: "Local links do not open in the preview" }) as const;

const query = new URLSearchParams(location.search);
const requestedMode = query.get("theme");
const mode = isThemeMode(requestedMode) ? requestedMode : "system";
const colorTheme = query.get("color_theme") ?? "plannotator";
const font = query.get("font");

if (font) {
  const { style } = document.documentElement;
  style.setProperty("--font-sans", fontStack(font, "sans-serif"));
  style.setProperty("--font-mono", fontStack(font, "monospace"));
}

/** 새로고침해도 고른 폭이 유지되도록 주소에 남긴다. */
function rememberWidth(width: PageWidth) {
  const url = new URL(location.href);
  url.searchParams.set("width", width.id);
  history.replaceState(null, "", url);
}

export function App() {
  return (
    <ThemeProvider defaultTheme={mode} defaultColorTheme={colorTheme}>
      <Preview />
    </ThemeProvider>
  );
}

function Preview() {
  const { text, name, dir, line, ended } = usePreview();
  const [viewport, setViewport] = useState<HTMLElement | null>(null);
  const [width, setWidth] = useState(() => findPageWidth(query.get("width")));
  const blocks = useMemo(() => parseMarkdownToBlocks(text), [text]);
  const frontmatter = useMemo(() => extractFrontmatter(text).frontmatter, [text]);
  const reader = useRef<HTMLDivElement>(null);
  useFollowCursor(viewport, reader, blocks, line);

  useEffect(() => {
    document.title = pageTitle(name);
  }, [name]);

  const changeWidth = (next: PageWidth) => {
    setWidth(next);
    rememberWidth(next);
  };

  return (
    <ScrollViewportProvider viewport={viewport}>
      <div ref={reader} className="mdlens-reader">
        <OverlayScrollArea element="main" className="mdlens-viewport" onViewportReady={setViewport}>
          <div className="mdlens-page">
            <DocumentViewer
              blocks={blocks}
              markdown={text}
              frontmatter={frontmatter}
              annotations={noAnnotations}
              onAddAnnotation={noop}
              onSelectAnnotation={noop}
              selectedAnnotationId={null}
              mode="selection"
              taterMode={false}
              imageBaseDir={dir}
              resolveLocalLink={resolveLocalLink}
              disableCodePathValidation
              maxWidth={width.maxWidth}
              stickyActions={false}
              copyLabel="Copy markdown"
              readOnly
            />
          </div>
        </OverlayScrollArea>
        <MarkdownContentsRail blocks={blocks} scrollViewport={viewport} contentSelector="[data-doc-text-root]" minHeadings={2} />
      </div>
      <WidthControl value={width} onChange={changeWidth} />
      {ended && <div className="mdlens-ended">Preview ended</div>}
    </ScrollViewportProvider>
  );
}
