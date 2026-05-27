// ============================================================
// SHARED STICK FIGURE PROPORTIONS
// Used by both MotionEditor and StickFigure
// H = Head Diameter = 0.5 units, Total Height = 5H = 2.5 units
// ============================================================

export const H = 0.5;

export const PROPORTIONS = {
  feetY: 0,
  anklesY: 0.125 * H,
  kneesY: 0.625 * H,
  hipsY: 1.25 * H,
  waistY: 1.5 * H,
  shouldersY: 1.25 * H + 1.25 * H * 0.7,
  neckY: 2.125 * H,
  headTopY: 2.5 * H,
  
  footLength: 0.125 * H,
  lowerLegLength: 0.625 * H,
  upperLegLength: 0.625 * H,
  lowerArmLength: 0.625 * H,
  upperArmLength: 0.625 * H,
  torsoLength: 1.25 * H,
  neckLength: 0.25 * H,
  
  shoulderWidth: 0.1 * H,
  hipWidth: 0.2 * H,
  armThickness: 0.05 * H,
  legThickness: 0.06 * H,
  torsoThickness: 0.06 * H,
  headRadius: 0.25 * H,
  jointRadius: 0.05 * H,
};