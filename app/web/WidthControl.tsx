import { PAGE_WIDTHS, type PageWidth } from "./pageWidth.ts";

interface WidthControlProps {
  value: PageWidth;
  onChange: (width: PageWidth) => void;
}

export function WidthControl({ value, onChange }: WidthControlProps) {
  return (
    <div className="mdlens-width">
      <button type="button" className="mdlens-width-button" popoverTarget="mdlens-width-menu" aria-label="Page width" title="Page width">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 5v14M21 5v14M7 12h10M10 9l-3 3 3 3M14 9l3 3-3 3" />
        </svg>
      </button>
      <div id="mdlens-width-menu" className="mdlens-width-menu" popover="auto" role="radiogroup" aria-label="Page width">
        {PAGE_WIDTHS.map((width) => (
          <label key={width.id} className="mdlens-width-option">
            <input type="radio" name="width" checked={width.id === value.id} onChange={() => onChange(width)} />
            {width.label}
          </label>
        ))}
      </div>
    </div>
  );
}
