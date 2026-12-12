// A floating glass PDF for the Reports panel: three stacked pages in CSS 3D with a light orbiting
// them. Decorative only (hidden from screen readers); no WebGL, so it never competes with the map.
export function PdfArt() {
  return (
    <div className="pdf-art" aria-hidden="true">
      <div className="pdf-art__float">
        <div className="pdf-art__stack">
          <span className="pdf-art__page pdf-art__page--3" />
          <span className="pdf-art__page pdf-art__page--2" />
          <span className="pdf-art__page pdf-art__page--1">
            <span className="pdf-art__label">PDF</span>
          </span>
        </div>
        <div className="pdf-art__orbit">
          <span className="pdf-art__trail" />
        </div>
      </div>
      <span className="pdf-art__shadow" />
    </div>
  )
}
