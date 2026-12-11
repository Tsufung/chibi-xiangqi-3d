export type DynastyKey = 'daiviet' | 'han' | 'so' | 'tamquoc';
export type XiangqiType = 'k' | 'a' | 'e' | 'r' | 'h' | 'c' | 'p';
export type SideColor = 'r' | 'b'; // 'r' = Đỏ (Red, đi trước), 'b' = Đen (Black)
export type PieceSkinMode = 'chibi' | 'classic';

export interface XiangqiUnitMeta {
  name: string;
  role: string;
  hanziRed: string;
  hanziBlack: string;
  viTag: string;
}

export interface DynastyDefinition {
  key: DynastyKey;
  flag: string;
  name: string;
  shortName: string;
  primaryColor: number;
  secondaryColor: number;
  goldColor: number;
  accentColor: number;
  skinTone: number;
}

export const XIANGQI_UNITS: Record<XiangqiType, XiangqiUnitMeta> = {
  k: {
    name: 'Nguyên Soái / Chủ Tướng',
    role: 'Tướng • Trấn giữ Cửu Cung & Thượng Phương Kiếm',
    hanziRed: '帥',
    hanziBlack: '將',
    viTag: 'TƯỚNG',
  },
  a: {
    name: 'Cận Vệ Quân Sư',
    role: 'Sĩ • Hộ giá chéo trong Cung 3×3',
    hanziRed: '仕',
    hanziBlack: '士',
    viTag: 'SĨ',
  },
  e: {
    name: 'Tượng Binh Voi Chiến',
    role: 'Tượng • Voi chiến đi chéo chữ Điền (không qua sông)',
    hanziRed: '相',
    hanziBlack: '象',
    viTag: 'TƯỢNG',
  },
  r: {
    name: 'Thiết Giáp Chiến Xa',
    role: 'Xe • Xung kích ngang dọc toàn chiến trường',
    hanziRed: '車',
    hanziBlack: '車',
    viTag: 'XE',
  },
  h: {
    name: 'Kỵ Binh Tuấn Mã',
    role: 'Mã • Phi nước đại chữ Nhật (cẩn thận cản mã)',
    hanziRed: '馬',
    hanziBlack: '馬',
    viTag: 'MÃ',
  },
  c: {
    name: 'Thần Công Hỏa Pháo',
    role: 'Pháo • Bắn vọt qua 1 quân làm Ngòi Pháo',
    hanziRed: '炮',
    hanziBlack: '砲',
    viTag: 'PHÁO',
  },
  p: {
    name: 'Tiên Phong Bộ Binh',
    role: 'Tốt • Qua sông được đánh ngang tả hữu',
    hanziRed: '兵',
    hanziBlack: '卒',
    viTag: 'TỐT',
  },
};

export const DYNASTIES: Record<DynastyKey, DynastyDefinition> = {
  daiviet: {
    key: 'daiviet',
    flag: '🇻🇳',
    name: 'Đại Việt Đông A (Hào Khí Trần Triều)',
    shortName: 'Đại Việt (Đông A)',
    primaryColor: 0xc81e1e,
    secondaryColor: 0x292524,
    goldColor: 0xf5c542,
    accentColor: 0xfef08a,
    skinTone: 0xffdfbf,
  },
  han: {
    key: 'han',
    flag: '🐉',
    name: 'Hán Vương Triều (Chu Sa Hoàng Kim)',
    shortName: 'Hán Quân (Hoàng Kim)',
    primaryColor: 0xdc2626,
    secondaryColor: 0x334155,
    goldColor: 0xfacc15,
    accentColor: 0xf97316,
    skinTone: 0xffe4c4,
  },
  so: {
    key: 'so',
    flag: '🐯',
    name: 'Tây Sở Bá Vương (Huyền Thiết Giáp)',
    shortName: 'Sở Quân (Bá Vương)',
    primaryColor: 0x1e293b,
    secondaryColor: 0x475569,
    goldColor: 0x38bdf8,
    accentColor: 0x93c5fd,
    skinTone: 0xfad7b8,
  },
  tamquoc: {
    key: 'tamquoc',
    flag: '⚔️',
    name: 'Danh Tướng Tam Quốc (Thanh Long Lục Bảo)',
    shortName: 'Tam Quốc (Thanh Long)',
    primaryColor: 0x047857,
    secondaryColor: 0x1e293b,
    goldColor: 0xfbbf24,
    accentColor: 0x34d399,
    skinTone: 0xffe0c0,
  },
};

export const DYNASTY_LIST: DynastyDefinition[] = [
  DYNASTIES.daiviet,
  DYNASTIES.han,
  DYNASTIES.so,
  DYNASTIES.tamquoc,
];

export const XIANGQI_VALUES: Record<XiangqiType, number> = {
  k: 20000,
  r: 900,
  c: 460,
  h: 410,
  e: 210,
  a: 210,
  p: 110,
};
