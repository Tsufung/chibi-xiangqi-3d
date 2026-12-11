import { DynastyKey } from './dynasties';

export interface RankTierInfo {
  id: 'bronze' | 'silver' | 'gold' | 'platinum' | 'grandmaster';
  name: string;
  badge: string;
  minLevel: number;
  aiDepth: number;
  toleranceCp: number;
  freeUndos: number;
  freeHints: number;
  losePenalty: number;
}

export interface RankedStageConfig {
  level: number;
  tier: RankTierInfo;
  opponentDynasty: DynastyKey;
  opponentTitle: string;
  isBoss: boolean;
}

export interface ScoreBreakdown {
  baseScore: number;
  bossBonus: number;
  speedBonus: number;
  armyBonus: number;
  noUndoBonus: number;
  streakMult: number;
  total: number;
}

export const RANK_TIERS: RankTierInfo[] = [
  {
    id: 'bronze',
    name: 'Đồng',
    badge: '🥉',
    minLevel: 1,
    aiDepth: 1,
    toleranceCp: 95,
    freeUndos: 2,
    freeHints: 1,
    losePenalty: 0,
  },
  {
    id: 'silver',
    name: 'Bạc',
    badge: '🥈',
    minLevel: 4,
    aiDepth: 2,
    toleranceCp: 55,
    freeUndos: 2,
    freeHints: 1,
    losePenalty: 0,
  },
  {
    id: 'gold',
    name: 'Vàng',
    badge: '🥇',
    minLevel: 7,
    aiDepth: 2,
    toleranceCp: 22,
    freeUndos: 2,
    freeHints: 1,
    losePenalty: 120,
  },
  {
    id: 'platinum',
    name: 'Bạch Kim',
    badge: '💎',
    minLevel: 10,
    aiDepth: 3,
    toleranceCp: 12,
    freeUndos: 1,
    freeHints: 1,
    losePenalty: 180,
  },
  {
    id: 'grandmaster',
    name: 'Đại Kỳ Thánh',
    badge: '👑',
    minLevel: 13,
    aiDepth: 3,
    toleranceCp: 0,
    freeUndos: 0,
    freeHints: 0,
    losePenalty: 250,
  },
];

const DYNASTY_ORDER: DynastyKey[] = ['so', 'tamquoc', 'han', 'daiviet'];

const BOSS_TITLES: Record<DynastyKey, string> = {
  so: 'BOSS • Tây Sở Bá Vương Hạng Vũ',
  tamquoc: 'BOSS • Võ Thánh Quan Vân Trường',
  han: 'BOSS • Binh Tiên Hàn Tín',
  daiviet: 'BOSS • Quốc Công Tiết Chế',
};

export function getTierForLevel(level: number): RankTierInfo {
  let chosen = RANK_TIERS[0];
  for (const t of RANK_TIERS) {
    if (level >= t.minLevel) chosen = t;
  }
  return chosen;
}

export function getRankedStageConfig(level: number, playerDynasty: DynastyKey): RankedStageConfig {
  const tier = getTierForLevel(level);
  const isBoss = level % 3 === 0;
  let opp = DYNASTY_ORDER[(level - 1) % DYNASTY_ORDER.length];
  if (opp === playerDynasty) {
    opp = DYNASTY_ORDER[ level % DYNASTY_ORDER.length ];
  }
  const opponentTitle = isBoss ? BOSS_TITLES[opp] : `Ải ${level} • Kỳ Thủ ${tier.name}`;
  return { level, tier, opponentDynasty: opp, opponentTitle, isBoss };
}

export function calculateRankedVictoryScore(params: {
  level: number;
  isBoss: boolean;
  totalMoves: number;
  armyBonus: number;
  usedUndos: number;
  newStreak: number;
}): ScoreBreakdown {
  const baseScore = 500 + params.level * 160;
  const bossBonus = params.isBoss ? Math.round(baseScore * 0.5) : 0;
  const speedBonus = params.totalMoves <= 32 ? 400 : params.totalMoves <= 52 ? 200 : 0;
  const armyBonus = params.armyBonus;
  const noUndoBonus = params.usedUndos === 0 ? 250 : 0;
  const streakMult =
    params.newStreak >= 5 ? 2.0 : params.newStreak >= 3 ? 1.5 : params.newStreak >= 2 ? 1.2 : 1.0;

  const subtotal = baseScore + bossBonus + speedBonus + armyBonus + noUndoBonus;
  const total = Math.round(subtotal * streakMult);
  return { baseScore, bossBonus, speedBonus, armyBonus, noUndoBonus, streakMult, total };
}
