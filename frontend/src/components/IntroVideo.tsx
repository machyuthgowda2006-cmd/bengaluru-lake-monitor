// The opening film (Earth, the satellite, then down to Bengaluru), behind the existing intro captions.
// It plays with sound when the browser allows; otherwise it starts muted and the sound button turns it on.
// It reports its progress for the captions and the progress bar, and says when it has played to the end.
// If the file cannot play, the caller falls back to the 3D globe flight.
import { useEffect, useRef, useState } from 'react'
import { Volume2, VolumeX } from 'lucide-react'

interface Props {
  leaving: boolean
  onProgress: (t: number) => void
  onEnded: () => void
  onFail: () => void
}

export function IntroVideo({ leaving, onProgress, onEnded, onFail }: Props) {
  const ref = useRef<HTMLVideoElement>(null)
  const [muted, setMuted] = useState(true)

  // Start: try with sound; browsers that block that get the muted start.
  useEffect(() => {
    const v = ref.current!
    v.muted = false
    v.play()
      .then(() => setMuted(false))
      .catch(() => {
        v.muted = true
        setMuted(true)
        v.play().catch(onFail)
      })
    // the effect runs once per mounted film
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Smooth progress for the bar and captions (timeupdate fires only about 4 times a second).
  useEffect(() => {
    let raf = 0
    const step = () => {
      const v = ref.current
      if (v && v.duration) onProgress(Math.min(v.currentTime / v.duration, 1))
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [onProgress])

  // Fade the sound out with the picture when leaving.
  useEffect(() => {
    const v = ref.current
    if (!leaving || !v || v.muted) return
    const start = v.volume
    const t0 = performance.now()
    let raf = 0
    const fade = (now: number) => {
      v.volume = Math.max(0, start * (1 - (now - t0) / 600))
      if (v.volume > 0) raf = requestAnimationFrame(fade)
    }
    raf = requestAnimationFrame(fade)
    return () => cancelAnimationFrame(raf)
  }, [leaving])

  const toggleSound = () => {
    const v = ref.current!
    v.muted = !v.muted
    setMuted(v.muted)
  }

  return (
    <>
      <video
        ref={ref}
        className={`intro-video ${leaving ? 'is-leaving' : ''}`}
        poster="/intro/poster.jpg"
        playsInline
        preload="auto"
        muted={muted}
        onEnded={onEnded}
        aria-hidden="true"
        tabIndex={-1}
        data-testid="intro-video"
      >
        {/* WebM (VP9 + Opus) plays in every current browser; the MP4 (H.264 + AAC) is the fallback.
            The video element reports a failed source on the last one only. */}
        <source src="/intro/intro.webm" type="video/webm" />
        <source src="/intro/intro.mp4" type="video/mp4" onError={onFail} />
      </video>
      <button
        type="button"
        className="intro__sound"
        aria-pressed={!muted}
        onClick={toggleSound}
      >
        {muted ? <VolumeX size={16} strokeWidth={1.75} aria-hidden /> : <Volume2 size={16} strokeWidth={1.75} aria-hidden />}
        {muted ? 'Sound off' : 'Sound on'}
      </button>
    </>
  )
}
