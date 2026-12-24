export type WeaponTier = "standard" | "assault" | "precision";
export type AmmoTier = "none" | "light" | "medium" | "heavy";

export type CombatStats = {
  skill: number;
  weaponAttack: number;
  precision: number;
  critChance: number;
  critDamage: number;
  armor: number;
  dodge: number;
  rankMultiplier: number;
  battleBonus: number;
};

export type CombatHit = {
  kind: "miss" | "dodge" | "hit" | "critical";
  damage: number;
  healthCost: number;
};

export const ammoOptions: Record<
  AmmoTier,
  { label: string; multiplier: number; cost: number }
> = {
  none: { label: "بدون", multiplier: 0, cost: 0 },
  light: { label: "خفيفة", multiplier: 0.1, cost: 1 },
  medium: { label: "متوسطة", multiplier: 0.2, cost: 2 },
  heavy: { label: "ثقيلة", multiplier: 0.4, cost: 4 },
};

export const weaponOptions: Record<
  WeaponTier,
  { label: string; bonus: number; cost: number }
> = {
  standard: { label: "بندقية", bonus: 0, cost: 0 },
  assault: { label: "هجومية", bonus: 8, cost: 3 },
  precision: { label: "دقيقة", bonus: 14, cost: 6 },
};

export function resolveCombatHit(
  stats: CombatStats,
  ammo: AmmoTier,
  random = Math.random,
): CombatHit {
  const precision = Math.max(0, stats.precision);
  const baseAttack =
    stats.skill +
    stats.weaponAttack +
    Math.max(0, precision - 100) * 4;
  const dodgeChance =
    Math.max(0, stats.dodge) / (Math.max(0, stats.dodge) + 40);
  if (random() < dodgeChance) {
    return { kind: "dodge", damage: 0, healthCost: 0 };
  }
  const miss = random() * 100 >= Math.min(100, precision);

  const effectiveArmor = Math.min(
    0.95,
    Math.max(0, stats.armor) / (Math.max(0, stats.armor) + 40),
  );
  const healthCost = Math.max(1, Math.ceil(10 * (1 - effectiveArmor)));
  const ammoMultiplier = ammoOptions[ammo].multiplier;
  const rawDamage =
    baseAttack *
    (1 + ammoMultiplier) *
    Math.max(0, stats.rankMultiplier) *
    Math.max(0, 1 + stats.battleBonus / 100);
  if (miss) {
    return {
      kind: "miss",
      damage: Math.max(1, Math.round(rawDamage * 0.5)),
      healthCost,
    };
  }

  const critChance = Math.min(100, Math.max(0, stats.critChance));
  const critical = random() * 100 < critChance;
  const critDamage =
    Math.max(0, stats.critDamage) +
    Math.max(0, stats.critChance - 100) * 4;
  return {
    kind: critical ? "critical" : "hit",
    damage: Math.max(
      1,
      Math.round(rawDamage * (critical ? 1 + critDamage / 100 : 1)),
    ),
    healthCost,
  };
}
