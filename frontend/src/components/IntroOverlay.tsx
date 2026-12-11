// Captions for the opening flight. Every statement is a property of the data or the satellite.
interface Props {
  progress: number
  onSkip: () => void
}

const CAPTIONS: { from: number; eyebrow: string; text: string }[] = [
  { from: 0, eyebrow: 'Sentinel-2 · 786 km up', text: 'Two satellites image every place on Earth about every five days.' },
  { from: 0.2, eyebrow: 'India · dry season', text: 'Every image used was taken between January and March, so the years compare fairly.' },
  { from: 0.42, eyebrow: 'Karnataka', text: 'The study area is in Bengaluru, the capital of Karnataka.' },
  { from: 0.62, eyebrow: 'Bengaluru · 28 × 22 km', text: 'Sixteen lakes, outlined from OpenStreetMap, measured from 2017 to 2025.' },
  { from: 0.84, eyebrow: 'Each 10 m pixel', text: 'A trained U-Net labels it water, vegetation, built-up or dry ground.' },
]

export function IntroOverlay({ progress, onSkip }: Props) {
  const current = [...CAPTIONS].reverse().find((c) => progress >= c.from) ?? CAPTIONS[0]
  return (
    <div className="intro">
      {/* decorative title: the page heading is the h1 in the sidebar */}
      <div className="intro__title" aria-hidden="true">
        <p className="eyebrow">Satellite lake monitoring</p>
        <p className="intro__h1">Bengaluru Lakes</p>
      </div>
      <div className="intro__caption" aria-live="polite" key={current.eyebrow}>
        <p className="eyebrow">{current.eyebrow}</p>
        <p>{current.text}</p>
      </div>
      <button className="intro__skip" onClick={onSkip}>
        Skip to dashboard
      </button>
      <div className="intro__progress" aria-hidden="true">
        <span style={{ transform: `scaleX(${progress})` }} />
      </div>
    </div>
  )
}
