import { colour } from '../../domain/theme';

export const CALENDAR = {
  WIDTH: 390,
  HEIGHT: 700,

  CENTER_X: 205,
  CENTER_Y: 365,

  STEP_X: 38,
  STEP_Y: -76,

  DATE_FONT_SIZE: 38,

  DURATION: 650,

  COLORS: {
    background: colour.background,
    ribbon: colour.antique,
    highlight: colour.gold,
    ripple: colour.champagne,
    innerCircle: colour.shadowGold,
    white: colour.ivory,
    yellow: colour.highlight,
    sunday: "#B84A4A",
    moonShadow: "#29272B",
  },
} as const;
