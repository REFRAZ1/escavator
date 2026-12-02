import type { Job } from "@/lib/rental";

const ink = "#333a34",
  orange = "#f47b39",
  paper = "#f2f2eb";
function Soil({ path }: { path: string }) {
  return (
    <>
      <path d={path} fill="#d7d8cc" stroke={ink} />
      <path d={path} fill="url(#soilHatch)" />
    </>
  );
}
export function WorkArt({ type }: { type: Job }) {
  return (
    <svg
      className="work-art"
      viewBox="0 0 220 104"
      fill="none"
      aria-hidden="true"
    >
      <g
        stroke={ink}
        strokeWidth="1.8"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {type === "trench" && (
          <>
            <Soil path="M18 55 63 33 100 44 70 59 93 68 130 49 179 62 126 88 18 63Z" />
            <path
              d="m18 55 108 26 53-26M66 38l18 5-28 14 40 13 42-22"
              stroke={ink}
            />
            <path d="m76 55 38-19 12 4-38 20Z" fill={orange} />
            <path d="m88 60 38-20v7L88 67z" fill="#ae552e" />
            <path
              d="m61 26 42-18m-40 14-2 4 5 1m32-20 5 1-2 4"
              stroke={orange}
            />
            <path d="m139 22 10 3m-4-7 10 3m25 49 9-4" stroke="#9b9d91" />
          </>
        )}
        {type === "pit" && (
          <>
            <Soil path="m20 56 73-36 100 25-73 38L20 58Z" />
            <path d="m48 53 48-23 68 16-46 25z" fill={orange} />
            <path d="m48 53 48-23v17L71 59z" fill="#c46a39" />
            <path d="m96 30 68 16-24 13-44-12z" fill="#ef915b" />
            <path d="m71 59 25-12 44 12-23 12z" fill={paper} />
            <path
              d="m20 58 100 25 73-38v9l-73 37L20 67Z"
              fill="url(#soilHatch)"
            />
            <path
              d="m42 36 41-19m-39 15-2 4 6 1m31-21 4 1-2 4"
              stroke={orange}
            />
          </>
        )}
        {type === "level" && (
          <>
            <Soil path="m18 62 65-32 107 26-65 33-107-21z" />
            <path d="m18 62 106 26 65-32" />
            <path
              d="m47 60 53-25m-36 30 52-26m-34 30 52-25m-34 29 50-24"
              stroke="#959989"
            />
            <path d="m60 43 49-24 40 10-49 24Z" fill="#ffad74" />
            <path d="m100 53 49-24v12l-49 24z" fill={orange} />
            <path d="m60 43 40 10v12L60 55z" fill="#df7137" />
            <path d="m131 17 17-8m-6 0 6 0-2 5" stroke={orange} />
          </>
        )}
        {type === "demolish" && (
          <>
            <Soil path="m20 68 75-35 88 21-73 36z" />
            <path
              d="m39 60 9-11 14-1 7 13-12 5zM120 63l12-15 16 5-3 13-17 2zM78 69l8-9 14 1 3 8-12 5z"
              fill="#c5c8bd"
            />
            <path d="m83 43 12-7 7 5-15 23-7 5z" fill={ink} />
            <path d="m86 36 25-31 19 10-24 32-11 3-10-6z" fill={orange} />
            <path d="m110 7 16 10m-32 16 12 6m12-21-14 18M73 43l-9-5m15 16-15 2m44-3 7-5" />
          </>
        )}
      </g>
    </svg>
  );
}
export function ArtDefs() {
  return (
    <svg width="0" height="0" className="art-defs" aria-hidden="true">
      <defs>
        <pattern
          id="soilHatch"
          patternUnits="userSpaceOnUse"
          width="7"
          height="7"
          patternTransform="rotate(22)"
        >
          <path d="M0 4h2" stroke="#818478" strokeWidth="1" />
        </pattern>
      </defs>
    </svg>
  );
}
export function Topography() {
  return (
    <svg
      className="topography"
      viewBox="0 0 480 460"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {Array.from({ length: 21 }, (_, i) => (
        <path
          key={i}
          d={`M ${-270 + i * 14} 480 C ${190 + i * 7} ${290 - i * 3}, ${-90 + i * 5} ${170 - i * 7}, ${70 + i * 14} ${84 - i * 9} S ${185 + i * 18} ${-12 - i * 3}, ${250 + i * 17} -30`}
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
        />
      ))}
    </svg>
  );
}
