"use client";

import { useState } from "react";
import { Check, Coins, Gift, LockKeyhole, Star } from "lucide-react";
import {
  missionDefinitions,
  type MissionId,
  type MissionPeriod,
  type MissionProgressState,
} from "../data/missions";

const periodLabels: Record<MissionPeriod, string> = {
  daily: "يومية",
  weekly: "أسبوعية",
  monthly: "شهرية",
};

export default function MissionsView({
  missionState,
  onClaim,
}: {
  missionState: MissionProgressState | null;
  onClaim: (missionId: MissionId) => void;
}) {
  const [activePeriod, setActivePeriod] = useState<MissionPeriod>("daily");
  const missions = missionDefinitions.filter(
    (mission) => mission.period === activePeriod,
  );

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">
            <span className="eyebrow-dot" />
            التقدم والجوائز
          </p>
          <h1 className="page-title">المهام</h1>
          <p className="page-description">
            أكمل الأهداف اليومية والأسبوعية والشهرية لتحصل على الخبرة والعملات.
          </p>
        </div>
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
        <div className="mission-list">
          {missions.map((mission) => {
            const progress = missionState?.progress[mission.id] ?? 0;
            const claimed = missionState?.claimed[mission.id] ?? false;
            const complete = progress >= mission.target;
            const percent = Math.min(100, (progress / mission.target) * 100);
            return (
              <article className="mission-card" key={mission.id}>
                <div className="mission-card-top">
                  <div>
                    <span className="mission-period-label">
                      {periodLabels[mission.period]}
                    </span>
                    <h2>{mission.title}</h2>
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
                    {progress.toLocaleString("ar")} /{" "}
                    {mission.target.toLocaleString("ar")}
                  </span>
                </div>
                <div
                  className="mission-progress-track"
                  role="progressbar"
                  aria-label={`التقدم في مهمة ${mission.title}`}
                  aria-valuemin={0}
                  aria-valuemax={mission.target}
                  aria-valuenow={Math.min(progress, mission.target)}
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
                  <button
                    className="mission-claim-button"
                    type="button"
                    disabled={!complete || claimed}
                    onClick={() => onClaim(mission.id)}
                  >
                    {claimed ? "تم الاستلام" : "استلام المكافأة"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </>
  );
}
