import type { DynastyKey } from './dynasties';

export type XiangqiSkinId = 'classic' | DynastyKey;

export interface XiangqiSkinInfo {
  id: XiangqiSkinId;
  name: string;
  icon: string;
  desc: string;
  unlockLevel: number;
  coinCost: number;
  adCost: number;
}

export const XIANGQI_SKIN_CATALOG: XiangqiSkinInfo[] = [
  {
    id: 'classic',
    name: 'Quân Gỗ Cổ Điển (Mặc Định)',
    icon: '🪙',
    desc: 'Quân cờ gỗ tiện tròn khắc chữ truyền thống',
    unlockLevel: 1,
    coinCost: 0,
    adCost: 0,
  },
  {
    id: 'so',
    name: 'Chibi Tây Sở Bá Vương',
    icon: '🐯',
    desc: 'Hạng Vũ Huyền Thiết Giáp, Voi Chiến & Pháo Đồng',
    unlockLevel: 4,
    coinCost: 120,
    adCost: 1,
  },
  {
    id: 'han',
    name: 'Chibi Hán Vương Triều',
    icon: '🐉',
    desc: 'Hán Quân Chu Sa Hoàng Kim & Chiến Xa Cổ Đại',
    unlockLevel: 7,
    coinCost: 220,
    adCost: 2,
  },
  {
    id: 'tamquoc',
    name: 'Chibi Danh Tướng Tam Quốc',
    icon: '⚔️',
    desc: 'Thanh Long Lục Bảo & Kỵ Binh Hồng Anh',
    unlockLevel: 10,
    coinCost: 350,
    adCost: 2,
  },
  {
    id: 'daiviet',
    name: 'Chibi Đại Việt Đông A',
    icon: '🇻🇳',
    desc: 'Hào Khí Trần Triều, Tượng Binh & Thần Công Đại Việt',
    unlockLevel: 13,
    coinCost: 500,
    adCost: 3,
  },
];

export function getXiangqiSkinInfo(id: XiangqiSkinId): XiangqiSkinInfo {
  return XIANGQI_SKIN_CATALOG.find((s) => s.id === id) ?? XIANGQI_SKIN_CATALOG[0];
}

export const XIANGQI_COIN_REWARDS = { win: 50, bossWin: 80, other: 15 };
