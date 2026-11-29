export interface EnhanceTierConfig {
  fromPlus: number;
  baseSuccessPct: number; // %
  destroyRiskPct: number; // % when failing at +5+ without Immortal
}

export const ENHANCE_CONFIG: EnhanceTierConfig[] = [
  { fromPlus: 0, baseSuccessPct: 90, destroyRiskPct: 0 },
  { fromPlus: 1, baseSuccessPct: 80, destroyRiskPct: 0 },
  { fromPlus: 2, baseSuccessPct: 65, destroyRiskPct: 0 },
  { fromPlus: 3, baseSuccessPct: 50, destroyRiskPct: 0 },
  { fromPlus: 4, baseSuccessPct: 42, destroyRiskPct: 0 },
  { fromPlus: 5, baseSuccessPct: 34, destroyRiskPct: 28 },
  { fromPlus: 6, baseSuccessPct: 26, destroyRiskPct: 35 },
  { fromPlus: 7, baseSuccessPct: 20, destroyRiskPct: 45 },
  { fromPlus: 8, baseSuccessPct: 16, destroyRiskPct: 55 },
  { fromPlus: 9, baseSuccessPct: 13, destroyRiskPct: 62 },
  { fromPlus: 10, baseSuccessPct: 10, destroyRiskPct: 70 },
  { fromPlus: 11, baseSuccessPct: 8, destroyRiskPct: 75 },
  { fromPlus: 12, baseSuccessPct: 6, destroyRiskPct: 80 },
  { fromPlus: 13, baseSuccessPct: 5, destroyRiskPct: 85 },
  { fromPlus: 14, baseSuccessPct: 4, destroyRiskPct: 90 },
];

export interface WeaponGlowStyle {
  minPlus: number;
  label: string;
  primaryColor: string;
  secondaryColor: string;
  sparks: boolean;
  flame?: boolean;
  electric?: boolean;
  rainbow?: boolean;
}

export function getWeaponGlowStyle(plus: number): WeaponGlowStyle | null {
  if (plus < 3) return null;
  if (plus <= 4) {
    return {
      minPlus: 3,
      label: 'Ánh Trắng Bạc (+3~+4)',
      primaryColor: '#e2e8f0',
      secondaryColor: '#ffffff',
      sparks: true,
    };
  }
  if (plus <= 6) {
    return {
      minPlus: 5,
      label: 'Hào Quang Tím Hồng (+5~+6)',
      primaryColor: '#e879f9',
      secondaryColor: '#f472b6',
      sparks: true,
    };
  }
  if (plus <= 8) {
    return {
      minPlus: 7,
      label: 'Hào Quang Vàng Kim (+7~+8)',
      primaryColor: '#fbbf24',
      secondaryColor: '#fef08a',
      sparks: true,
    };
  }
  if (plus <= 10) {
    return {
      minPlus: 9,
      label: 'Xanh Lam Điện Quang (+9~+10)',
      primaryColor: '#38bdf8',
      secondaryColor: '#93c5fd',
      sparks: true,
      electric: true,
    };
  }
  if (plus <= 12) {
    return {
      minPlus: 11,
      label: 'Đỏ Rực Hỏa Diễm (+11~+12)',
      primaryColor: '#ef4444',
      secondaryColor: '#fb923c',
      sparks: true,
      flame: true,
    };
  }
  return {
    minPlus: 13,
    label: 'Bạch Kim Cầu Vồng Thần Thoại (+13~+15)',
    primaryColor: '#f8fafc',
    secondaryColor: '#fbbf24',
    sparks: true,
    rainbow: true,
  };
}
