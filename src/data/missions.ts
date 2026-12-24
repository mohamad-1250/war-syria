export type MissionPeriod = "daily" | "weekly" | "monthly";

export type MissionAction =
  | "battle-hit"
  | "battle-damage"
  | "uprising"
  | "round-win"
  | "ammo"
  | "training"
  | "heal"
  | "vote"
  | "case"
  | "login"
  | "company"
  | "production"
  | "capture"
  | "level"
  | "daily-claim"
  | "bunker"
  | "chat";

export type MissionVariant = {
  title: string;
  target: number;
  action: MissionAction;
};

type MissionDefinition = MissionVariant & {
  id: string;
  period: MissionPeriod;
  rewardXp: number;
  rewardCoins: number;
  variants: MissionVariant[];
};

const definitions: MissionDefinition[] = [
  {
    id: "daily-battles",
    period: "daily",
    title: "أصب 3 مرات في المعارك",
    target: 3,
    action: "battle-hit",
    rewardXp: 10,
    rewardCoins: 10,
    variants: [
      { title: "أصب 5 مرات في المعارك", target: 5, action: "battle-hit" },
      { title: "ألحق 100 ضرر في المعارك", target: 100, action: "battle-damage" },
    ],
  },
  {
    id: "daily-company",
    period: "daily",
    title: "اعمل في شركة مرة واحدة",
    target: 1,
    action: "company",
    rewardXp: 10,
    rewardCoins: 10,
    variants: [
      { title: "ادعم تحصيناً مرة واحدة", target: 1, action: "bunker" },
      { title: "اجمع 20 نقطة إنتاج", target: 20, action: "production" },
    ],
  },
  {
    id: "daily-politics",
    period: "daily",
    title: "صوّت على قانون أو انتخابات",
    target: 1,
    action: "vote",
    rewardXp: 10,
    rewardCoins: 10,
    variants: [
      { title: "شارك في تصويتين سياسيين", target: 2, action: "vote" },
      { title: "افتح دردشة الفصيل", target: 1, action: "chat" },
    ],
  },
  {
    id: "daily-damage",
    period: "daily",
    title: "ألحق 250 ضرراً إجمالياً",
    target: 250,
    action: "battle-damage",
    rewardXp: 10,
    rewardCoins: 10,
    variants: [
      { title: "ألحق 400 ضرر إجمالي", target: 400, action: "battle-damage" },
      { title: "أصب 8 مرات في المعارك", target: 8, action: "battle-hit" },
    ],
  },
  {
    id: "daily-ammo",
    period: "daily",
    title: "استخدم الذخيرة 3 مرات",
    target: 3,
    action: "ammo",
    rewardXp: 10,
    rewardCoins: 10,
    variants: [
      { title: "استخدم الذخيرة 5 مرات", target: 5, action: "ammo" },
      { title: "اربح جولة معركة", target: 1, action: "round-win" },
    ],
  },
  {
    id: "daily-heal",
    period: "daily",
    title: "استعد الصحة بالطعام مرة",
    target: 1,
    action: "heal",
    rewardXp: 10,
    rewardCoins: 10,
    variants: [
      { title: "استعد الصحة بالطعام مرتين", target: 2, action: "heal" },
      { title: "افتح صندوقاً واحداً", target: 1, action: "case" },
    ],
  },
  {
    id: "daily-case",
    period: "daily",
    title: "افتح صندوقاً واحداً",
    target: 1,
    action: "case",
    rewardXp: 10,
    rewardCoins: 10,
    variants: [
      { title: "افتح صندوقين", target: 2, action: "case" },
      { title: "سجّل دخولك اليوم", target: 1, action: "login" },
    ],
  },
  {
    id: "daily-login",
    period: "daily",
    title: "تحقّق من تسجيل الدخول اليومي",
    target: 1,
    action: "login",
    rewardXp: 10,
    rewardCoins: 10,
    variants: [
      { title: "ادخل دردشة الفصيل", target: 1, action: "chat" },
      { title: "اعمل في شركة مرة", target: 1, action: "company" },
    ],
  },
  {
    id: "daily-chat",
    period: "daily",
    title: "افتح دردشة الفصيل",
    target: 1,
    action: "chat",
    rewardXp: 10,
    rewardCoins: 10,
    variants: [
      { title: "صوّت على قانون أو انتخابات", target: 1, action: "vote" },
      { title: "ادعم تحصيناً واحداً", target: 1, action: "bunker" },
    ],
  },
  {
    id: "daily-bunker",
    period: "daily",
    title: "ابنِ أو ادعم تحصيناً عسكرياً",
    target: 1,
    action: "bunker",
    rewardXp: 10,
    rewardCoins: 10,
    variants: [
      { title: "ادعم التحصينات مرتين", target: 2, action: "bunker" },
      { title: "استخدم الذخيرة 4 مرات", target: 4, action: "ammo" },
    ],
  },
  {
    id: "weekly-damage",
    period: "weekly",
    title: "ألحق 1,500 ضرر إجمالي",
    target: 1500,
    action: "battle-damage",
    rewardXp: 50,
    rewardCoins: 25,
    variants: [
      { title: "ألحق 2,500 ضرر إجمالي", target: 2500, action: "battle-damage" },
      { title: "أصب 35 مرة في المعارك", target: 35, action: "battle-hit" },
    ],
  },
  {
    id: "weekly-production",
    period: "weekly",
    title: "اجمع 150 نقطة إنتاج",
    target: 150,
    action: "production",
    rewardXp: 50,
    rewardCoins: 25,
    variants: [
      { title: "اجمع 250 نقطة إنتاج", target: 250, action: "production" },
      { title: "اعمل في شركة 10 مرات", target: 10, action: "company" },
    ],
  },
  {
    id: "weekly-capture",
    period: "weekly",
    title: "ساهم في حسم السيطرة على ناحية",
    target: 1,
    action: "capture",
    rewardXp: 50,
    rewardCoins: 25,
    variants: [
      { title: "ساهم في حسم السيطرة على ناحيتين", target: 2, action: "capture" },
      { title: "اربح 3 جولات معركة", target: 3, action: "round-win" },
    ],
  },
  {
    id: "weekly-uprising",
    period: "weekly",
    title: "أطلق انتفاضتين",
    target: 2,
    action: "uprising",
    rewardXp: 50,
    rewardCoins: 25,
    variants: [
      { title: "أطلق 4 انتفاضات", target: 4, action: "uprising" },
      { title: "ادعم التحصينات 5 مرات", target: 5, action: "bunker" },
    ],
  },
  {
    id: "weekly-rounds",
    period: "weekly",
    title: "اربح 3 جولات معركة",
    target: 3,
    action: "round-win",
    rewardXp: 50,
    rewardCoins: 25,
    variants: [
      { title: "اربح 6 جولات معركة", target: 6, action: "round-win" },
      { title: "أصب 25 مرة في المعارك", target: 25, action: "battle-hit" },
    ],
  },
  {
    id: "weekly-ammo",
    period: "weekly",
    title: "استخدم الذخيرة 15 مرة",
    target: 15,
    action: "ammo",
    rewardXp: 50,
    rewardCoins: 25,
    variants: [
      { title: "استخدم الذخيرة 25 مرة", target: 25, action: "ammo" },
      { title: "ألحق 1,000 ضرر", target: 1000, action: "battle-damage" },
    ],
  },
  {
    id: "weekly-training",
    period: "weekly",
    title: "درّب مهارات القتال 3 مرات",
    target: 3,
    action: "training",
    rewardXp: 50,
    rewardCoins: 25,
    variants: [
      { title: "درّب مهارات القتال 5 مرات", target: 5, action: "training" },
      { title: "شارك في 5 تصويتات", target: 5, action: "vote" },
    ],
  },
  {
    id: "weekly-heal",
    period: "weekly",
    title: "استخدم الطعام للعلاج 5 مرات",
    target: 5,
    action: "heal",
    rewardXp: 50,
    rewardCoins: 25,
    variants: [
      { title: "استخدم الطعام للعلاج 8 مرات", target: 8, action: "heal" },
      { title: "افتح 5 صناديق", target: 5, action: "case" },
    ],
  },
  {
    id: "weekly-vote",
    period: "weekly",
    title: "شارك في 5 تصويتات سياسية",
    target: 5,
    action: "vote",
    rewardXp: 50,
    rewardCoins: 25,
    variants: [
      { title: "شارك في 8 تصويتات سياسية", target: 8, action: "vote" },
      { title: "افتح دردشة الفصيل 5 مرات", target: 5, action: "chat" },
    ],
  },
  {
    id: "weekly-bunker",
    period: "weekly",
    title: "ادعم قاعدة أو ملجأ 3 مرات",
    target: 3,
    action: "bunker",
    rewardXp: 50,
    rewardCoins: 25,
    variants: [
      { title: "ادعم قاعدة أو ملجأ 6 مرات", target: 6, action: "bunker" },
      { title: "أطلق 3 انتفاضات", target: 3, action: "uprising" },
    ],
  },
  {
    id: "monthly-level-five",
    period: "monthly",
    title: "وصل إلى المستوى Lv.5",
    target: 5,
    action: "level",
    rewardXp: 100,
    rewardCoins: 50,
    variants: [
      { title: "وصل إلى المستوى Lv.8", target: 8, action: "level" },
      { title: "أكمل 10 مهام يومية", target: 10, action: "daily-claim" },
    ],
  },
  {
    id: "monthly-daily-missions",
    period: "monthly",
    title: "استلم 5 مكافآت مهام يومية",
    target: 5,
    action: "daily-claim",
    rewardXp: 100,
    rewardCoins: 50,
    variants: [
      { title: "استلم 10 مكافآت مهام يومية", target: 10, action: "daily-claim" },
      { title: "شارك في 20 تصويتاً", target: 20, action: "vote" },
    ],
  },
  {
    id: "monthly-upgrade",
    period: "monthly",
    title: "طوّر مهاراتك القتالية مرة",
    target: 1,
    action: "training",
    rewardXp: 100,
    rewardCoins: 50,
    variants: [
      { title: "طوّر مهاراتك القتالية 3 مرات", target: 3, action: "training" },
      { title: "اجمع 1,000 نقطة إنتاج", target: 1000, action: "production" },
    ],
  },
  {
    id: "monthly-uprising",
    period: "monthly",
    title: "أطلق 10 انتفاضات",
    target: 10,
    action: "uprising",
    rewardXp: 100,
    rewardCoins: 50,
    variants: [
      { title: "أطلق 15 انتفاضة", target: 15, action: "uprising" },
      { title: "ساهم في السيطرة على 5 نواحٍ", target: 5, action: "capture" },
    ],
  },
  {
    id: "monthly-rounds",
    period: "monthly",
    title: "اربح 15 جولة معركة",
    target: 15,
    action: "round-win",
    rewardXp: 100,
    rewardCoins: 50,
    variants: [
      { title: "اربح 25 جولة معركة", target: 25, action: "round-win" },
      { title: "ألحق 10,000 ضرر", target: 10000, action: "battle-damage" },
    ],
  },
  {
    id: "monthly-ammo",
    period: "monthly",
    title: "استخدم الذخيرة 50 مرة",
    target: 50,
    action: "ammo",
    rewardXp: 100,
    rewardCoins: 50,
    variants: [
      { title: "استخدم الذخيرة 75 مرة", target: 75, action: "ammo" },
      { title: "أصب 100 مرة في المعارك", target: 100, action: "battle-hit" },
    ],
  },
  {
    id: "monthly-cases",
    period: "monthly",
    title: "افتح 10 صناديق",
    target: 10,
    action: "case",
    rewardXp: 100,
    rewardCoins: 50,
    variants: [
      { title: "افتح 20 صندوقاً", target: 20, action: "case" },
      { title: "استخدم الطعام للعلاج 20 مرة", target: 20, action: "heal" },
    ],
  },
  {
    id: "monthly-chat",
    period: "monthly",
    title: "افتح دردشة الفصيل 10 مرات",
    target: 10,
    action: "chat",
    rewardXp: 100,
    rewardCoins: 50,
    variants: [
      { title: "افتح دردشة الفصيل 20 مرة", target: 20, action: "chat" },
      { title: "شارك في 20 تصويتاً", target: 20, action: "vote" },
    ],
  },
  {
    id: "monthly-bunker",
    period: "monthly",
    title: "ادعم قاعدة أو ملجأ 10 مرات",
    target: 10,
    action: "bunker",
    rewardXp: 100,
    rewardCoins: 50,
    variants: [
      { title: "ادعم قاعدة أو ملجأ 20 مرة", target: 20, action: "bunker" },
      { title: "اجمع 1,000 نقطة إنتاج", target: 1000, action: "production" },
    ],
  },
  {
    id: "monthly-company",
    period: "monthly",
    title: "اعمل في شركة 30 مرة",
    target: 30,
    action: "company",
    rewardXp: 100,
    rewardCoins: 50,
    variants: [
      { title: "اعمل في شركة 50 مرة", target: 50, action: "company" },
      { title: "ادعم قاعدة أو ملجأ 15 مرة", target: 15, action: "bunker" },
    ],
  },
];

