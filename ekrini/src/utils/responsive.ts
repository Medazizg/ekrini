import { Dimensions } from "react-native";

const { width: W, height: H } = Dimensions.get("window");

/** True when running on a tablet (screen width ≥ 768 dp) */
export const isTablet = W >= 768;

export const screenWidth = W;
export const screenHeight = H;

/** Percentage of screen width */
export const wp = (percent: number): number => (W * percent) / 100;

/** Percentage of screen height */
export const hp = (percent: number): number => (H * percent) / 100;

/**
 * Moderately scale a size.
 * Base reference width: 375 (iPhone SE / most designs).
 * Scale factor is capped at 1.5 so things don't grow too large on tablets.
 */
const scale = Math.min(W / 375, 1.5);
export const rs = (size: number): number => Math.round(size * scale);

/**
 * Apply on the root content View of every screen to:
 *  - Center and constrain content to 600 dp max on tablets
 *  - Take full width on phones
 */
export const tabletContainer = {
  maxWidth: isTablet ? 600 : undefined,
  alignSelf: "center" as const,
  width: "100%" as const,
};
