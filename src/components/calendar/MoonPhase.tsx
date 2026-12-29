import { Circle, G, Path } from "react-native-svg";
import { CALENDAR } from "./constants";

interface MoonPhaseProps {
  x: number;
  y: number;
  radius?: number;
  phase: number;
  active?: boolean;
}

export default function MoonPhase({
  x,
  y,
  radius = 13,
  phase,
  active = false,
}: MoonPhaseProps) {
  const r = radius;

  const color = active
    ? CALENDAR.COLORS.yellow
    : CALENDAR.COLORS.white;

  const waxing = phase < 0.5;
  const cosine = Math.cos(phase * Math.PI * 2);

  const ellipseRadius = Math.max(
    0.001,
    Math.abs(cosine) * r
  );

  const outerSweep = waxing ? 1 : 0;

  const innerSweep = waxing
    ? phase < 0.25 ? 0 : 1
    : phase < 0.75 ? 0 : 1;

  const path = `
    M 0 ${-r}
    A ${r} ${r} 0 0 ${outerSweep} 0 ${r}
    A ${ellipseRadius} ${r} 0 0 ${innerSweep} 0 ${-r}
    Z
  `;

  const isNewMoon = phase < 0.001 || phase > 0.999;
  const isFullMoon = Math.abs(phase - 0.5) < 0.001;

  return (
    <G transform={`translate(${x}, ${y})`}>
      {active && (
        <>
          <Circle
            r={r + 8}
            fill={CALENDAR.COLORS.innerCircle}
          />

          <Circle
            r={r + 4}
            fill="none"
            stroke={CALENDAR.COLORS.yellow}
            strokeWidth={1}
          />
        </>
      )}

      <Circle
        r={r}
        fill={CALENDAR.COLORS.moonShadow}
      />

      {isFullMoon ? (
        <Circle r={r} fill={color} />
      ) : !isNewMoon ? (
        <Path d={path} fill={color} />
      ) : null}
    </G>
  );
}
