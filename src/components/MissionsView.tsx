"use client";

import { useState } from "react";
import { Check, Coins, Gift, LockKeyhole, RefreshCw, Star } from "lucide-react";
import {
  countCompletedMissions,
  getMissionVariant,
  missionDefinitions,
  missionSetRewards,
  periodLabels,
  type MissionId,
  type MissionPeriod,
  type MissionProgressState,
} from "../data/missions";

export default function MissionsView({
  missionState,
  gold,
  onClaim,
  onClaimSet,
  onReroll,
}: {
  missionState: MissionProgressState | null;
  gold: number;
  onClaim: (missionId: MissionId) => void;
  onClaimSet: (period: MissionPeriod) => void;
  onReroll: (missionId: MissionId) => void;
}) {
  const [activePeriod, setActivePeriod] = useState<MissionPeriod>("daily");
  const missions = missionDefinitions.filter(
    (mission) => mission.period === activePeriod,
  );
  const setReward = missionSetRewards[activePeriod];
  const completedCount = countCompletedMissions(missionState, activePeriod);
  const setClaimed = missionState?.bonusClaimed[activePeriod] ?? false;
  const setReady = completedCount >= setReward.count;
  const rerollsUsed = missionState?.rerolls[activePeriod] ?? 0;

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">
            <span className="eyebrow-dot" />
            التقدم والجوائز
          </p>
          <h1 className="page-title">المهام والتقدّم</h1>
          <p className="page-description">
            أكمل الأهداف واستلم مكافآتك يدوياً قبل انتهاء كل فترة.
          </p>
        </div>
        <span className="date-chip">
          <Coins size={14} aria-hidden="true" />
          الذهب {gold.toLocaleString("ar")}
        </span>
      </div>
      <section className="panel missions-panel">
        <div className="missions-period-tabs" role="tablist" aria-label="فترات المهام">
          {(Object.keys(periodLabels) as MissionPeriod[]).map((period) => (
            <button
              className={`missions-period-tab${activePeriod === period ? " active" : ""}`}
              type="button"
              role="tab"
              aria-selected={activePeriod === period}
              key={period}
              onClick={() => setActivePeriod(period)}
            >
              {periodLabels[period]}
            </button>
          ))}
        </div>
        <div className="missions-board-summary">
          <span>المكتمل {completedCount.toLocaleString("ar")} / 10</span>
          <span>
            إعادة التدوير المجانية{" "}
            {rerollsUsed === 0 ? "متاحة" : "مستخدمة"} · التالية 2 ذهب
          </span>
        </div>
        <div className="mission-list">
          {missions.map((mission) => {
            const task = getMissionVariant(mission, missionState);
            const progress = missionState?.progress[mission.id] ?? 0;
            const claimed = missionState?.claimed[mission.id] ?? false;
            const complete = progress >= task.target;
            const percent = Math.min(100, (progress / task.target) * 100);
            return (
              <article className="mission-card" key={mission.id}>
                <div className="mission-card-top">
                  <div>
                    <span className="mission-period-label">
                      {periodLabels[mission.period]}
                    </span>
                    <h2>{task.title}</h2>
                  </div>
                  <span className={`mission-state${claimed ? " claimed" : complete ? " complete" : ""}`}>
                    {claimed ? (
                      <>
                        <Check size={12} aria-hidden="true" />
                        مستلمة
                      </>
                    ) : complete ? (
                      <>
                        <Gift size={12} aria-hidden="true" />
                        جاهزة
                      </>
                    ) : (
                      <>
                        <LockKeyhole size={12} aria-hidden="true" />
                        قيد التقدم
                      </>
                    )}
                  </span>
                </div>
                <div className="mission-progress-copy">
                  <span>التقدم</span>
                  <span>
                    {Math.min(progress, task.target).toLocaleString("ar")} /{" "}
                    {task.target.toLocaleString("ar")}
                  </span>
                </div>
                <div
                  className="mission-progress-track"
                  role="progressbar"
                  aria-label={`التقدم في مهمة ${task.title}`}
                  aria-valuemin={0}
                  aria-valuemax={task.target}
                  aria-valuenow={Math.min(progress, task.target)}
                >
                  <span style={{ width: `${percent}%` }} />
                </div>
                <div className="mission-card-footer">
                  <div className="mission-rewards">
                    <span>
                      <Star size={13} aria-hidden="true" />
                      +{mission.rewardXp.toLocaleString("ar")} XP
                    </span>
                    <span>
                      <Coins size={13} aria-hidden="true" />
                      +{mission.rewardCoins.toLocaleString("ar")}
                    </span>
                  </div>
                  <div className="mission-actions">
                    <button
                      className="mission-reroll-button"
                      type="button"
                      onClick={() => onReroll(mission.id)}
                      aria-label={`إعادة تدوير مهمة ${task.title}`}
                      title={rerollsUsed === 0 ? "إعادة مجانية" : "التكلفة: 2 ذهب"}
                    >
                      <RefreshCw size={13} aria-hidden="true" />
                      {rerollsUsed === 0 ? "مجاني" : "2 ذهب"}
                    </button>
                    <button
                      className="mission-claim-button"
                      type="button"
                      disabled={!complete || claimed}
                      onClick={() => onClaim(mission.id)}
                    >
                      {claimed ? "تم الاستلام" : "استلام"}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
        <section className={`mission-set-bonus${setReady && !setClaimed ? " ready" : ""}`}>
          <div>
            <span className="mission-period-label">مكافأة المجموعة</span>
            <h2>أكمل {setReward.count} من 10 مهام {periodLabels[activePeriod]}</h2>
            <p>
              +{setReward.xp.toLocaleString("ar")} XP · +{setReward.gold} ذهب
              {setReward.cases > 0 && ` · +${setReward.cases} صندوق`}
              {setReward.goldenCases > 0 &&
                ` · +${setReward.goldenCases} صندوق ذهبي`}
            </p>
          </div>
          <button
            className="mission-claim-button"
            type="button"
            disabled={!setReady || setClaimed}
            onClick={() => onClaimSet(activePeriod)}
          >
            {setClaimed ? "تم الاستلام" : "استلام"}
          </button>
        </section>
      </section>
    </>
  );
}
