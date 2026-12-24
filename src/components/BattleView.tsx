"use client";

import { useEffect, useRef, useState } from "react";
import {
  Activity,
  Bandage,
  Building2,
  Coins,
  Crosshair,
  PackageOpen,
  Shield,
  Swords,
  Target,
  Zap,
} from "lucide-react";
import {
  ammoOptions,
  weaponOptions,
  type AmmoTier,
  type CombatStats,
  type WeaponTier,
} from "../data/combat";
import type { Faction, FactionId } from "../data/factions";
import type { MapRegionSummary } from "../data/game-types";
import FactionFlagPreview from "./FactionFlagPreview";

export type BattleRoundState = {
  round: number;
  attackerPool: number;
  defenderPool: number;
  attackerWins: number;
  defenderWins: number;
  defenderDamage: number;
  ended: boolean;
};

export type FighterScore = {
  name: string;
  damage: number;
  factionId: FactionId;
};

export default function BattleView({
  health,
  attacks,
  damage,
  coins,
  enemyHealth,
  regions,
  targetRegionId,
  playerFactionId,
  activeBattle,
  factions,
  stats,
  battleState,
  feedback,
  patrioticBonus,
  resistanceBonus,
  bunkerBonus,
  supplyPenalty,
  fighters,
  onSelectTarget,
  onAttack,
  onDefenderTick,
  onHeal,
  onTrain,
  onSupport,
  onOpenCase,
  onOpenChat,
}: {
  health: number;
  attacks: number;
  damage: number;
  coins: number;
  enemyHealth: number;
  regions: (MapRegionSummary & { controllerId: FactionId })[];
  targetRegionId: string;
  playerFactionId: FactionId;
  activeBattle: { regionId: string; attackerFactionId: FactionId } | null;
  factions: Faction[];
  stats: CombatStats;
  battleState: BattleRoundState;
  feedback: string;
  patrioticBonus: number;
  resistanceBonus: number;
  bunkerBonus: number;
  supplyPenalty: number;
  fighters: { attackers: FighterScore[]; defenders: FighterScore[] };
  onSelectTarget: (regionId: string) => void;
  onAttack: (weapon: WeaponTier, ammo: AmmoTier, hits: 1 | 5) => void;
  onDefenderTick: () => void;
  onHeal: () => void;
  onTrain: () => void;
  onSupport: () => void;
  onOpenCase: () => void;
  onOpenChat: () => void;
}) {
  const tickCallback = useRef(onDefenderTick);
  const [weapon, setWeapon] = useState<WeaponTier>("standard");
  const [ammo, setAmmo] = useState<AmmoTier>("none");
  const [tickProgress, setTickProgress] = useState(0);
  const attackerFactionId =
    activeBattle?.regionId === targetRegionId
      ? activeBattle.attackerFactionId
      : playerFactionId;
  const attacker = factions.find(({ id }) => id === attackerFactionId);
  const selectedRegion = regions.find(({ id }) => id === targetRegionId);
  const defender = factions.find(
    ({ id }) => id === selectedRegion?.controllerId,
  );
  useEffect(() => {
    tickCallback.current = onDefenderTick;
  }, [onDefenderTick]);

  useEffect(() => {
    if (!activeBattle || battleState.ended) return;
    const interval = window.setInterval(() => tickCallback.current(), 6000);
    return () => window.clearInterval(interval);
  }, [activeBattle, battleState.ended, targetRegionId]);

  useEffect(() => {
    const startedAt = Date.now();
    const interval = window.setInterval(() => {
      setTickProgress(((Date.now() - startedAt) % 6000) / 60);
    }, 100);
    return () => window.clearInterval(interval);
  }, [targetRegionId]);

  const currentWeaponCost = weaponOptions[weapon].cost + ammoOptions[ammo].cost;
  const hitHealthCost = Math.max(
    1,
    Math.ceil(
      10 *
        (1 -
          Math.min(
            0.95,
            Math.max(0, stats.armor) / (Math.max(0, stats.armor) + 40),
          )),
    ),
  );
  const maxDamage = 300;
  const attackerPercent = Math.min(
    100,
    (battleState.attackerPool / maxDamage) * 100,
  );
  const defenderPercent = Math.min(
    100,
    (battleState.defenderPool / maxDamage) * 100,
  );
  const canFight =
    Boolean(activeBattle) &&
    !battleState.ended &&
    health >= 1 &&
    coins >= currentWeaponCost;
  const canBurst =
    canFight &&
    health >= hitHealthCost * 5 &&
    coins >= currentWeaponCost * 5;

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">
            <span className="eyebrow-dot" />
            القيادة العسكرية
          </p>
          <h1 className="page-title">المعارك والهجوم</h1>
          <p className="page-description">
            الأفضل من 3 جولات · أول طرف يحسم جولتين يسيطر على الناحية.
          </p>
        </div>
      </div>
      <div className="section-stack">
        <section className="panel">
          <div className="panel-heading">
            <div className="panel-title-wrap">
              <span className="panel-icon">
                <Swords size={17} aria-hidden="true" />
              </span>
              <div>
                <h2 className="panel-title">المواجهة الجارية</h2>
                <p className="panel-subtitle">
                  {selectedRegion?.name ?? "اختر ناحية"} · الجولة{" "}
                  {Math.min(battleState.round, 3).toLocaleString("ar")} من 3
                </p>
              </div>
            </div>
            <span className="subtle-chip">
              <span className="status-dot" />
              {battleState.ended ? "انتهت" : activeBattle ? "نشطة" : "بانتظار الهجوم"}
            </span>
          </div>
          <div className="panel-body">
            <div className="battle-round-score">
              <div className="battle-side">
                {attacker && <FactionFlagPreview faction={attacker} />}
                <span>{attacker?.name ?? "قوات المهاجم"}</span>
              </div>
              <strong>
                {battleState.attackerWins.toLocaleString("ar")} -{" "}
                {battleState.defenderWins.toLocaleString("ar")}
              </strong>
              <div className="battle-side defender">
                <span>{defender?.name ?? "قوات المدافع"}</span>
                {defender && <FactionFlagPreview faction={defender} />}
              </div>
            </div>
            <div className="battle-round-pips" aria-label="الجولات المحسومة">
              {[0, 1, 2].map((index) => (
                <span
                  key={index}
                  className={
                    index < battleState.attackerWins
                      ? "attacker"
                      : index < battleState.attackerWins + battleState.defenderWins
                        ? "defender"
                        : ""
                  }
                />
              ))}
            </div>
            <div className="battle-terrain">
              <div className="battle-terrain-labels">
                <span>المهاجم · {battleState.attackerPool}/300</span>
                <span>المدافع · {battleState.defenderPool}/300</span>
              </div>
              <div
                className="battle-terrain-track"
                role="progressbar"
                aria-label="تقدم الضرر في الجولة"
                aria-valuemin={0}
                aria-valuemax={300}
                aria-valuenow={Math.max(
                  battleState.attackerPool,
                  battleState.defenderPool,
                )}
              >
                <span
                  className="terrain-attacker"
                  style={{ width: `${attackerPercent / 2}%` }}
                />
                <span
                  className="terrain-defender"
                  style={{ width: `${defenderPercent / 2}%` }}
                />
                <i />
              </div>
              <div className="battle-terrain-key">
                <span>أرض المعركة · الهدف 300 نقطة</span>
                <span>تتجدد نقاط الجولة عند الحسم</span>
              </div>
              <div className="battle-tick-track" aria-label="تقدم نبضة المعركة">
                <span style={{ width: `${tickProgress}%` }} />
              </div>
            </div>
            <div className="battle-bonus-chips">
              <span className="bonus-patriotic">وطني +{patrioticBonus}%</span>
              <span className="bonus-resistance">
                مقاومة {Math.round(resistanceBonus / 0.3)}% · +{resistanceBonus}%
              </span>
              <span className="bonus-bunker">قاعدة / ملجأ +{bunkerBonus}%</span>
              <span className={supplyPenalty ? "bonus-supply penalty" : "bonus-supply"}>
                قطع الإمداد {supplyPenalty ? `−${supplyPenalty}%` : "0%"}
              </span>
            </div>
            <div className="battle-resistance-track" aria-label="مستوى المقاومة">
              <span style={{ width: `${(resistanceBonus / 30) * 100}%` }} />
            </div>
            <div className="battle-main-grid">
              <div className="battle-scene">
                <span className="scene-label">
                  <Crosshair size={13} aria-hidden="true" />
                  {activeBattle && attackerFactionId !== playerFactionId
                    ? "انتفاضة نشطة"
                    : "جبهة متحركة"}
                </span>
                <h3 className="scene-title">{selectedRegion?.name ?? "اختر ناحية"}</h3>
                <p className="scene-caption">
                  صحتك {health}/100 · الضرر التراكمي {damage.toLocaleString("ar")}
                </p>
                {feedback && (
                  <p className="battle-hit-feedback" role="status">
                    {feedback}
                  </p>
                )}
                <div className="battle-life-bars">
                  <span>قوة الجولة</span>
                  <div className="meter-track">
                    <div
                      className="meter-fill enemy"
                      style={{ width: `${Math.max(0, enemyHealth)}%` }}
                    />
                  </div>
                </div>
              </div>
              <div className="battle-info">
                <label className="battle-target-field">
                  <span>هدف المعركة · ADM3</span>
                  <select
                    value={targetRegionId}
                    onChange={(event) => onSelectTarget(event.target.value)}
                    disabled={regions.length === 0}
                  >
                    {regions.map((region) => (
                      <option key={region.id} value={region.id}>
                        {region.name} ·{" "}
                        {region.controllerId === playerFactionId ? "حليف" : "خصم"}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="combat-selectors">
                  <label>
                    <span>السلاح</span>
                    <select
                      value={weapon}
                      onChange={(event) => setWeapon(event.target.value as WeaponTier)}
                    >
                      {Object.entries(weaponOptions).map(([key, option]) => (
                        <option key={key} value={key}>
                          {option.label} · +{option.bonus} هجوم · {option.cost} عملة
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>الذخيرة</span>
                    <select
                      value={ammo}
                      onChange={(event) => setAmmo(event.target.value as AmmoTier)}
                    >
                      {Object.entries(ammoOptions).map(([key, option]) => (
                        <option key={key} value={key}>
                          {option.label} · +{Math.round(option.multiplier * 100)}% ·{" "}
                          {option.cost} عملة
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="combat-stat-row">
                  <span>
                    <Target size={13} aria-hidden="true" /> هجوم{" "}
                    {Math.round(
                      stats.skill +
                        weaponOptions[weapon].bonus +
                        Math.max(0, stats.precision - 100) * 4,
                    )}
                  </span>
                  <span>دقة {stats.precision}%</span>
                  <span>حرج {stats.critChance}%</span>
                  <span>
                    ضرر حرج ×
                    {(1 +
                      (stats.critDamage +
                        Math.max(0, stats.critChance - 100) * 4) /
                        100).toFixed(2)}
                  </span>
                  <span>درع {stats.armor}</span>
                  <span>تفادي {stats.dodge}</span>
                  <span>رتبة ×{stats.rankMultiplier.toFixed(2)}</span>
                </div>
                <div className="battle-action-grid">
                  <button
                    className="action-button battle-button"
                    type="button"
                    onClick={() => onAttack(weapon, ammo, 1)}
                    disabled={!canFight}
                  >
                    <Swords size={15} aria-hidden="true" />
                    اضرب ×1
                  </button>
                  <button
                    className="action-button battle-button burst"
                    type="button"
                    onClick={() => onAttack(weapon, ammo, 5)}
                    disabled={!canBurst}
                  >
                    <Zap size={15} aria-hidden="true" />
                    اضرب ×5
                  </button>
                </div>
                <p className="combat-cost">
                  التكلفة لكل ضربة {currentWeaponCost} عملة · يتم احتساب الصحة حسب الدرع
                </p>
                <div className="battle-utility-actions">
                  <button type="button" onClick={onHeal} disabled={health >= 100}>
                    <Bandage size={14} aria-hidden="true" />
                    علاج بالطعام
                  </button>
                  <button type="button" onClick={onTrain}>
                    <Activity size={14} aria-hidden="true" />
                    تدريب القتال
                  </button>
                  <button type="button" onClick={onSupport}>
                    <Building2 size={14} aria-hidden="true" />
                    دعم ملجأ
                  </button>
                  <button type="button" onClick={onOpenCase}>
                    <PackageOpen size={14} aria-hidden="true" />
                    فتح صندوق
                  </button>
                  <button type="button" onClick={onOpenChat}>
                    <Shield size={14} aria-hidden="true" />
                    دردشة الفصيل
                  </button>
                </div>
                {battleState.ended && (
                  <p className="battle-result-message" role="status">
                    {battleState.attackerWins >= 2
                      ? "حُسمت المعركة لصالح المهاجم وتمت السيطرة على الناحية."
                      : "حُسمت المعركة لصالح المدافع. لم تتغير السيطرة على الناحية."}
                  </p>
                )}
              </div>
            </div>
          </div>
        </section>
        <section className="panel fighters-panel">
          <div className="panel-heading">
            <div className="panel-title-wrap">
              <span className="panel-icon">
                <Target size={17} aria-hidden="true" />
              </span>
              <div>
                <h2 className="panel-title">أفضل المقاتلين</h2>
                <p className="panel-subtitle">
                  الهجمات {attacks.toLocaleString("ar")} · الضرر{" "}
                  {damage.toLocaleString("ar")}
                </p>
              </div>
            </div>
            <span className="subtle-chip">
              <Coins size={13} aria-hidden="true" /> فرصة صندوق 5% لكل ضربة
            </span>
          </div>
          <div className="fighter-leaderboards">
            {(["attackers", "defenders"] as const).map((side) => (
              <div key={side}>
                <h3>{side === "attackers" ? "المهاجمون" : "المدافعون"}</h3>
                {fighters[side].length === 0 ? (
                  <p>لا توجد ضربات مسجّلة بعد.</p>
                ) : (
                  fighters[side].map((fighter, index) => (
                    <div className="fighter-row" key={`${fighter.name}-${index}`}>
                      <span>{(index + 1).toLocaleString("ar")}</span>
                      <strong>{fighter.name}</strong>
                      <span>{fighter.damage.toLocaleString("ar")} ضرر</span>
                    </div>
                  ))
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
