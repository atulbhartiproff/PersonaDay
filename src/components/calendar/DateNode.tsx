import {
  G,
  Rect,
  Text as SvgText,
} from "react-native-svg";

import MoonPhase from "./MoonPhase";
import { CALENDAR } from "./constants";
import type { CalendarDay } from "../../utils/calendar";

interface DateNodeProps {
  day: CalendarDay;
  index: number;
  active: boolean;
}

export default function DateNode({
  day,
  index,
  active,
}: DateNodeProps) {
  const {
    CENTER_X,
    CENTER_Y,
    STEP_X,
    STEP_Y,
    COLORS,
  } = CALENDAR;

  const x = CENTER_X + index * STEP_X;
  const y = CENTER_Y + index * STEP_Y;

  return (
    <G transform={`translate(${x}, ${y})`}>
      <SvgText
        x={0}
        y={10}
        fontSize={CALENDAR.DATE_FONT_SIZE}
        fontWeight="900"
        textAnchor="middle"
        fill={active ? COLORS.yellow : COLORS.white}
      >
        {day.day}
      </SvgText>

      <SvgText
        x={30}
        y={10}
        fontSize={11}
        fontWeight="900"
        letterSpacing={1}
        fill={COLORS.white}
      >
        {day.weekday}
      </SvgText>

      {day.isSunday && (
        <Rect
          x={30}
          y={14}
          width={29}
          height={3}
          fill={COLORS.sunday}
        />
      )}

      <MoonPhase
        x={93}
        y={30}
        radius={16}
        phase={day.moonPhase}
        active={active}
      />
    </G>
  );
}
