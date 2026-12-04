import {
  G,
  Path,
  Circle,
  Text as SvgText,
} from "react-native-svg";

import { CALENDAR } from "./constants";
import type { CalendarDay } from "../../utils/calendar";

interface DateRibbonProps {
  day: CalendarDay;
}

export default function DateRibbon({ day }: DateRibbonProps) {
  const { CENTER_X, CENTER_Y, COLORS } = CALENDAR;

  return (
    <G>
      <Path
        d="M -20 230 L 410 380 L 410 485 L -20 335 Z"
        fill={COLORS.ribbon}
      />

      <SvgText
        x={22}
        y={285}
        fontSize={21}
        fontWeight="900"
        fill="white"
      >
        {day.year}
      </SvgText>

      <SvgText
        x={22}
        y={303}
        fontSize={12}
        fontWeight="bold"
        fill="white"
      >
        {day.monthName}
      </SvgText>

      <SvgText
        x={15}
        y={372}
        fontSize={86}
        fontWeight="900"
        fill="white"
      >
        {day.day}
      </SvgText>
    </G>
  );
}
