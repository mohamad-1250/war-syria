export type MissionPeriod = "daily" | "weekly" | "monthly";

export const missionDefinitions = [
  {
    id: "daily-battles",
    period: "daily",
    title: "اضرب في المعارك 3 مرات",
    target: 3,
    rewardXp: 40,
    rewardCoins: 35,
  },
  {
    id: "daily-company",
    period: "daily",
    title: "اعمل في شركة مرة واحدة",
    target: 1,
    rewardXp: 30,
    rewardCoins: 25,
  },
  {
    id: "daily-politics",
    period: "daily",
    title: "صوّت على قانون أو انتخابات",
    target: 1,
    rewardXp: 25,
    rewardCoins: 20,
  },
  {
    id: "weekly-damage",
    period: "weekly",
    title: "ألحق 1,500 ضرر إجمالي",
    target: 1500,
    rewardXp: 150,
    rewardCoins: 120,
  },
  {
    id: "weekly-production",
    period: "weekly",
    title: "اجمع 150 نقطة إنتاج PP",
    target: 150,
    rewardXp: 120,
    rewardCoins: 100,
  },
  {
    id: "weekly-capture",
    period: "weekly",
    title: "شارك بحسم السيطرة على ناحية",
    target: 1,
    rewardXp: 200,
    rewardCoins: 150,
  },
  {
    id: "monthly-level-five",
    period: "monthly",
    title: "وصل للمستوى Lv.5",
    target: 5,
    rewardXp: 400,
    rewardCoins: 300,
  },
  {
    id: "monthly-daily-missions",
    period: "monthly",
    title: "أكمل 5 مهام يومية",
    target: 5,
    rewardXp: 350,
    rewardCoins: 250,
  },
  {
    id: "monthly-upgrade",
    period: "monthly",
    title: "طوّر محرك شركة أو مهارة هجوم",
    target: 1,
    rewardXp: 250,
    rewardCoins: 200,
  },
] as const;

export type MissionId = (typeof missionDefinitions)[number]["id"];

export type MissionProgressState = {
  periodKeys: Record<MissionPeriod, string>;
  progress: Record<MissionId, number>;
  claimed: Record<MissionId, boolean>;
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
  const progress = Object.fromEntries(
    missionDefinitions.map((mission) => [
      mission.id,
      mission.id === "monthly-level-five" ? Math.min(level, 5) : 0,
    ]),
  ) as Record<MissionId, number>;
  const claimed = Object.fromEntries(
    missionDefinitions.map((mission) => [mission.id, false]),
  ) as Record<MissionId, boolean>;
  return { progress, claimed };
}

export function createMissionProgress(
  timestamp: number,
  level: number,
): MissionProgressState {
  return {
    periodKeys: missionPeriodKeys(timestamp),
    ...emptyProgress(level),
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
  if (
    !isRecord(value) ||
    !isRecord(value.periodKeys) ||
    !isRecord(value.progress) ||
    !isRecord(value.claimed)
  ) {
    return fresh;
  }

  for (const mission of missionDefinitions) {
    if (value.periodKeys[mission.period] !== fresh.periodKeys[mission.period]) {
      continue;
    }
    const progress = value.progress[mission.id];
    const claimed = value.claimed[mission.id];
    if (typeof progress === "number" && Number.isFinite(progress)) {
      fresh.progress[mission.id] = Math.min(
        mission.target,
        Math.max(0, progress),
      );
    }
    if (typeof claimed === "boolean") {
      fresh.claimed[mission.id] = claimed;
    }
  }
  fresh.progress["monthly-level-five"] = Math.min(level, 5);
  return fresh;
}

export function advanceMissionProgress(
  current: MissionProgressState | null,
  missionId: MissionId,
  amount: number,
  timestamp: number,
  level: number,
): MissionProgressState {
  const next = restoreMissionProgress(current, timestamp, level);
  const mission = missionDefinitions.find(({ id }) => id === missionId);
  if (!mission) return next;
  next.progress[missionId] = Math.min(
    mission.target,
    next.progress[missionId] + Math.max(0, amount),
  );
  return next;
}

export function countClaimableMissions(
  state: MissionProgressState | null,
) {
  if (!state) return 0;
  return missionDefinitions.filter(
    ({ id, target }) => !state.claimed[id] && state.progress[id] >= target,
  ).length;
}

