import { useId } from "react";
import type { Faction } from "../data/factions";

function starPoints(centerX: number, centerY: number, radius: number) {
  return Array.from({ length: 10 }, (_, index) => {
    const pointRadius = index % 2 === 0 ? radius : radius * 0.43;
    const angle = -Math.PI / 2 + (index * Math.PI) / 5;
    return `${centerX + Math.cos(angle) * pointRadius},${centerY + Math.sin(angle) * pointRadius}`;
  }).join(" ");
}

export default function FactionFlagPreview({
  faction,
}: {
  faction: Faction;
}) {
  const clipId = `faction-flag-${useId().replace(/[^A-Za-z0-9_-]/g, "")}`;

  return (
    <svg
      className="faction-flag-preview"
      viewBox="0 0 72 48"
      role="img"
      aria-label={`علم ${faction.name}`}
    >
      <defs>
        <clipPath id={clipId}>
          <rect x="1" y="1" width="70" height="46" rx="6" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        {faction.id === "gamma" && (
          <>
            <rect width="72" height="16" fill="#ce1126" />
            <rect y="16" width="72" height="16" fill="#fff" />
            <rect y="32" width="72" height="16" fill="#000" />
            {[27, 45].map((x) => (
              <polygon
                key={x}
                points={starPoints(x, 24, 5.5)}
                fill="#007a3d"
              />
            ))}
          </>
        )}
        {faction.id === "alpha" && (
          <>
            <rect width="72" height="16" fill="#007a3d" />
            <rect y="16" width="72" height="16" fill="#fff" />
            <rect y="32" width="72" height="16" fill="#000" />
            {[18, 36, 54].map((x) => (
              <polygon
                key={x}
                points={starPoints(x, 24, 4.8)}
                fill="#ce1126"
              />
            ))}
          </>
        )}
        {faction.id === "beta" && (
          <>
            <rect width="72" height="48" fill="#facc15" />
            <circle cx="36" cy="24" r="13" fill="#dc2626" stroke="#111827" strokeWidth="2.5" />
            <circle cx="36" cy="24" r="9.5" fill="none" stroke="#fff" strokeWidth="2" />
            <circle cx="36" cy="24" r="5.5" fill="#007a3d" />
            <polygon points={starPoints(36, 24, 3.2)} fill="#fff" />
          </>
        )}
        {faction.id === "delta" &&
          ["#00a651", "#ed1c24", "#ffde00", "#0066cc", "#fff"].map(
            (color, index) => (
              <rect
                key={color}
                y={index * 9.6}
                width="72"
                height="9.6"
                fill={color}
              />
            ),
          )}
        {!["alpha", "beta", "gamma", "delta"].includes(faction.id) && (
          <>
            <rect width="72" height="48" fill={faction.color} />
            <rect y="16" width="72" height="16" fill="#fff" opacity="0.3" />
            <rect y="32" width="72" height="16" fill="#000" opacity="0.28" />
            <polygon points={starPoints(36, 24, 5)} fill="#fff" />
          </>
        )}
      </g>
      <rect
        x="1.5"
        y="1.5"
        width="69"
        height="45"
        rx="5.5"
        fill="none"
        stroke={faction.id === "beta" ? "#111827" : "#f8fafc"}
        strokeWidth={faction.id === "beta" ? 3 : 2}
      />
    </svg>
  );
}