export const missionDefinitions = definitions as readonly MissionDefinition[];
export type MissionId = (typeof missionDefinitions)[number]["id"];

export type MissionProgressState = {
  periodKeys: Record<MissionPeriod, string>;
  progress: Record<string, number>;
  claimed: Record<string, boolean>;
  variants: Record<string, number>;
  rerolls: Record<MissionPeriod, number>;
  bonusClaimed: Record<MissionPeriod, boolean>;
};

export const missionSetRewards: Record<
  MissionPeriod,
  { count: number; xp: number; gold: number; cases: number; goldenCases: number }
> = {
  daily: { count: 7, xp: 100, gold: 10, cases: 1, goldenCases: 0 },
  weekly: { count: 7, xp: 500, gold: 30, cases: 3, goldenCases: 0 },
  monthly: { count: 7, xp: 1000, gold: 50, cases: 0, goldenCases: 5 },
};

export const periodLabels: Record<MissionPeriod, string> = {
  daily: "يومية",
  weekly: "أسبوعية",
  monthly: "شهرية",
};

export function missionPeriodKeys(timestamp: number): Record<MissionPeriod, string> {
  const date = new Date(timestamp);
  const day = date.toISOString().slice(0, 10);
  const monday = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  const mondayOffset = (monday.getUTCDay() + 6) % 7;
  monday.setUTCDate(monday.getUTCDate() - mondayOffset);
  return {
    daily: day,
    weekly: monday.toISOString().slice(0, 10),
    monthly: day.slice(0, 7),
  };
}

