// Decorative line art, drawn as SVG (a few hundred bytes, no image files): the lake logo, and Bengaluru's
// skyline at the foot of the sidebar with Vidhana Soudha, the city's best-known building, at its centre.

/** A water drop holding two waves: the lake monitor's mark. */
export function LakeLogo({ size = 34 }: { size?: number }) {
  return (
    <svg className="lake-logo" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="lake-logo-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7ff0ff" />
          <stop offset="1" stopColor="#1f8fd6" />
        </linearGradient>
      </defs>
      <path d="M20 3C14 11 8 17.5 8 24.5a12 12 0 0 0 24 0C32 17.5 26 11 20 3Z" fill="url(#lake-logo-fill)" opacity="0.9" />
      <path d="M12 25.5c2.6-2 5.4-2 8 0s5.4 2 8 0" fill="none" stroke="#04121f" strokeWidth="2" strokeLinecap="round" />
      <path d="M13.5 30.5c2.2-1.6 4.4-1.6 6.5 0s4.3 1.6 6.5 0" fill="none" stroke="#04121f" strokeWidth="1.8" strokeLinecap="round" opacity="0.7" />
    </svg>
  )
}

/** Bengaluru skyline: Vidhana Soudha (central dome, colonnade, side wings) between modern towers. */
export function BengaluruSkyline() {
  return (
    <svg className="skyline" viewBox="0 0 240 118" aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMax meet">
      <g className="skyline__far">
        {/* towers on the left and right: the modern city */}
        <path d="M6 112V70h12v42M10 70V62h4v8M22 112V52h14v60M26 52V44h6v8M40 112V80h10v32" />
        <path d="M190 112V78h10v34M204 112V48h14v64M208 48v-8h6v8M222 112V66h12v46M226 66v-6h4v6" />
        <path d="M24 60h10M24 70h10M24 80h10M24 90h10M206 58h10M206 68h10M206 78h10M206 88h10" className="skyline__fine" />
      </g>
      <g className="skyline__main">
        {/* steps and plinth */}
        <path d="M52 112h136M58 108h124M64 104h112" />
        {/* side wings with their small domes */}
        <path d="M66 104V80h28v24M146 104V80h28v24" />
        <path d="M72 80c0-6 4-9 8-9s8 3 8 9M152 80c0-6 4-9 8-9s8 3 8 9M80 71v-4M160 71v-4" />
        {/* central block, colonnade and pediment */}
        <path d="M94 104V74h52v30M94 74l26-10 26 10" />
        <path d="M100 104V80M107 104V80M114 104V80M126 104V80M133 104V80M140 104V80M98 80h44" className="skyline__fine" />
        {/* drum and the great dome */}
        <path d="M106 64V56h28v8M104 56h32" />
        <path d="M108 56c0-15 5.5-23 12-23s12 8 12 23" />
        <path d="M120 33v-7M117 26h6" />
        {/* the doorway */}
        <path d="M116 104V92a4 4 0 0 1 8 0v12" />
      </g>
      <path className="skyline__ground" d="M0 113h240" />
    </svg>
  )
}
