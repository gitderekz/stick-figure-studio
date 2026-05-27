// ============================================================
// STICK FIGURE STUDIO - COMPLETE REWRITE
// Based on anatomical proportions (H = Head Diameter = 0.5 units)
// Total Height = 5H = 2.5 units
// ============================================================

// ==================== CONSTANTS (Shared) ====================
const H = 0.5; // Head diameter as base unit

const PROPORTIONS = {
  // Vertical positions (from bottom up, Y=0 at feet)
  feetY: 0,
  anklesY: 0.125 * H,      // 0.0625
  kneesY: 0.625 * H,       // 0.3125
  hipsY: 1.25 * H,         // 0.625
  waistY: 1.5 * H,         // 0.75
  shouldersY: 1.875 * H,   // 0.9375
  neckY: 2.125 * H,        // 1.0625
  headTopY: 2.5 * H,       // 1.25
  
  // Segment lengths
  footLength: 0.125 * H,   // 0.0625
  lowerLegLength: 0.625 * H, // 0.3125
  upperLegLength: 0.625 * H, // 0.3125
  lowerArmLength: 0.625 * H, // 0.3125
  upperArmLength: 0.625 * H, // 0.3125
  torsoLength: 1.25 * H,   // 0.625
  neckLength: 0.25 * H,    // 0.125
  
  // Widths
  shoulderWidth: 0.75 * H, // 0.375
  hipWidth: 0.7 * H,       // 0.35
  armThickness: 0.05 * H,  // 0.025
  legThickness: 0.06 * H,  // 0.03
  torsoThickness: 0.06 * H,// 0.03
  headRadius: 0.25 * H,    // 0.125
  jointRadius: 0.05 * H,   // 0.025
};