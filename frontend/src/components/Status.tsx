// Loading and error lines for API-backed sections: always text, never animation alone.
export function Loading({ what }: { what: string }) {
  return (
    <p className="panel__note loading" role="status">
      <span className="loading__dot" aria-hidden="true" />
      Loading {what}…
    </p>
  )
}
