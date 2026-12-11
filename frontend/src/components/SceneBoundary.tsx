// If the 3D scene fails while running (driver error, lost WebGL context, a shader that will not compile),
// show the static fallback instead of a blank background. The dashboard keeps working either way.
import { Component, type ReactNode } from 'react'

export class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: unknown) {
    console.error('3D view failed; showing the static map instead.', error)
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
