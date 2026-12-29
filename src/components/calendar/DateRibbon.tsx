import {
  G,
  Path,
  Text as SvgText,
} from "react-native-svg";

import { colour, font } from "../../domain/theme";
import { CALENDAR } from "./constants";
import type { CalendarDay } from "../../utils/calendar";

interface DateRibbonProps {
  day: CalendarDay;
}

export default function DateRibbon({ day }: DateRibbonProps) {
  const { COLORS } = CALENDAR;

  return (
    <G>
      <Path
        d="M -20 230 L 410 380 L 410 485 L -20 335 Z"
        fill={COLORS.ribbon}
      />

      <Path d="M -20 232 L 410 382 M -20 333 L 410 483" stroke={colour.highlight} opacity={0.65} />
      <Path d="M -20 237 L 410 387 M 155 304 l5 -7 5 7 -5 7 Z" stroke={colour.shadowGold} fill="none" />
      <SvgText
        x={22}
        y={285}
        fontSize={21}
        fontFamily={font.heading}
        fill={colour.background}
      >
        {day.year}
      </SvgText>

      <SvgText
        x={22}
        y={303}
        fontSize={12}
        fontFamily={font.heading}
        fill={colour.background}
      >
        {day.monthName}
      </SvgText>

      <SvgText
        x={15}
        y={372}
        fontSize={86}
        fontFamily={font.display}
        fill={colour.background}
      >
        {day.day}
      </SvgText>
    </G>
  );
}