function emptyProgress(level: number) {
  const progress: Record<string, number> = {};
  const claimed: Record<string, boolean> = {};
  const variants: Record<string, number> = {};
  for (const mission of missionDefinitions) {
    progress[mission.id] = mission.id === "monthly-level-five"
      ? Math.min(level, 5)
      : 0;
    claimed[mission.id] = false;
    variants[mission.id] = 0;
  }
  return { progress, claimed, variants };
}

export function createMissionProgress(
  timestamp: number,
  level: number,
): MissionProgressState {
  return {
    periodKeys: missionPeriodKeys(timestamp),
    ...emptyProgress(level),
    rerolls: { daily: 0, weekly: 0, monthly: 0 },
    bonusClaimed: { daily: false, weekly: false, monthly: false },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function restoreMissionProgress(
  value: unknown,
  timestamp: number,
  level: number,
): MissionProgressState {
  const fresh = createMissionProgress(timestamp, level);
  if (!isRecord(value) || !isRecord(value.periodKeys)) return fresh;
  for (const period of ["daily", "weekly", "monthly"] as const) {
    if (value.periodKeys[period] !== fresh.periodKeys[period]) continue;
    const progress = isRecord(value.progress) ? value.progress : {};
    const claimed = isRecord(value.claimed) ? value.claimed : {};
    const variants = isRecord(value.variants) ? value.variants : {};
    const rerolls = isRecord(value.rerolls) ? value.rerolls : {};
    const bonusClaimed = isRecord(value.bonusClaimed) ? value.bonusClaimed : {};
    for (const mission of missionDefinitions) {
      if (mission.period !== period) continue;
      const progressValue = progress[mission.id];
      const claimedValue = claimed[mission.id];
      const variantValue = variants[mission.id];
      if (typeof progressValue === "number" && Number.isFinite(progressValue)) {
        fresh.progress[mission.id] = Math.max(0, progressValue);
      }
      if (typeof claimedValue === "boolean") fresh.claimed[mission.id] = claimedValue;
      if (typeof variantValue === "number" && Number.isInteger(variantValue)) {
        fresh.variants[mission.id] = Math.min(
          mission.variants.length,
          Math.max(0, variantValue),
        );
      }
    }
    const rerollValue = rerolls[period];
    if (typeof rerollValue === "number" && Number.isInteger(rerollValue)) {
      fresh.rerolls[period] = Math.max(0, rerollValue);
    }
    if (typeof bonusClaimed[period] === "boolean") {
      fresh.bonusClaimed[period] = bonusClaimed[period];
    }
  }
  const levelMission = missionDefinitions.find(
    (mission) => mission.id === "monthly-level-five",
  );
  if (levelMission) {
    fresh.progress[levelMission.id] = Math.min(
      level,
      getMissionVariant(levelMission, fresh).target,
    );
  }
  return fresh;
}

export function getMissionVariant(
  mission: MissionDefinition,
  state: MissionProgressState | null,
): MissionVariant {
  const index = state?.variants[mission.id] ?? 0;
  return index === 0 ? mission : mission.variants[index - 1] ?? mission;
}

export function advanceMissionAction(
  current: MissionProgressState | null,
  action: MissionAction,
  amount: number,
  timestamp: number,
  level: number,
): MissionProgressState {
  const next = restoreMissionProgress(current, timestamp, level);
  for (const mission of missionDefinitions) {
    if (getMissionVariant(mission, next).action !== action) continue;
    const variant = getMissionVariant(mission, next);
    next.progress[mission.id] = Math.min(
      variant.target,
      next.progress[mission.id] + Math.max(0, amount),
    );
  }
  return next;
}

export function countCompletedMissions(
  state: MissionProgressState | null,
  period: MissionPeriod,
): number {
  if (!state) return 0;
  return missionDefinitions.filter((mission) => {
    if (mission.period !== period) return false;
    return state.progress[mission.id] >= getMissionVariant(mission, state).target;
  }).length;
}

export function countClaimableMissions(
  state: MissionProgressState | null,
): number {
  if (!state) return 0;
  const missionRewards = missionDefinitions.filter((mission) => {
    const target = getMissionVariant(mission, state).target;
    return !state.claimed[mission.id] && state.progress[mission.id] >= target;
  }).length;
  const setRewards = (["daily", "weekly", "monthly"] as const).filter(
    (period) =>
      !state.bonusClaimed[period] &&
      countCompletedMissions(state, period) >= missionSetRewards[period].count,
  ).length;
  return missionRewards + setRewards;
}
