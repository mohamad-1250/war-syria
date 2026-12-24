"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import dynamic from "next/dynamic";
import {
  BriefcaseBusiness,
  Building2,
  Check,
  Clock3,
  Coins,
  Crosshair,
  Crown,
  Heart,
  Landmark,
  Map,
  Megaphone,
  Plus,
  Shield,
  Sparkles,
  Star,
  Swords,
  ThumbsDown,
  ThumbsUp,
  TrendingUp,
  Users,
  Vote,
  Zap,
  type LucideIcon,
} from "lucide-react";
import MissionsView from "../components/MissionsView";
import BattleView, {
  type BattleRoundState,
  type FighterScore,
} from "../components/BattleView";
import PlayerOnboardingModal, {
  type PlayerProfile,
} from "../components/PlayerOnboardingModal";
import {
  initialFactions,
  isFaction,
  type Faction,
  type FactionId,
} from "../data/factions";
import type { MapRegionSummary } from "../data/game-types";
import {
  advanceMissionAction,
  countClaimableMissions,
  countCompletedMissions,
  createMissionProgress,
  getMissionVariant,
  missionDefinitions,
  missionSetRewards,
  missionPeriodKeys,
  restoreMissionProgress,
  type MissionAction,
  type MissionId,
  type MissionPeriod,
  type MissionProgressState,
} from "../data/missions";
import {
  ammoOptions,
  resolveCombatHit,
  weaponOptions,
  type AmmoTier,
  type CombatStats,
  type WeaponTier,
} from "../data/combat";
import { getSupabaseClient } from "../lib/supabase";

const SyriaMap = dynamic(() => import("../components/SyriaMap"), {
  ssr: false,
  loading: () => (
    <div className="syria-map-loading" role="status">
      <Map size={22} aria-hidden="true" />
      جارٍ تحميل الخريطة التفاعلية...
    </div>
  ),
});

type TabId = "map" | "battles" | "companies" | "politics" | "missions";
type PlayerVote = "yes" | "no";
type MapRegion = MapRegionSummary & { controllerId: FactionId };
type ActiveBattle = { regionId: string; attackerFactionId: FactionId };
const initialBattleRounds: BattleRoundState = {
  round: 1,
  attackerPool: 0,
  defenderPool: 0,
  attackerWins: 0,
  defenderWins: 0,
  defenderDamage: 0,
  ended: false,
};

const SAVE_KEY = "war-syria-live-state-v6";
const SAVE_SCHEMA_VERSION = 6;
const INITIAL_CONTROL_FACTION_ID: FactionId = "gamma";
const ELECTION_CYCLE_DURATION_MONTHS = 4;
const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;
const XP_PER_LEVEL = 1000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function toFaction(value: unknown): Faction | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.id !== "string" ||
    typeof value.name_ar !== "string" ||
    typeof value.color_hex !== "string" ||
    !isHexColor(value.color_hex) ||
    typeof value.flag_type !== "string"
  ) {
    return null;
  }
  return {
    id: value.id,
    name: value.name_ar,
    color: value.color_hex,
    kind:
      value.flag_type === "neutral"
        ? "neutral"
        : value.flag_type === "custom_opposition"
          ? "opposition"
          : "party",
  };
}

function isHexColor(value: string) {
  return /^#[0-9a-f]{6}$/i.test(value);
}

function hasCurrentBaseFactions(factions: Faction[]) {
  return initialFactions.every((baseFaction) =>
    factions.some(
      (faction) =>
        faction.id === baseFaction.id &&
        faction.name === baseFaction.name &&
        faction.color.toLowerCase() === baseFaction.color.toLowerCase() &&
        faction.kind === baseFaction.kind,
    ),
  );
}

function getNextElectionAt(startAt: number, durationMonths: number) {
  const date = new Date(startAt);
  const startDay = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + durationMonths);
  const lastDayOfTargetMonth = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
  ).getUTCDate();
  date.setUTCDate(Math.min(startDay, lastDayOfTargetMonth));
  return date.getTime();
}

function resolveElectionWinner(
  votes: Record<FactionId, number>,
  candidates: FactionId[],
  incumbent: FactionId,
): FactionId {
  if (candidates.length === 0) return incumbent;
  const highestVoteCount = Math.max(...candidates.map((id) => votes[id] ?? 0));
  const leaders = candidates.filter(
    (id) => (votes[id] ?? 0) === highestVoteCount,
  );
  return leaders.includes(incumbent) ? incumbent : leaders[0];
}

const navigation: { id: TabId; label: string; icon: LucideIcon }[] = [
  { id: "map", label: "الخريطة", icon: Map },
  { id: "battles", label: "المعارك", icon: Swords },
  { id: "companies", label: "الشركات", icon: Building2 },
  { id: "politics", label: "السياسة", icon: Landmark },
  { id: "missions", label: "المهام", icon: Crosshair },
];

const jobs = [
  {
    id: "logistics",
    title: "إدارة الإمدادات",
    description: "نظّم تدفّق الموارد وساعد في تجهيز طرق التجارة.",
    icon: BriefcaseBusiness,
    coins: 35,
    pp: 8,
  },
  {
    id: "construction",
    title: "مشاريع الإعمار",
    description: "ساهم في إعادة بناء البنية التحتية وادعم الاقتصاد المحلي.",
    icon: Building2,
    coins: 55,
    pp: 12,
  },
  {
    id: "research",
    title: "تطوير الأعمال",
    description: "قدّم خبرتك لتطوير مشاريع جديدة وخلق فرص عمل.",
    icon: TrendingUp,
    coins: 45,
    pp: 10,
  },
] as const;

type Law = {
  id: string;
  title: string;
  description: string;
  yes: number;
  no: number;
  effect: "tax" | "production" | "damage";
};

const initialLaws: Law[] = [
  {
    id: "tax",
    title: "ضريبة الخزانة الوطنية",
    description: "فرض ضريبة 8٪ على دخل العمل لتمويل الخدمات العامة.",
    yes: 50,
    no: 49,
    effect: "tax",
  },
  {
    id: "production",
    title: "حافز الإنتاج الوطني",
    description: "زيادة عائد العملات من جميع فرص العمل بنسبة 25٪.",
    yes: 50,
    no: 49,
    effect: "production",
  },
  {
    id: "damage",
    title: "تفويض الدفاع الوطني",
    description: "زيادة ضرر الهجوم في المعارك بنسبة 20٪.",
    yes: 50,
    no: 49,
    effect: "damage",
  },
];

function HudStat({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
}) {
  return (
    <div className="hud-stat">
      <span className="hud-icon">
        <Icon size={17} aria-hidden="true" />
      </span>
      <div>
        <p className="hud-label">{label}</p>
        <p className="hud-value">{value}</p>
      </div>
    </div>
  );
}

function PageHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div className="page-heading">
      <div>
        <p className="eyebrow">
          <span className="eyebrow-dot" />
          {eyebrow}
        </p>
        <h1 className="page-title">{title}</h1>
        <p className="page-description">{description}</p>
      </div>
      <span className="date-chip">
        <Clock3 size={14} aria-hidden="true" />
        الموسم 01 · الجولة 12
      </span>
    </div>
  );
}

function MapView({
  regionControl,
  factions,
  playerFactionId,
  flashRegionId,
  flashToken,
  activeBattleRegionId,
  onStartRegionBattle,
  onDefendRegion,
  onRegionsLoaded,
}: {
  regionControl: Record<string, FactionId>;
  factions: Faction[];
  playerFactionId: FactionId;
  flashRegionId: string | null;
  flashToken: number;
  activeBattleRegionId: string | null;
  onStartRegionBattle: (regionId: string) => void;
  onDefendRegion: (regionId: string) => void;
  onRegionsLoaded: (regions: MapRegionSummary[]) => void;
}) {
  return (
    <div className="syria-map-host">
      <SyriaMap
        regionControl={regionControl}
        factions={factions}
        playerFactionId={playerFactionId}
        flashRegionId={flashRegionId}
        flashToken={flashToken}
        activeBattleRegionId={activeBattleRegionId}
        onStartRegionBattle={onStartRegionBattle}
        onDefendRegion={onDefendRegion}
        onRegionsLoaded={onRegionsLoaded}
      />
    </div>
  );
}

function CompaniesView({
  energy,
  entrepreneurship,
  politicalPoints,
  coins,
  skillUpgrades,
  taxRate,
  productionBonus,
  onUpgradeSkill,
  onWork,
}: {
  energy: number;
  entrepreneurship: number;
  politicalPoints: number;
  coins: number;
  skillUpgrades: number;
  taxRate: number;
  productionBonus: number;
  onUpgradeSkill: () => void;
  onWork: (coins: number, pp: number) => void;
}) {
  return (
    <>
      <PageHeading
        eyebrow="الاقتصاد الوطني"
        title="الشركات والعمل"
        description="استثمر مهاراتك في مشاريع وطنية واكسب العملات والنقاط السياسية."
      />
      <div className="section-stack">
        <section className="panel">
          <div className="panel-heading">
            <div className="panel-title-wrap">
              <span className="panel-icon">
                <Building2 size={17} aria-hidden="true" />
              </span>
              <div>
                <h2 className="panel-title">فرص العمل المتاحة</h2>
                <p className="panel-subtitle">اختر مشروعاً وابدأ العمل</p>
              </div>
            </div>
            <span className="subtle-chip">
              <BriefcaseBusiness size={13} aria-hidden="true" />
              3 فرص
            </span>
          </div>
          <div className="panel-body">
            <div className="job-list">
              {jobs.map((job) => {
                const Icon = job.icon;
                const canWork = energy >= 5 && entrepreneurship >= 5;
                const earnedCoins = Math.round(
                  job.coins *
                    (1 + productionBonus / 100) *
                    (1 - taxRate / 100),
                );

                return (
                  <article className="job-card" key={job.id}>
                    <div className="job-top">
                      <div className="job-title-row">
                        <span className="job-icon">
                          <Icon size={18} aria-hidden="true" />
                        </span>
                        <div>
                          <h3 className="job-title">{job.title}</h3>
                          <p className="job-description">{job.description}</p>
                        </div>
                      </div>
                    </div>
                    <div className="job-rewards">
                      <span className="reward-tag">
                        <Coins size={13} aria-hidden="true" />
                        +{earnedCoins} عملة صافية
                      </span>
                      <span className="reward-tag">
                        <Star size={13} aria-hidden="true" />
                        +{job.pp} نقطة سياسية
                      </span>
                    </div>
                    <div className="job-action-row">
                      <span className="cost-text">
                        التكلفة: 5 طاقة · 5 ريادة
                      </span>
                      <button
                        className="action-button job-button"
                        type="button"
                        onClick={() => onWork(job.coins, job.pp)}
                        disabled={!canWork}
                      >
                        <Zap size={14} aria-hidden="true" />
                        {canWork ? "ابدأ العمل" : "موارد غير كافية"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
        <section className="panel skill-upgrade-panel">
          <div className="panel-heading">
            <div className="panel-title-wrap">
              <span className="panel-icon">
                <TrendingUp size={17} aria-hidden="true" />
              </span>
              <div>
                <h2 className="panel-title">تطوير المهارات</h2>
                <p className="panel-subtitle">
                  تطوير واحد يمنح +5٪ إنتاج و+2٪ ضرر هجوم.
                </p>
              </div>
            </div>
            <span className="subtle-chip">
              {skillUpgrades.toLocaleString("ar")} تطوير
            </span>
          </div>
          <div className="panel-body skill-upgrade-body">
            <span className="cost-text">التكلفة: 100 عملة</span>
            <button
              className="action-button"
              type="button"
              onClick={onUpgradeSkill}
              disabled={coins < 100}
            >
              <TrendingUp size={14} aria-hidden="true" />
              تطوير المحرك / مهارة الهجوم
            </button>
          </div>
        </section>
        <div className="stat-strip">
          <div className="mini-stat">
            <p className="mini-stat-label">طاقة متبقية</p>
            <p className="mini-stat-value accent">
              {energy.toLocaleString("ar")}/30
            </p>
          </div>
          <div className="mini-stat">
            <p className="mini-stat-label">ريادة متبقية</p>
            <p className="mini-stat-value">
              {entrepreneurship.toLocaleString("ar")}/30
            </p>
          </div>
          <div className="mini-stat">
            <p className="mini-stat-label">النقاط السياسية</p>
            <p className="mini-stat-value accent">
              {politicalPoints.toLocaleString("ar")} PP
            </p>
          </div>
          <div className="mini-stat">
            <p className="mini-stat-label">قوانين الاقتصاد</p>
            <p className="mini-stat-value">
              إنتاج +{productionBonus}% · ضريبة {taxRate}%
            </p>
          </div>
        </div>
      </div>
    </>
  );
}

function PoliticsView({
  laws,
  playerVotes,
  factions,
  regions,
  playerFactionId,
  playerElectionVote,
  candidateIds,
  electionVotes,
  electionOpen,
  electionDaysRemaining,
  rulingFactionId,
  oppositionFactionId,
  uprisingRegionId,
  onVote,
  onJoinParty,
  onCreateFaction,
  onRegisterCandidate,
  onElectionVote,
  onCloseElection,
  onStartNewElection,
  onSelectOpposition,
  onSelectUprisingRegion,
  onLaunchUprising,
}: {
  laws: Law[];
  playerVotes: Record<string, PlayerVote>;
  factions: Faction[];
  regions: MapRegion[];
  playerFactionId: FactionId;
  playerElectionVote: FactionId | null;
  candidateIds: FactionId[];
  electionVotes: Record<FactionId, number>;
  electionOpen: boolean;
  electionDaysRemaining: number;
  rulingFactionId: FactionId;
  oppositionFactionId: FactionId;
  uprisingRegionId: string;
  onVote: (lawId: string, vote: PlayerVote) => void;
  onJoinParty: (factionId: FactionId) => void;
  onCreateFaction: (name: string, color: string, kind: "party" | "opposition") => void;
  onRegisterCandidate: (factionId: FactionId) => void;
  onElectionVote: (factionId: FactionId) => void;
  onCloseElection: () => void;
  onStartNewElection: () => void;
  onSelectOpposition: (factionId: FactionId) => void;
  onSelectUprisingRegion: (regionId: string) => void;
  onLaunchUprising: () => void;
}) {
  const [newPartyName, setNewPartyName] = useState("");
  const [newPartyColor, setNewPartyColor] = useState("#9333ea");
  const [newPartyKind, setNewPartyKind] = useState<"party" | "opposition">(
    "opposition",
  );
  const parties = factions.filter((faction) => faction.kind !== "neutral");
  const totalElectionVotes = Object.values(electionVotes).reduce(
    (sum, votes) => sum + votes,
    0,
  );
  const validUprisingRegions = regions.filter(
    (region) => region.controllerId !== oppositionFactionId,
  );
  const selectedUprisingRegion = validUprisingRegions.find(
    (region) => region.id === uprisingRegionId,
  );

  function submitParty(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newPartyName.trim();
    if (!name) return;
    onCreateFaction(name, newPartyColor, newPartyKind);
    setNewPartyName("");
  }

  return (
    <>
      <PageHeading
        eyebrow="الحياة البرلمانية"
        title="السياسة والقوانين"
        description="انضم للأحزاب، نافس على القيادة، وغيّر قوانين البلاد."
      />
      <div className="section-stack">
      <section className="panel">
        <div className="panel-heading">
          <div className="panel-title-wrap">
            <span className="panel-icon">
              <Users size={17} aria-hidden="true" />
            </span>
            <div>
              <h2 className="panel-title">الأحزاب والمعارضة</h2>
              <p className="panel-subtitle">
                عضويتك الحالية: {factions.find((party) => party.id === playerFactionId)?.name ?? "غير منضم"}
              </p>
            </div>
          </div>
          <span className="subtle-chip">
            <Megaphone size={13} aria-hidden="true" />
            {parties.length} تنظيمات
          </span>
        </div>
        <div className="panel-body">
          <div className="political-party-list">
            {parties.map((party) => (
              <article className="political-party-card" key={party.id}>
                <span
                  className="party-color-mark"
                  style={{ background: party.color }}
                />
                <div className="political-party-copy">
                  <strong>{party.name}</strong>
                  <small>
                    {party.kind === "opposition" ? "حركة معارضة" : "حزب سياسي"}
                    {party.id === rulingFactionId ? " · الحزب الحاكم" : ""}
                  </small>
                </div>
                <button
                  className={`political-small-button${party.id === playerFactionId ? " selected" : ""}`}
                  type="button"
                  onClick={() => onJoinParty(party.id)}
                  disabled={party.id === playerFactionId}
                >
                  {party.id === playerFactionId ? "عضويتك" : "انضمام"}
                </button>
              </article>
            ))}
          </div>
          <form className="party-create-form" onSubmit={submitParty}>
            <label className="political-field party-name-field">
              <span>اسم حزب أو حركة جديدة</span>
              <input
                value={newPartyName}
                onChange={(event) => setNewPartyName(event.target.value)}
                maxLength={40}
                required
                placeholder="مثال: تيار الإصلاح"
              />
            </label>
            <label className="political-field">
              <span>اللون</span>
              <input
                type="color"
                value={newPartyColor}
                onChange={(event) => setNewPartyColor(event.target.value)}
                aria-label="لون الحزب"
              />
            </label>
            <label className="political-field">
              <span>النوع</span>
              <select
                value={newPartyKind}
                onChange={(event) =>
                  setNewPartyKind(
                    event.target.value === "party" ? "party" : "opposition",
                  )
                }
              >
                <option value="opposition">معارضة</option>
                <option value="party">حزب</option>
              </select>
            </label>
            <button className="action-button political-submit" type="submit">
              <Plus size={14} aria-hidden="true" />
              تأسيس والانضمام
            </button>
          </form>
        </div>
      </section>

      <section className="panel">
        <div className="panel-heading">
          <div className="panel-title-wrap">
            <span className="panel-icon">
              <Vote size={17} aria-hidden="true" />
            </span>
            <div>
              <h2 className="panel-title">الانتخابات الوطنية</h2>
              <p className="panel-subtitle">
                الحزب الحاكم:{" "}
                {factions.find((faction) => faction.id === rulingFactionId)
                  ?.name ?? "لا يوجد"}
              </p>
            </div>
          </div>
          <span
            className={`election-status${electionOpen ? " open" : " closed"}`}
            role="status"
          >
            <span className="status-dot" />
            {electionOpen ? "مفتوحة للتصويت" : "أُعلنت النتائج"}
          </span>
        </div>
        <div className="panel-body">
          <div className="election-lifecycle">
            <strong>{electionOpen ? "النتيجة قيد التصويت" : "النتيجة النهائية"}</strong>
            <span>
              {electionOpen
                ? `متبقي: ${electionDaysRemaining.toLocaleString("ar")} يوم`
                : "أُغلقت الصناديق"}
            </span>
            {electionOpen && (
              <span>كل {ELECTION_CYCLE_DURATION_MONTHS.toLocaleString("ar")} أشهر</span>
            )}
          </div>
          <p className="election-pending-note">
            {electionOpen
              ? "يمكنك تغيير صوتك أثناء فتح الصناديق. لن يتغير الحزب الحاكم قبل إعلان النتائج."
              : "انتهت هذه الجولة. يمكنك بدء جولة انتخابية جديدة في أي وقت."}
          </p>
          {candidateIds.length === 0 && electionOpen && (
            <p className="empty-state">
              لا يوجد مرشحون بعد. سجّل حزبك للمشاركة في التصويت.
            </p>
          )}
          <div className="election-list">
            {parties.map((party) => {
              const votes = electionVotes[party.id] ?? 0;
              const isCandidate = candidateIds.includes(party.id);
              const percent = isCandidate && totalElectionVotes
                ? (votes / totalElectionVotes) * 100
                : 0;
              const seats = Math.round((percent / 100) * 250);
              return (
                <article className="election-card" key={party.id}>
                  <div className="election-card-heading">
                    <span className="party-color-mark" style={{ background: party.color }} />
                    <strong>{party.name}</strong>
                    <span className="candidate-state">
                      {isCandidate ? "مرشح مسجل" : "غير مسجل"}
                    </span>
                    {party.id === rulingFactionId && (
                      <span className="subtle-chip">الحزب الحاكم</span>
                    )}
                  </div>
                  <div className="election-meter">
                    <span>
                      {isCandidate ? `${votes.toLocaleString("ar")} صوت` : "لم يترشح"}
                    </span>
                    <span>
                      {Math.round(percent)}٪ · {seats.toLocaleString("ar")} مقعداً
                    </span>
                  </div>
                  <div className="faction-progress election-progress">
                    <span style={{ width: `${percent}%`, background: party.color }} />
                  </div>
                  <div className="vote-actions">
                    <button
                      className="vote-button"
                      type="button"
                      onClick={() => onRegisterCandidate(party.id)}
                      disabled={
                        !electionOpen ||
                        party.id !== playerFactionId ||
                        isCandidate
                      }
                    >
                      <Crown size={13} aria-hidden="true" />
                      {isCandidate ? "مرشح مسجل" : "الترشح للانتخابات"}
                    </button>
                    <button
                      className={`vote-button${playerElectionVote === party.id ? " selected" : ""}`}
                      type="button"
                      onClick={() => onElectionVote(party.id)}
                      disabled={
                        !electionOpen ||
                        !isCandidate ||
                        playerElectionVote === party.id
                      }
                    >
                      <Vote size={13} aria-hidden="true" />
                      {playerElectionVote === party.id
                        ? "صوتك مسجل"
                        : playerElectionVote
                          ? "غيّر صوتك"
                          : "صوّت"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
          <div className="election-controls">
            {electionOpen ? (
              <button
                className="action-button election-close-button"
                type="button"
                onClick={onCloseElection}
              >
                <Crown size={14} aria-hidden="true" />
                فرز النتائج وإغلاق الدورة
              </button>
            ) : (
              <button
                className="action-button election-new-button"
                type="button"
                onClick={onStartNewElection}
              >
                <Vote size={14} aria-hidden="true" />
                بدء جولة انتخابية جديدة
              </button>
            )}
            {electionOpen && (
              <span className="election-admin-note">فرز تجريبي للإدارة</span>
            )}
          </div>
        </div>
      </section>

      <section className="panel uprising-panel">
        <div className="panel-heading">
          <div className="panel-title-wrap">
            <span className="panel-icon">
              <Megaphone size={17} aria-hidden="true" />
            </span>
            <div>
              <h2 className="panel-title">انتفاضة / معركة سياسية</h2>
              <p className="panel-subtitle">
                ابدأ مواجهة في ناحية يسيطر عليها فصيل آخر.
              </p>
            </div>
          </div>
        </div>
        <div className="panel-body">
          <div className="uprising-controls">
            <label className="political-field">
              <span>فصيل المعارضة</span>
              <select
                value={oppositionFactionId}
                onChange={(event) => onSelectOpposition(event.target.value)}
              >
                {parties.map((party) => (
                  <option key={party.id} value={party.id}>
                    {party.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="political-field">
              <span>الناحية المستهدفة</span>
              <select
                value={selectedUprisingRegion?.id ?? ""}
                onChange={(event) => onSelectUprisingRegion(event.target.value)}
              >
                {validUprisingRegions.map((region) => (
                  <option key={region.id} value={region.id}>
                    {region.name} · {factions.find((faction) => faction.id === region.controllerId)?.name ?? "محايد"}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="action-button uprising-button"
              type="button"
              onClick={onLaunchUprising}
              disabled={!selectedUprisingRegion || parties.length < 2}
            >
              <Swords size={14} aria-hidden="true" />
              إطلاق انتفاضة
            </button>
          </div>
          {regions.length === 0 && (
            <p className="empty-state">يتم تحميل النواحي الإدارية...</p>
          )}
        </div>
      </section>

      <section className="panel">
        <div className="panel-heading">
          <div className="panel-title-wrap">
            <span className="panel-icon">
              <Landmark size={17} aria-hidden="true" />
            </span>
            <div>
              <h2 className="panel-title">القوانين ومعدلات التصويت</h2>
              <p className="panel-subtitle">تؤثر النتائج مباشرة على الاقتصاد والقتال.</p>
            </div>
          </div>
          <span className="subtle-chip">
            <Users size={13} aria-hidden="true" />
            {laws.length} قوانين
          </span>
        </div>
        <div className="panel-body">
          <div className="law-list">
            {laws.map((law) => {
              const totalVotes = law.yes + law.no;
              const yesPercentage =
                totalVotes === 0 ? 0 : (law.yes / totalVotes) * 100;
              const playerVote = playerVotes[law.id];
              const isActive = law.yes > law.no;
              return (
                <article className="law-card" key={law.id}>
                  <div className="law-top">
                    <div className="law-title-row">
                      <span className="job-icon">
                        <Landmark size={17} aria-hidden="true" />
                      </span>
                      <div>
                        <h3 className="law-title">{law.title}</h3>
                        <p className="law-description">{law.description}</p>
                      </div>
                    </div>
                    <span className={`law-effect-chip${isActive ? " active" : ""}`}>
                      {isActive ? "ساري" : "غير ساري"}
                    </span>
                  </div>
                  <div className="vote-meter">
                    <span className="vote-count">{law.yes.toLocaleString("ar")} موافق</span>
                    <div
                      className="vote-track"
                      role="progressbar"
                      aria-label={`نسبة الموافقة على ${law.title}`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(yesPercentage)}
                    >
                      <div className="vote-yes" style={{ width: `${yesPercentage}%` }} />
                    </div>
                    <span className="vote-count">{law.no.toLocaleString("ar")} معارض</span>
                  </div>
                  <div className="vote-actions">
                    <button
                      className={`vote-button${playerVote === "yes" ? " selected" : ""}`}
                      type="button"
                      onClick={() => onVote(law.id, "yes")}
                      disabled={Boolean(playerVote)}
                    >
                      <ThumbsUp size={13} aria-hidden="true" />
                      موافق
                    </button>
                    <button
                      className={`vote-button reject${playerVote === "no" ? " selected" : ""}`}
                      type="button"
                      onClick={() => onVote(law.id, "no")}
                      disabled={Boolean(playerVote)}
                    >
                      <ThumbsDown size={13} aria-hidden="true" />
                      معارض
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>
      </div>
    </>
  );
}

export default function GameShell() {
  const [activeTab, setActiveTab] = useState<TabId>("map");
  const [factions, setFactions] = useState<Faction[]>(initialFactions);
  const [regionControl, setRegionControl] = useState<
    Record<string, FactionId>
  >({});
  const [regions, setRegions] = useState<MapRegionSummary[]>([]);
  const [playerFactionId, setPlayerFactionId] = useState<FactionId>("");
  const [playerProfile, setPlayerProfile] =
    useState<PlayerProfile | null>(null);
  const [profileDialogOpen, setProfileDialogOpen] = useState(false);
  const [googleAuthenticated, setGoogleAuthenticated] = useState(false);
  const [googleUsername, setGoogleUsername] = useState("");
  const [storageReady, setStorageReady] = useState(false);
  const [flashRegionId, setFlashRegionId] = useState<string | null>(null);
  const [flashToken, setFlashToken] = useState(0);
  const [toast, setToast] = useState("");
  const [targetRegionId, setTargetRegionId] = useState("");
  const [activeBattle, setActiveBattle] = useState<ActiveBattle | null>(null);
  const targetRegionIdRef = useRef(targetRegionId);
  const playerFactionIdRef = useRef(playerFactionId);
  const [oppositionFactionId, setOppositionFactionId] =
    useState<FactionId>("alpha");
  const [uprisingRegionId, setUprisingRegionId] = useState("");
  const [candidateIds, setCandidateIds] = useState<FactionId[]>([]);
  const [electionVotes, setElectionVotes] = useState<
    Record<FactionId, number>
  >({});
  const [playerElectionVote, setPlayerElectionVote] =
    useState<FactionId | null>(null);
  const [rulingFactionId, setRulingFactionId] =
    useState<FactionId>(INITIAL_CONTROL_FACTION_ID);
  const [electionOpen, setElectionOpen] = useState(true);
  const [nextElectionAt, setNextElectionAt] = useState(0);
  const [electionDaysRemaining, setElectionDaysRemaining] = useState(0);
  const electionVotesRef = useRef(electionVotes);
  const candidateIdsRef = useRef(candidateIds);
  const rulingFactionIdRef = useRef(rulingFactionId);
  const cycleDurationMonths = ELECTION_CYCLE_DURATION_MONTHS;
  const [health, setHealth] = useState(100);
  const [energy, setEnergy] = useState(30);
  const [entrepreneurship, setEntrepreneurship] = useState(30);
  const [coins, setCoins] = useState(250);
  const [gold, setGold] = useState(0);
  const [cases, setCases] = useState(1);
  const [goldenCases, setGoldenCases] = useState(0);
  const [politicalPoints, setPoliticalPoints] = useState(0);
  const [attacks, setAttacks] = useState(0);
  const [damage, setDamage] = useState(0);
  const [xp, setXp] = useState(0);
  const [skillUpgrades, setSkillUpgrades] = useState(0);
  const [missionState, setMissionState] =
    useState<MissionProgressState | null>(null);
  const missionProgressRef = useRef<MissionProgressState | null>(null);
  const xpRef = useRef(0);
  const [enemyHealth, setEnemyHealth] = useState(100);
  const [battleState, setBattleState] =
    useState<BattleRoundState>(initialBattleRounds);
  const battleStateRef = useRef(initialBattleRounds);
  const [battleFeedback, setBattleFeedback] = useState("");
  const [isUprisingBattle, setIsUprisingBattle] = useState(false);
  const [fighterScores, setFighterScores] = useState<{
    attackers: FighterScore[];
    defenders: FighterScore[];
  }>({ attackers: [], defenders: [] });
  const [bunkerLevel, setBunkerLevel] = useState(0);
  const [factionChatOpen, setFactionChatOpen] = useState(false);
  const [precision, setPrecision] = useState(100);
  const [critChance, setCritChance] = useState(10);
  const [critDamage, setCritDamage] = useState(50);
  const [armor, setArmor] = useState(0);
  const [dodge, setDodge] = useState(0);
  const [resistanceBar, setResistanceBar] = useState(50);
  const [laws, setLaws] = useState(initialLaws);
  const [playerVotes, setPlayerVotes] = useState<Record<string, PlayerVote>>(
    {},
  );
  const recordMissionAction = useCallback(
    (action: MissionAction, amount = 1) => {
      const now = Date.now();
      const currentLevel = Math.floor(xpRef.current / XP_PER_LEVEL) + 1;
      const nextState = advanceMissionAction(
        missionProgressRef.current,
        action,
        amount,
        now,
        currentLevel,
      );
      missionProgressRef.current = nextState;
      setMissionState(nextState);
      const supabase = getSupabaseClient();
      if (!supabase || playerProfile?.provider !== "google") return;
      void supabase
        .rpc("record_mission_action", {
          p_action: action.replace(/-/g, "_"),
          p_amount: Math.max(1, Math.round(amount)),
        })
        .then(({ error }) => {
          if (!error) return;
          console.error("Supabase mission progress update failed", error);
          setToast(`تعذر حفظ تقدم المهمة: ${error.message}`);
        });
    },
    [playerProfile?.provider],
  );

  function synchronizeElection(data: unknown) {
    if (!isRecord(data)) return;
    const candidates: FactionId[] = [];
    const votes: Record<FactionId, number> = {};
    if (Array.isArray(data.candidates)) {
      for (const candidate of data.candidates) {
        if (
          isRecord(candidate) &&
          typeof candidate.faction_id === "string" &&
          typeof candidate.vote_count === "number"
        ) {
          candidates.push(candidate.faction_id);
          votes[candidate.faction_id] = candidate.vote_count;
        }
      }
    }
    candidateIdsRef.current = candidates;
    electionVotesRef.current = votes;
    setCandidateIds(candidates);
    setElectionVotes(votes);
    const myVote =
      typeof data.my_vote_faction_id === "string"
        ? data.my_vote_faction_id
        : null;
    setPlayerElectionVote(myVote);
    const isOpen = data.status === "open";
    setElectionOpen(isOpen);
    if (typeof data.ends_at === "string") {
      const electionEnd = Date.parse(data.ends_at);
      if (Number.isFinite(electionEnd)) {
        setNextElectionAt(electionEnd);
        setElectionDaysRemaining(
          Math.max(
            0,
            Math.ceil((electionEnd - Date.now()) / DAY_MILLISECONDS),
          ),
        );
      }
    }
    if (typeof data.winner_faction_id === "string") {
      rulingFactionIdRef.current = data.winner_faction_id;
      setRulingFactionId(data.winner_faction_id);
    }
  }

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    let active = true;
    const applySession = (session: Awaited<
      ReturnType<typeof supabase.auth.getSession>
    >["data"]["session"]) => {
      if (!active) return;
      setGoogleAuthenticated(Boolean(session));
      if (!session) {
        setGoogleUsername("");
        return;
      }
      const metadata = session.user.user_metadata;
      const metadataName =
        typeof metadata.full_name === "string"
          ? metadata.full_name
          : typeof metadata.name === "string"
            ? metadata.name
            : "";
      setGoogleUsername(
        metadataName || session.user.email?.split("@")[0] || "",
      );
    };
    void supabase.auth.getSession().then(({ data, error }) => {
      if (error) {
        setToast(`تعذر استعادة جلسة Google: ${error.message}`);
        return;
      }
      applySession(data.session);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) =>
      applySession(session),
    );
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    targetRegionIdRef.current = targetRegionId;
    playerFactionIdRef.current = playerFactionId;
  }, [playerFactionId, targetRegionId]);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    let active = true;
    const channel = supabase
      .channel("war-syria-world")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "regions" },
        (payload) => {
          const region = payload.new;
          if (
            isRecord(region) &&
            typeof region.id === "string" &&
            typeof region.faction_id === "string"
          ) {
            const regionId = region.id;
            const factionId = region.faction_id;
            setRegionControl((current) => ({
              ...current,
              [regionId]: factionId,
            }));
          }
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "factions" },
        (payload) => {
          const faction = toFaction(payload.new);
          if (!faction) return;
          setFactions((current) => {
            const found = current.some(({ id }) => id === faction.id);
            return found
              ? current.map((entry) =>
                  entry.id === faction.id ? faction : entry,
                )
              : [...current, faction];
          });
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "battles" },
        (payload) => {
          const battle = payload.new;
          if (
            !isRecord(battle) ||
            typeof battle.region_id !== "string" ||
            battle.region_id !== targetRegionIdRef.current
          ) {
            return;
          }
          if (
            battle.status === "active" &&
            typeof battle.attacker_faction_id === "string" &&
            battle.attacker_faction_id === playerFactionIdRef.current
          ) {
            setActiveBattle({
              regionId: battle.region_id,
              attackerFactionId: battle.attacker_faction_id,
            });
            const synced = {
              round: typeof battle.round_number === "number" ? battle.round_number : 1,
              attackerPool: typeof battle.attacker_pool === "number" ? battle.attacker_pool : 0,
              defenderPool: typeof battle.defender_pool === "number" ? battle.defender_pool : 0,
              attackerWins: typeof battle.attacker_round_wins === "number" ? battle.attacker_round_wins : 0,
              defenderWins: typeof battle.defender_round_wins === "number" ? battle.defender_round_wins : 0,
              defenderDamage: typeof battle.defender_damage === "number" ? battle.defender_damage : 0,
              ended: false,
            };
            battleStateRef.current = synced;
            setBattleState(synced);
            setIsUprisingBattle(battle.is_uprising === true);
            setEnemyHealth(Math.max(0, 300 - synced.attackerPool));
          } else if (battle.status !== "active") {
            setActiveBattle(null);
            if (battle.status === "won") setEnemyHealth(0);
          }
        },
      )
      .subscribe((status, error) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.error("Supabase world subscription failed", error);
          if (active) setToast("تعذر الاتصال بتحديثات الخريطة المباشرة");
        }
      });
    void supabase
      .from("factions")
      .select("id,name_ar,color_hex,flag_type")
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          console.error("Supabase faction sync failed", error);
          setToast(`تعذر تحميل الفصائل: ${error.message}`);
          return;
        }
        if (!data) return;
        const loadedFactions = data
          .map(toFaction)
          .filter((faction): faction is Faction => faction !== null);
        setFactions(() => {
          const merged = new globalThis.Map<FactionId, Faction>(
            initialFactions.map(
              (faction): [FactionId, Faction] => [faction.id, faction],
            ),
          );
          for (const faction of loadedFactions) merged.set(faction.id, faction);
          return [...merged.values()];
        });
      });
    void supabase
      .from("regions")
      .select("id,faction_id")
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          console.error("Supabase region sync failed", error);
          setToast(`تعذر تحميل السيطرة المباشرة: ${error.message}`);
          return;
        }
        if (!data) return;
        setRegionControl(
          Object.fromEntries(
            data
              .filter(
                (region) =>
                  typeof region.id === "string" &&
                  typeof region.faction_id === "string",
              )
              .map((region) => [region.id, region.faction_id]),
          ),
        );
      });
    void supabase
      .from("laws")
      .select("id,yes_count,no_count")
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          console.error("Supabase law sync failed", error);
          setToast(`تعذر تحميل نتائج القوانين: ${error.message}`);
          return;
        }
        if (!data) return;
        setLaws((current) =>
          current.map((law) => {
            const result = data.find((entry) => entry.id === law.id);
            return result
              ? { ...law, yes: result.yes_count, no: result.no_count }
              : law;
          }),
        );
      });

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    if (!playerFactionId) return;
    const supabase = getSupabaseClient();
    if (!supabase) return;
    let active = true;
    void supabase
      .from("battles")
      .select("region_id,attacker_faction_id,round_number,attacker_pool,defender_pool,attacker_round_wins,defender_round_wins,defender_damage,is_uprising")
      .eq("status", "active")
      .eq("attacker_faction_id", playerFactionId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          console.error("Supabase battle sync failed", error);
          setToast(`تعذر تحميل المعارك المباشرة: ${error.message}`);
          return;
        }
        if (!data || typeof data.region_id !== "string") return;
        setTargetRegionId(data.region_id);
        setActiveBattle({
          regionId: data.region_id,
          attackerFactionId: data.attacker_faction_id,
        });
        const synced = {
          round: data.round_number,
          attackerPool: data.attacker_pool,
          defenderPool: data.defender_pool,
          attackerWins: data.attacker_round_wins,
          defenderWins: data.defender_round_wins,
          defenderDamage: data.defender_damage,
          ended: false,
        };
        battleStateRef.current = synced;
        setBattleState(synced);
        setIsUprisingBattle(data.is_uprising);
        setEnemyHealth(Math.max(0, 300 - data.attacker_pool));
      });
    return () => {
      active = false;
    };
  }, [playerFactionId]);

  useEffect(() => {
    if (!googleAuthenticated) return;
    const supabase = getSupabaseClient();
    if (!supabase) return;
    let active = true;
    void supabase
      .from("profiles")
      .select(
        "username,faction_id,health,max_health,energy,max_energy,entrepreneurship,max_entrepreneurship,coins,gold,cases,golden_cases,political_points,xp,attack_skill,precision,crit_chance,crit_damage,armor,dodge,bunker_level,resistance",
      )
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          console.error("Supabase profile sync failed", error);
          setToast(`تعذر تحميل ملف اللاعب من الخادم: ${error.message}`);
          return;
        }
        if (!data) return;
        setPlayerProfile({
          username: data.username,
          factionId: data.faction_id,
          provider: "google",
        });
        setPlayerFactionId(data.faction_id);
        setHealth(data.health);
        setEnergy(data.energy);
        setEntrepreneurship(data.entrepreneurship);
        setCoins(data.coins);
        if (typeof data.gold === "number") setGold(data.gold);
        if (typeof data.cases === "number") setCases(data.cases);
        if (typeof data.golden_cases === "number") {
          setGoldenCases(data.golden_cases);
        }
        setPoliticalPoints(data.political_points);
        setXp(data.xp);
        xpRef.current = data.xp;
        setSkillUpgrades(data.attack_skill);
        setPrecision(data.precision);
        setCritChance(data.crit_chance);
        setCritDamage(data.crit_damage);
        setArmor(data.armor);
        setDodge(data.dodge);
        setBunkerLevel(data.bunker_level);
        setResistanceBar(data.resistance);
      });
    return () => {
      active = false;
    };
  }, [googleAuthenticated]);

  useEffect(() => {
    if (!googleAuthenticated || playerProfile?.provider !== "google") return;
    const supabase = getSupabaseClient();
    if (!supabase) return;
    let active = true;
    void supabase.rpc("get_user_missions").then(({ data, error }) => {
      if (!active) return;
      if (error) {
        console.error("Supabase mission sync failed", error);
        setToast(`تعذر تحميل تقدم المهام: ${error.message}`);
        return;
      }
      if (!Array.isArray(data)) {
        setToast("استجابة تقدم المهام من الخادم غير مكتملة");
        return;
      }
      const next = createMissionProgress(
        Date.now(),
        Math.floor(xpRef.current / XP_PER_LEVEL) + 1,
      );
      for (const entry of data) {
        if (
          !isRecord(entry) ||
          typeof entry.mission_id !== "string" ||
          typeof entry.progress !== "number" ||
          typeof entry.claimed !== "boolean"
        ) {
          continue;
        }
        const mission = missionDefinitions.find(
          ({ id }) => id === entry.mission_id,
        );
        if (!mission) continue;
        if (
          typeof entry.variant === "number" &&
          Number.isInteger(entry.variant) &&
          entry.variant >= 0 &&
          entry.variant <= mission.variants.length
        ) {
          next.variants[mission.id] = entry.variant;
        }
        next.progress[mission.id] = Math.max(0, entry.progress);
        next.claimed[mission.id] = entry.claimed;
      }
      missionProgressRef.current = next;
      setMissionState(next);
      void supabase.rpc("get_user_mission_boards").then(({ data: boards, error: boardError }) => {
        if (!active) return;
        if (boardError) {
          console.error("Supabase mission board sync failed", boardError);
          setToast(`تعذر تحميل إعدادات لوحة المهام: ${boardError.message}`);
          return;
        }
        if (!Array.isArray(boards)) {
          setToast("استجابة إعدادات لوحة المهام من الخادم غير مكتملة");
          return;
        }
        const synchronized = restoreMissionProgress(
          missionProgressRef.current,
          Date.now(),
          Math.floor(xpRef.current / XP_PER_LEVEL) + 1,
        );
        for (const board of boards) {
          if (!isRecord(board) || typeof board.cadence !== "string") continue;
          const period = board.cadence as MissionPeriod;
          if (!["daily", "weekly", "monthly"].includes(period)) continue;
          if (typeof board.rerolls_used === "number") {
            synchronized.rerolls[period] = board.rerolls_used;
          }
          if (typeof board.bonus_claimed === "boolean") {
            synchronized.bonusClaimed[period] = board.bonus_claimed;
          }
          if (isRecord(board.variants)) {
            for (const mission of missionDefinitions) {
              const variant = board.variants[mission.id];
              if (
                mission.period === period &&
                typeof variant === "number" &&
                Number.isInteger(variant) &&
                variant >= 0 &&
                variant <= mission.variants.length
              ) {
                synchronized.variants[mission.id] = variant;
              }
            }
          }
        }
        missionProgressRef.current = synchronized;
        setMissionState(synchronized);
      });
    });
    return () => {
      active = false;
    };
  }, [googleAuthenticated, playerProfile?.provider, playerProfile?.username, xp]);

  useEffect(() => {
    if (!googleAuthenticated || playerProfile?.provider !== "google") return;
    recordMissionAction("login", 1);
  }, [
    googleAuthenticated,
    playerProfile?.provider,
    playerProfile?.username,
    missionState?.periodKeys.daily,
    recordMissionAction,
  ]);

  useEffect(() => {
    if (!googleAuthenticated) return;
    const supabase = getSupabaseClient();
    if (!supabase) return;
    let active = true;
    void supabase.rpc("get_election_status").then(({ data, error }) => {
      if (!active) return;
      if (error) {
        console.error("Supabase election sync failed", error);
        setToast(`تعذر تحميل الانتخابات المباشرة: ${error.message}`);
        return;
      }
      synchronizeElection(data);
    });
    return () => {
      active = false;
    };
  }, [googleAuthenticated]);

  useEffect(() => {
    const fallbackElectionAt = getNextElectionAt(
      Date.now(),
      cycleDurationMonths,
    );
    let restoredExperience = 0;
    let restoredMissionState: MissionProgressState | null = null;
    const timeout = window.setTimeout(() => {
      try {
        const savedValue = window.localStorage.getItem(SAVE_KEY);
        if (savedValue) {
          const parsed: unknown = JSON.parse(savedValue);
          if (
            isRecord(parsed) &&
            parsed.schemaVersion === SAVE_SCHEMA_VERSION &&
            Array.isArray(parsed.factions) &&
            isRecord(parsed.regionControl)
          ) {
            const savedFactions = parsed.factions.filter(isFaction);
            const factionIds = new Set(savedFactions.map((faction) => faction.id));
            if (
              savedFactions.length === parsed.factions.length &&
              factionIds.size === savedFactions.length &&
              factionIds.has("neutral") &&
              hasCurrentBaseFactions(savedFactions)
            ) {
              const savedControls: Record<string, FactionId> = {};
              for (const [regionId, factionId] of Object.entries(
                parsed.regionControl,
              )) {
                if (
                  typeof factionId === "string" &&
                  factionIds.has(factionId)
                ) {
                  savedControls[regionId] = factionId;
                }
              }
              setFactions(savedFactions);
              setRegionControl(savedControls);
              if (
                isRecord(parsed.profile) &&
                typeof parsed.profile.username === "string" &&
                parsed.profile.username.trim().length >= 2 &&
                typeof parsed.profile.factionId === "string" &&
                factionIds.has(parsed.profile.factionId) &&
                parsed.profile.factionId !== "neutral" &&
                (parsed.profile.provider === "google" ||
                  parsed.profile.provider === "demo")
              ) {
                const profile: PlayerProfile = {
                  username: parsed.profile.username.trim(),
                  factionId: parsed.profile.factionId,
                  provider: parsed.profile.provider,
                };
                setPlayerProfile(profile);
                setPlayerFactionId(profile.factionId);
              }
              if (
                typeof parsed.xp === "number" &&
                Number.isSafeInteger(parsed.xp) &&
                parsed.xp >= 0
              ) {
                restoredExperience = parsed.xp;
              }
              setXp(restoredExperience);
              xpRef.current = restoredExperience;
              if (
                typeof parsed.coins === "number" &&
                Number.isSafeInteger(parsed.coins) &&
                parsed.coins >= 0
              ) {
                setCoins(parsed.coins);
              }
              if (typeof parsed.gold === "number" && parsed.gold >= 0) {
                setGold(parsed.gold);
              }
              if (typeof parsed.cases === "number" && parsed.cases >= 0) {
                setCases(parsed.cases);
              }
              if (
                typeof parsed.goldenCases === "number" &&
                parsed.goldenCases >= 0
              ) {
                setGoldenCases(parsed.goldenCases);
              }
              if (
                typeof parsed.bunkerLevel === "number" &&
                Number.isSafeInteger(parsed.bunkerLevel) &&
                parsed.bunkerLevel >= 0
              ) {
                setBunkerLevel(Math.min(4, parsed.bunkerLevel));
              }
              if (isRecord(parsed.battleState)) {
                const value = parsed.battleState;
                const roundValues = [
                  value.round,
                  value.attackerPool,
                  value.defenderPool,
                  value.attackerWins,
                  value.defenderWins,
                  value.defenderDamage,
                ];
                if (
                  roundValues.every(
                    (entry) =>
                      typeof entry === "number" &&
                      Number.isSafeInteger(entry) &&
                      entry >= 0,
                  ) &&
                  typeof value.ended === "boolean"
                ) {
                  setBattleState({
                    round: Math.min(3, Math.max(1, value.round as number)),
                    attackerPool: Math.min(300, value.attackerPool as number),
                    defenderPool: Math.min(300, value.defenderPool as number),
                    attackerWins: Math.min(2, value.attackerWins as number),
                    defenderWins: Math.min(2, value.defenderWins as number),
                    defenderDamage: value.defenderDamage as number,
                    ended: value.ended,
                  });
                  battleStateRef.current = {
                    round: Math.min(3, Math.max(1, value.round as number)),
                    attackerPool: Math.min(300, value.attackerPool as number),
                    defenderPool: Math.min(300, value.defenderPool as number),
                    attackerWins: Math.min(2, value.attackerWins as number),
                    defenderWins: Math.min(2, value.defenderWins as number),
                    defenderDamage: value.defenderDamage as number,
                    ended: value.ended,
                  };
                }
              }
              if (
                typeof parsed.skillUpgrades === "number" &&
                Number.isSafeInteger(parsed.skillUpgrades) &&
                parsed.skillUpgrades >= 0
              ) {
                setSkillUpgrades(parsed.skillUpgrades);
              }
              const savedCandidates = Array.isArray(parsed.candidateIds)
                ? [
                    ...new Set(
                      parsed.candidateIds.filter(
                        (factionId): factionId is string =>
                          typeof factionId === "string" &&
                          factionId !== "neutral" &&
                          factionIds.has(factionId),
                      ),
                    ),
                  ]
                : [];
              setCandidateIds(savedCandidates);
              const savedVotes: Record<string, number> = {};
              if (isRecord(parsed.electionVotes)) {
                for (const [factionId, votes] of Object.entries(
                  parsed.electionVotes,
                )) {
                  if (
                    savedCandidates.includes(factionId) &&
                    typeof votes === "number" &&
                    Number.isSafeInteger(votes) &&
                    votes >= 0
                  ) {
                    savedVotes[factionId] = votes;
                  }
                }
              }
              setElectionVotes(savedVotes);
              if (
                typeof parsed.playerElectionVote === "string" &&
                savedCandidates.includes(parsed.playerElectionVote)
              ) {
                setPlayerElectionVote(parsed.playerElectionVote);
              }
              if (
                typeof parsed.rulingFactionId === "string" &&
                factionIds.has(parsed.rulingFactionId) &&
                parsed.rulingFactionId !== "neutral"
              ) {
                setRulingFactionId(parsed.rulingFactionId);
              }
              if (typeof parsed.electionOpen === "boolean") {
                setElectionOpen(parsed.electionOpen);
              }
              if (
                typeof parsed.nextElectionAt === "number" &&
                Number.isFinite(parsed.nextElectionAt) &&
                parsed.nextElectionAt > 0
              ) {
                setNextElectionAt(parsed.nextElectionAt);
              }
              restoredMissionState = restoreMissionProgress(
                parsed.missionProgress,
                Date.now(),
                Math.floor(restoredExperience / XP_PER_LEVEL) + 1,
              );
            }
          }
        }
      } catch (error) {
        console.warn("Could not restore the saved War Syria state.", error);
      } finally {
        const initialMissionState =
          restoredMissionState ??
          createMissionProgress(
            Date.now(),
            Math.floor(restoredExperience / XP_PER_LEVEL) + 1,
          );
        missionProgressRef.current = initialMissionState;
        setMissionState(initialMissionState);
        recordMissionAction("login", 1);
        setNextElectionAt(
          (current) => current || fallbackElectionAt,
        );
        setStorageReady(true);
      }
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [cycleDurationMonths, recordMissionAction]);

  useEffect(() => {
    if (!storageReady || !nextElectionAt || !missionState) return;
    try {
      window.localStorage.setItem(
        SAVE_KEY,
        JSON.stringify({
          schemaVersion: SAVE_SCHEMA_VERSION,
          factions,
          regionControl,
          profile: playerProfile,
          candidateIds,
          electionVotes,
          playerElectionVote,
          rulingFactionId,
          electionOpen,
          cycleDurationMonths,
          nextElectionAt,
          xp,
          coins,
          gold,
          cases,
          goldenCases,
          skillUpgrades,
          bunkerLevel,
          battleState,
          missionProgress: missionState,
        }),
      );
    } catch (error) {
      console.warn("Could not persist the War Syria state.", error);
    }
  }, [
    storageReady,
    factions,
    regionControl,
    playerProfile,
    candidateIds,
    electionVotes,
    playerElectionVote,
    rulingFactionId,
    electionOpen,
    cycleDurationMonths,
    nextElectionAt,
    xp,
    coins,
    gold,
    cases,
    goldenCases,
    skillUpgrades,
    bunkerLevel,
    battleState,
    missionState,
  ]);

  const onRegionsLoaded = useCallback((loadedRegions: MapRegionSummary[]) => {
    setRegions(loadedRegions);
    setRegionControl((current) => {
      const next: Record<string, FactionId> = {};
      for (const region of loadedRegions) {
        next[region.id] =
          current[region.id] ?? INITIAL_CONTROL_FACTION_ID;
      }
      return next;
    });
    setTargetRegionId((current) => current || loadedRegions[0]?.id || "");
    setUprisingRegionId((current) => current || loadedRegions[0]?.id || "");
  }, []);

  const factionsById = useMemo(
    () => new globalThis.Map(factions.map((faction) => [faction.id, faction])),
    [factions],
  );
  const regionsWithControl = useMemo(
    () =>
      regions.map((region) => ({
        ...region,
        controllerId: regionControl[region.id] ?? "neutral",
      })),
    [regions, regionControl],
  );
  const taxRate =
    (laws.find((law) => law.effect === "tax")?.yes ?? 0) >
    (laws.find((law) => law.effect === "tax")?.no ?? 0)
      ? 8
      : 0;
  const productionBonus =
    ((laws.find((law) => law.effect === "production")?.yes ?? 0) >
    (laws.find((law) => law.effect === "production")?.no ?? 0)
      ? 25
      : 0) +
    skillUpgrades * 5;
  const damageBonus =
    ((laws.find((law) => law.effect === "damage")?.yes ?? 0) >
    (laws.find((law) => law.effect === "damage")?.no ?? 0)
      ? 20
      : 0) +
    skillUpgrades * 2;
  const playerLevel = Math.floor(xp / XP_PER_LEVEL) + 1;
  const xpWithinLevel = xp % XP_PER_LEVEL;
  const xpPercent = (xpWithinLevel / XP_PER_LEVEL) * 100;
  const claimableMissionCount = countClaimableMissions(missionState);
  const battleRegion = regionsWithControl.find(
    (region) => region.id === targetRegionId,
  );
  const defenderFactionId = battleRegion?.controllerId ?? INITIAL_CONTROL_FACTION_ID;
  const isConnectedToCapital = (() => {
    const capitals = regionsWithControl.filter(
      (region) =>
        region.controllerId === defenderFactionId &&
        /دمشق|damascus/i.test(region.name),
    );
    if (!capitals.length || !battleRegion) return true;
    const reachable = new Set<string>();
    const pending = capitals.map((region) => region.id);
    while (pending.length) {
      const currentId = pending.pop();
      if (!currentId || reachable.has(currentId)) continue;
      reachable.add(currentId);
      const current = regionsWithControl.find(({ id }) => id === currentId);
      for (const neighborId of current?.neighbors ?? []) {
        const neighbor = regionsWithControl.find(({ id }) => id === neighborId);
        if (
          neighbor?.controllerId === defenderFactionId &&
          !reachable.has(neighborId)
        ) {
          pending.push(neighborId);
        }
      }
    }
    return reachable.has(battleRegion.id);
  })();
  const supplyPenalty = isConnectedToCapital ? 0 : 25;
  const resistanceBonus = isUprisingBattle
    ? Math.min(30, Math.round((resistanceBar / 100) * 30))
    : 0;
  const bunkerBonus = Math.min(25, 5 + bunkerLevel * 5);
  const battleAttackerFactionId =
    activeBattle?.regionId === targetRegionId
      ? activeBattle.attackerFactionId
      : playerFactionId;
  const patrioticBonus =
    battleAttackerFactionId === playerFactionId ? 20 : 0;
  const combatStats: CombatStats = {
    skill: 14 + skillUpgrades * 2,
    weaponAttack: 0,
    precision,
    critChance,
    critDamage,
    armor,
    dodge,
    rankMultiplier: 1 + Math.floor(xp / 5000) * 0.1,
    battleBonus:
      damageBonus +
      patrioticBonus +
      resistanceBonus +
      bunkerBonus -
      supplyPenalty,
  };

  function advanceBattlePool(side: "attacker" | "defender", amount: number) {
    if (battleStateRef.current.ended || !activeBattle) return;
    const next = { ...battleStateRef.current };
    if (side === "attacker") {
      next.attackerPool = Math.min(300, next.attackerPool + amount);
    } else {
      next.defenderPool = Math.min(300, next.defenderPool + amount);
      next.defenderDamage += amount;
      const defenderName =
        factionsById.get(defenderFactionId)?.name ?? "قوات الدفاع";
      setFighterScores((current) => ({
        ...current,
        defenders: [
          {
            name: defenderName,
            factionId: defenderFactionId,
            damage: (current.defenders[0]?.damage ?? 0) + amount,
          },
        ],
      }));
    }
    const attackerWonRound = next.attackerPool >= 300;
    const defenderWonRound = next.defenderPool >= 300;
    if (attackerWonRound || defenderWonRound) {
      if (attackerWonRound) {
        next.attackerWins += 1;
        recordMissionAction("round-win", 1);
      } else {
        next.defenderWins += 1;
      }
      next.attackerPool = 0;
      next.defenderPool = 0;
      next.round = Math.min(3, next.round + 1);
      if (next.attackerWins >= 2 || next.defenderWins >= 2) {
        next.ended = true;
      }
    }
    battleStateRef.current = next;
    setBattleState(next);
    setEnemyHealth(Math.max(0, 300 - next.attackerPool));
    if (!next.ended) return;
    setActiveBattle(null);
    if (next.attackerWins >= 2) {
      const attackerId = activeBattle.attackerFactionId;
      setRegionControl((current) => ({ ...current, [targetRegionId]: attackerId }));
      recordMissionAction("capture", 1);
      setFlashRegionId(targetRegionId);
      setFlashToken((current) => current + 1);
      const regionName = battleRegion?.name ?? "الناحية";
      const factionName = factionsById.get(attackerId)?.name ?? "قواتك";
      setToast(`حُسمت جولتان وتمت السيطرة على ${regionName} لصالح ${factionName}`);
    } else {
      setToast("فاز المدافع بالجولتين، وبقيت السيطرة على الناحية كما هي");
    }
  }

  function synchronizeBattleResult(data: Record<string, unknown>) {
    const numericValues = [
      data.round_number,
      data.attacker_pool,
      data.defender_pool,
      data.attacker_round_wins,
      data.defender_round_wins,
      data.defender_damage,
    ];
    if (
      numericValues.some(
        (value) => typeof value !== "number" || !Number.isFinite(value),
      ) ||
      typeof data.status !== "string"
    ) {
      return null;
    }
    const next: BattleRoundState = {
      round: Math.min(3, Math.max(1, data.round_number as number)),
      attackerPool: Math.min(300, Math.max(0, data.attacker_pool as number)),
      defenderPool: Math.min(300, Math.max(0, data.defender_pool as number)),
      attackerWins: Math.min(2, Math.max(0, data.attacker_round_wins as number)),
      defenderWins: Math.min(2, Math.max(0, data.defender_round_wins as number)),
      defenderDamage: Math.max(0, data.defender_damage as number),
      ended: data.status !== "active",
    };
    battleStateRef.current = next;
    setBattleState(next);
    setEnemyHealth(Math.max(0, 300 - next.attackerPool));
    if (typeof data.health === "number") setHealth(data.health);
    if (typeof data.coins === "number") setCoins(data.coins);
    if (typeof data.cases === "number") setCases(data.cases);
    if (next.ended) setActiveBattle(null);
    return next;
  }

  async function defenderTick() {
    const supabase = getSupabaseClient();
    if (supabase && playerProfile?.provider === "google" && activeBattle) {
      try {
        const { data, error } = await supabase.rpc("execute_battle_action", {
          p_region_id: targetRegionId,
          p_weapon_tier: "standard",
          p_ammo_tier: "none",
          p_hits: 0,
          p_supply_penalty: supplyPenalty,
        });
        if (error) {
          console.error("Supabase battle tick failed", error);
          setToast(`تعذر تحديث جبهة المعركة: ${error.message}`);
          return;
        }
        if (!isRecord(data) || !synchronizeBattleResult(data)) {
          setToast("استجابة تحديث جبهة المعركة من الخادم غير مكتملة");
          return;
        }
        if (data.status === "cancelled") {
          setToast("حسم المدافع جولتين وانتهت المعركة");
        }
      } catch (error) {
        setToast(
          error instanceof Error
            ? `تعذر تحديث جبهة المعركة: ${error.message}`
            : "تعذر تحديث جبهة المعركة بسبب خطأ في الاتصال",
        );
      }
      return;
    }
    advanceBattlePool("defender", 12);
  }

  async function attack(weapon: WeaponTier, ammo: AmmoTier, hits: 1 | 5) {
    if (!activeBattle || battleState.ended || !targetRegionId) return;
    const supabase = getSupabaseClient();
    if (supabase && playerProfile?.provider === "google") {
      try {
        const { data, error } = await supabase.rpc("execute_battle_action", {
          p_region_id: targetRegionId,
          p_weapon_tier: weapon,
          p_ammo_tier: ammo,
          p_hits: hits,
          p_supply_penalty: supplyPenalty,
        });
        if (error) {
          setToast(`تعذر تنفيذ الهجوم: ${error.message}`);
          return;
        }
        if (
          !isRecord(data) ||
          !Array.isArray(data.hits) ||
          typeof data.damage !== "number"
        ) {
          setToast("استجابة الهجوم من الخادم غير مكتملة");
          return;
        }
        const totalDamage = data.damage;
        const next = synchronizeBattleResult(data);
        if (!next) {
          setToast("بيانات جولة المعركة من الخادم غير مكتملة");
          return;
        }
        const resolvedHits = data.hits.flatMap((hit) =>
          isRecord(hit) &&
          typeof hit.kind === "string" &&
          typeof hit.damage === "number"
            ? [{ kind: hit.kind, damage: hit.damage }]
            : [],
        );
        const defenderDamageDelta = Math.max(
          0,
          next.defenderDamage - battleState.defenderDamage,
        );
        if (defenderDamageDelta > 0) {
          const defenderName =
            factionsById.get(defenderFactionId)?.name ?? "قوات الدفاع";
          setFighterScores((current) => ({
            ...current,
            defenders: [
              {
                name: defenderName,
                factionId: defenderFactionId,
                damage:
                  (current.defenders[0]?.damage ?? 0) + defenderDamageDelta,
              },
            ],
          }));
        }
        const hitText: Record<string, string> = {
          critical: "ضربة حاسمة!",
          hit: "إصابة",
          miss: "مخطئ",
          dodge: "تفادي!",
        };
        for (const hit of resolvedHits) {
          setAttacks((count) => count + 1);
          recordMissionAction("battle-hit", 1);
          if (ammo !== "none") recordMissionAction("ammo", 1);
          if (hit.damage > 0) {
            recordMissionAction("battle-damage", hit.damage);
          }
          setBattleFeedback(
            `${hitText[hit.kind] ?? "إصابة"} ${hit.damage.toLocaleString("ar")} ضرر`,
          );
        }
        setDamage((count) => count + totalDamage);
        setFighterScores((current) => ({
          ...current,
          attackers: [
            {
              name: playerProfile.username,
              factionId: activeBattle.attackerFactionId,
              damage:
                (current.attackers.find(
                  (fighter) => fighter.name === playerProfile.username,
                )?.damage ?? 0) + totalDamage,
            },
          ],
        }));
        if (next.attackerWins > battleState.attackerWins) {
          recordMissionAction("round-win", next.attackerWins - battleState.attackerWins);
        }
        if (data.captured === true) {
          setRegionControl((current) => ({
            ...current,
            [targetRegionId]: activeBattle.attackerFactionId,
          }));
          recordMissionAction("capture", 1);
          setFlashRegionId(targetRegionId);
          setFlashToken((current) => current + 1);
          setToast(`تمت السيطرة على ${battleRegion?.name ?? "الناحية"}`);
        } else if (data.status === "cancelled") {
          setToast("فاز المدافع بالجولتين، وبقيت السيطرة كما هي");
        }
      } catch (error) {
        setToast(
          error instanceof Error
            ? `تعذر تنفيذ الهجوم: ${error.message}`
            : "تعذر تنفيذ الهجوم بسبب خطأ في الاتصال",
        );
      }
      return;
    }
    const weaponCost = weaponOptions[weapon].cost;
    const ammoCost = ammoOptions[ammo].cost;
    const eventText: Record<string, string> = {
      critical: "ضربة حاسمة!",
      hit: "إصابة",
      miss: "مخطئ",
      dodge: "تفادي!",
    };
    let remainingHealth = health;
    let remainingCoins = coins;
    const feedback: string[] = [];
    for (let index = 0; index < hits; index += 1) {
      if (remainingCoins < weaponCost + ammoCost) break;
      const hit = resolveCombatHit(
        { ...combatStats, weaponAttack: weaponOptions[weapon].bonus },
        ammo,
      );
      if (remainingHealth < hit.healthCost) break;
      remainingHealth -= hit.healthCost;
      remainingCoins -= weaponCost + ammoCost;
      setAttacks((count) => count + 1);
      recordMissionAction("battle-hit", 1);
      if (ammo !== "none") recordMissionAction("ammo", 1);
      if (hit.damage > 0) {
        setDamage((count) => count + hit.damage);
        setFighterScores((current) => ({
          ...current,
          attackers: [
            {
              name: playerProfile?.username ?? "المقاتل",
              factionId:
                activeBattle.attackerFactionId,
              damage:
                (current.attackers.find(
                  (fighter) =>
                    fighter.name === (playerProfile?.username ?? "المقاتل"),
                )?.damage ?? 0) + hit.damage,
            },
          ],
        }));
        recordMissionAction("battle-damage", hit.damage);
        advanceBattlePool("attacker", hit.damage);
        if (Math.random() < 0.05) {
          setCases((count) => count + 1);
          setToast("غنيمة! حصلت على صندوق من المعركة");
        }
      }
      feedback.push(`${eventText[hit.kind]} ${hit.damage} ضرر`);
      if (battleStateRef.current.ended) break;
    }
    setHealth(remainingHealth);
    setCoins(remainingCoins);
    if (feedback.length) setBattleFeedback(feedback.join(" · "));
  }

  async function healWithFood() {
    if (health >= 100) return;
    if (coins < 20) {
      setToast("تحتاج إلى 20 عملة لشراء الطعام العلاجي");
      return;
    }
    const supabase = getSupabaseClient();
    if (supabase && playerProfile?.provider === "google") {
      try {
        const { data, error } = await supabase.rpc("use_food");
        if (error) {
          setToast(`تعذر استخدام الطعام: ${error.message}`);
          return;
        }
        if (
          !isRecord(data) ||
          typeof data.health !== "number" ||
          typeof data.coins !== "number"
        ) {
          setToast("استجابة العلاج من الخادم غير مكتملة");
          return;
        }
        setHealth(data.health);
        setCoins(data.coins);
        recordMissionAction("heal", 1);
        setBattleFeedback(`استعدت ${Math.min(45, data.health - health)} صحة بالطعام`);
      } catch (error) {
        setToast(
          error instanceof Error
            ? `تعذر استخدام الطعام: ${error.message}`
            : "تعذر استخدام الطعام بسبب خطأ في الاتصال",
        );
      }
      return;
    }
    const restored = Math.min(45, 100 - health);
    setCoins((current) => current - 20);
    setHealth((current) => Math.min(100, current + restored));
    recordMissionAction("heal", 1);
    setBattleFeedback(`استعدت ${restored} صحة بالطعام`);
  }

  async function supportBunker() {
    if (bunkerLevel >= 4) {
      setToast("وصلت التحصينات إلى أقصى مستوى");
      return;
    }
    if (coins < 100) {
      setToast("تحتاج إلى 100 عملة لدعم القاعدة أو الملجأ");
      return;
    }
    const supabase = getSupabaseClient();
    if (supabase && playerProfile?.provider === "google") {
      try {
        const { data, error } = await supabase.rpc("support_bunker");
        if (error) {
          setToast(`تعذر دعم التحصينات: ${error.message}`);
          return;
        }
        if (
          !isRecord(data) ||
          typeof data.coins !== "number" ||
          typeof data.bunker_level !== "number"
        ) {
          setToast("استجابة دعم التحصينات من الخادم غير مكتملة");
          return;
        }
        setCoins(data.coins);
        setBunkerLevel(data.bunker_level);
        recordMissionAction("bunker", 1);
        setToast("تم دعم التحصينات العسكرية وزيادة مكافأة القاعدة");
      } catch (error) {
        setToast(
          error instanceof Error
            ? `تعذر دعم التحصينات: ${error.message}`
            : "تعذر دعم التحصينات بسبب خطأ في الاتصال",
        );
      }
      return;
    }
    setCoins((current) => current - 100);
    setBunkerLevel((current) => Math.min(4, current + 1));
    recordMissionAction("bunker", 1);
    setToast("تم دعم التحصينات العسكرية وزيادة مكافأة القاعدة");
  }

  async function openLootCase() {
    const useGolden = goldenCases > 0;
    if (!useGolden && cases < 1) {
      setToast("لا تملك صندوقاً. قاتل للحصول على فرصة غنيمة أو استلم مكافآت المهام");
      return;
    }
    const supabase = getSupabaseClient();
    if (supabase && playerProfile?.provider === "google") {
      try {
        const { data, error } = await supabase.rpc("open_player_case", {
          p_golden: useGolden,
        });
        if (error) {
          setToast(`تعذر فتح الصندوق: ${error.message}`);
          return;
        }
        if (
          !isRecord(data) ||
          typeof data.coins !== "number" ||
          typeof data.gold !== "number" ||
          typeof data.cases !== "number" ||
          typeof data.golden_cases !== "number" ||
          typeof data.xp !== "number"
        ) {
          setToast("استجابة الصندوق من الخادم غير مكتملة");
          return;
        }
        setCoins(data.coins);
        setGold(data.gold);
        setCases(data.cases);
        setGoldenCases(data.golden_cases);
        setXp(data.xp);
        xpRef.current = data.xp;
        recordMissionAction("case", 1);
        setToast(
          useGolden
            ? "فتحت صندوقاً ذهبياً واستلمت مكافأته"
            : `فتحت صندوقاً وحصلت على ${data.earned_coins} عملة`,
        );
      } catch (error) {
        setToast(
          error instanceof Error
            ? `تعذر فتح الصندوق: ${error.message}`
            : "تعذر فتح الصندوق بسبب خطأ في الاتصال",
        );
      }
      return;
    }
    if (useGolden) {
      setGoldenCases((current) => current - 1);
      setGold((current) => current + 5);
      setCoins((current) => current + 75);
      setXp((current) => current + 50);
      xpRef.current += 50;
      setToast("فتحت صندوقاً ذهبياً: +5 ذهب، +75 عملة، +50 XP");
    } else {
      setCases((current) => current - 1);
      const reward = 20 + Math.floor(Math.random() * 31);
      setCoins((current) => current + reward);
      setToast(`فتحت صندوقاً وحصلت على ${reward} عملة`);
    }
    recordMissionAction("case", 1);
  }

  function openFactionChat() {
    setFactionChatOpen(true);
    recordMissionAction("chat", 1);
  }

  async function work(jobCoins: number, jobPoints: number) {
    if (energy < 5 || entrepreneurship < 5) return;

    const supabase = getSupabaseClient();
    if (supabase && playerProfile?.provider === "google") {
      try {
        const { data, error } = await supabase.rpc("work_salary", {
          p_salary: jobCoins,
          p_pp: jobPoints,
        });
        if (error) {
          setToast(`تعذر إتمام العمل: ${error.message}`);
          return;
        }
        if (!isRecord(data)) {
          setToast("استجابة العمل من الخادم غير مكتملة");
          return;
        }
        if (typeof data.energy === "number") setEnergy(data.energy);
        if (typeof data.entrepreneurship === "number") {
          setEntrepreneurship(data.entrepreneurship);
        }
        if (typeof data.coins === "number") setCoins(data.coins);
        if (typeof data.political_points === "number") {
          setPoliticalPoints(data.political_points);
        }
        recordMissionAction("company", 1);
        recordMissionAction("production", jobPoints);
        setToast("اكتمل العمل وأُضيفت المكافأة إلى رصيدك");
      } catch (error) {
        setToast(
          error instanceof Error
            ? `تعذر إتمام العمل: ${error.message}`
            : "تعذر إتمام العمل بسبب خطأ في الاتصال",
        );
      }
      return;
    }

    const netCoins = Math.round(
      jobCoins * (1 + productionBonus / 100) * (1 - taxRate / 100),
    );
    setEnergy((current) => current - 5);
    setEntrepreneurship((current) => current - 5);
    setCoins((current) => current + netCoins);
    setPoliticalPoints((current) => current + jobPoints);
    recordMissionAction("company", 1);
    recordMissionAction("production", jobPoints);
  }

  async function vote(lawId: string, choice: PlayerVote) {
    if (playerVotes[lawId]) return;

    const supabase = getSupabaseClient();
    if (supabase && playerProfile?.provider === "google") {
      try {
        const { data, error } = await supabase.rpc("cast_law_vote", {
          p_law_id: lawId,
          p_choice: choice === "yes",
        });
        if (error) {
          setToast(`تعذر تسجيل التصويت: ${error.message}`);
          return;
        }
        if (!isRecord(data) || typeof data.yes !== "number" || typeof data.no !== "number") {
          setToast("استجابة التصويت من الخادم غير مكتملة");
          return;
        }
        const yesCount = data.yes;
        const noCount = data.no;
        setLaws((current) =>
          current.map((law) =>
            law.id === lawId
              ? { ...law, yes: yesCount, no: noCount }
              : law,
          ),
        );
        setPlayerVotes((current) => ({ ...current, [lawId]: choice }));
        recordMissionAction("vote", 1);
      } catch (error) {
        setToast(
          error instanceof Error
            ? `تعذر تسجيل التصويت: ${error.message}`
            : "تعذر تسجيل التصويت بسبب خطأ في الاتصال",
        );
      }
      return;
    }

    setLaws((current) =>
      current.map((law) =>
        law.id === lawId
          ? {
              ...law,
              yes: law.yes + (choice === "yes" ? 1 : 0),
              no: law.no + (choice === "no" ? 1 : 0),
            }
          : law,
      ),
    );
    setPlayerVotes((current) => ({ ...current, [lawId]: choice }));
    recordMissionAction("vote", 1);
  }

  function selectBattleTarget(regionId: string) {
    setTargetRegionId(regionId);
    setActiveBattle(null);
    battleStateRef.current = { ...initialBattleRounds };
    setBattleState({ ...initialBattleRounds });
    setEnemyHealth(100);
    setAttacks(0);
    setDamage(0);
  }

  async function startRegionBattle(regionId: string, uprising = false) {
    const target = regionsWithControl.find((region) => region.id === regionId);
    if (
      !target ||
      !playerFactionId ||
      target.controllerId === playerFactionId
    ) {
      return;
    }
    const supabase = getSupabaseClient();
    if (supabase && playerProfile?.provider === "google") {
      try {
        const { data, error } = await supabase.rpc("start_region_battle", {
          p_region_id: regionId,
          p_is_uprising: uprising,
        });
        if (error) {
          setToast(`تعذر بدء المعركة: ${error.message}`);
          return;
        }
        if (
          !isRecord(data) ||
          typeof data.region_id !== "string" ||
          typeof data.attacker_faction_id !== "string"
        ) {
          setToast("استجابة المعركة من الخادم غير مكتملة");
          return;
        }
        setTargetRegionId(data.region_id);
        setActiveBattle({
          regionId: data.region_id,
          attackerFactionId: data.attacker_faction_id,
        });
        const synced: BattleRoundState = {
          round: typeof data.round_number === "number" ? data.round_number : 1,
          attackerPool: typeof data.attacker_pool === "number" ? data.attacker_pool : 0,
          defenderPool: typeof data.defender_pool === "number" ? data.defender_pool : 0,
          attackerWins: typeof data.attacker_round_wins === "number" ? data.attacker_round_wins : 0,
          defenderWins: typeof data.defender_round_wins === "number" ? data.defender_round_wins : 0,
          defenderDamage: typeof data.defender_damage === "number" ? data.defender_damage : 0,
          ended: false,
        };
        battleStateRef.current = synced;
        setBattleState(synced);
        setEnemyHealth(Math.max(0, 300 - synced.attackerPool));
        setIsUprisingBattle(data.is_uprising === true || uprising);
        setFighterScores({ attackers: [], defenders: [] });
        setActiveTab("battles");
        if (uprising) recordMissionAction("uprising", 1);
        setToast(`بدأ الهجوم على ${target.name}`);
      } catch (error) {
        setToast(
          error instanceof Error
            ? `تعذر بدء المعركة: ${error.message}`
            : "تعذر بدء المعركة بسبب خطأ في الاتصال",
        );
      }
      return;
    }
    const joinsCurrentBattle = activeBattle?.regionId === regionId;
    setTargetRegionId(regionId);
    setActiveBattle({ regionId, attackerFactionId: playerFactionId });
    if (!joinsCurrentBattle) {
      battleStateRef.current = { ...initialBattleRounds };
      setBattleState({ ...initialBattleRounds });
      setEnemyHealth(300);
      setAttacks(0);
      setDamage(0);
      setFighterScores({ attackers: [], defenders: [] });
    }
    setIsUprisingBattle(false);
    setActiveTab("battles");
    if (uprising) recordMissionAction("uprising", 1);
    setToast(`بدأ الهجوم على ${target.name}`);
  }

  function defendRegion(regionId: string) {
    const target = regionsWithControl.find((region) => region.id === regionId);
    if (
      !target ||
      target.controllerId !== playerFactionId ||
      activeBattle?.regionId !== regionId
    ) {
      return;
    }
    setTargetRegionId(regionId);
    setActiveBattle({ regionId, attackerFactionId: playerFactionId });
    battleStateRef.current = { ...initialBattleRounds };
    setBattleState({ ...initialBattleRounds });
    setEnemyHealth(300);
    setAttacks(0);
    setDamage(0);
    setActiveTab("battles");
    setToast(`تم تعزيز الدفاع في ${target.name}`);
  }

  async function joinParty(factionId: FactionId) {
    if (!factionsById.has(factionId) || factionId === "neutral") return;
    const supabase = getSupabaseClient();
    if (supabase && playerProfile?.provider === "google") {
      try {
        const { error } = await supabase.rpc("join_faction", {
          p_faction_id: factionId,
        });
        if (error) {
          setToast(`تعذر الانضمام إلى القوات: ${error.message}`);
          return;
        }
      } catch (error) {
        setToast(
          error instanceof Error
            ? `تعذر الانضمام إلى القوات: ${error.message}`
            : "تعذر الانضمام إلى القوات بسبب خطأ في الاتصال",
        );
        return;
      }
    }
    setPlayerFactionId(factionId);
    setPlayerProfile((current) =>
      current ? { ...current, factionId } : current,
    );
  }

  async function createFaction(
    name: string,
    color: string,
    kind: "party" | "opposition",
  ) {
    if (!name.trim() || !isHexColor(color)) return;
    let id = `movement-${Date.now().toString(36)}`;
    let suffix = 1;
    while (factionsById.has(id)) {
      id = `movement-${Date.now().toString(36)}-${suffix}`;
      suffix += 1;
    }
    let newFaction: Faction = { id, name: name.trim(), color, kind };
    const supabase = getSupabaseClient();
    if (supabase && playerProfile?.provider === "google") {
      try {
        const { data, error } = await supabase.rpc("create_faction", {
          p_name_ar: name.trim(),
          p_color_hex: color,
          p_kind: kind,
        });
        if (error) {
          setToast(`تعذر إنشاء القوات: ${error.message}`);
          return;
        }
        const savedFaction = toFaction(data);
        if (!savedFaction) {
          setToast("استجابة إنشاء القوات من الخادم غير مكتملة");
          return;
        }
        newFaction = savedFaction;
        id = savedFaction.id;
      } catch (error) {
        setToast(
          error instanceof Error
            ? `تعذر إنشاء القوات: ${error.message}`
            : "تعذر إنشاء القوات بسبب خطأ في الاتصال",
        );
        return;
      }
    }
    setFactions((current) => [...current, newFaction]);
    setPlayerFactionId(id);
    setPlayerProfile((current) =>
      current ? { ...current, factionId: id } : current,
    );
    const alternativeParty = factions.find(
      (faction) => faction.kind !== "neutral",
    );
    setOppositionFactionId(
      kind === "opposition" ? id : alternativeParty?.id ?? "alpha",
    );
  }

  async function registerCandidate(factionId: FactionId) {
    if (
      !electionOpen ||
      factionId !== playerFactionId ||
      candidateIdsRef.current.includes(factionId)
    ) {
      return;
    }
    const supabase = getSupabaseClient();
    if (supabase && playerProfile?.provider === "google") {
      try {
        const { error } = await supabase.rpc("register_election_candidate", {
          p_faction_id: factionId,
        });
        if (error) {
          setToast(`تعذر تسجيل الترشح: ${error.message}`);
          return;
        }
      } catch (error) {
        setToast(
          error instanceof Error
            ? `تعذر تسجيل الترشح: ${error.message}`
            : "تعذر تسجيل الترشح بسبب خطأ في الاتصال",
        );
        return;
      }
    }
    const nextCandidates = [...candidateIdsRef.current, factionId];
    candidateIdsRef.current = nextCandidates;
    setCandidateIds(nextCandidates);
  }

  async function castElectionVote(factionId: FactionId) {
    if (
      !electionOpen ||
      playerElectionVote === factionId ||
      !candidateIds.includes(factionId) ||
      !factionsById.has(factionId)
    ) {
      return;
    }
    const supabase = getSupabaseClient();
    if (supabase && playerProfile?.provider === "google") {
      try {
        const { error } = await supabase.rpc("cast_election_vote", {
          p_faction_id: factionId,
        });
        if (error) {
          setToast(`تعذر تسجيل الصوت الانتخابي: ${error.message}`);
          return;
        }
      } catch (error) {
        setToast(
          error instanceof Error
            ? `تعذر تسجيل الصوت الانتخابي: ${error.message}`
            : "تعذر تسجيل التصويت بسبب خطأ في الاتصال",
        );
        return;
      }
    }
    const nextVotes = { ...electionVotesRef.current };
    if (playerElectionVote) {
      nextVotes[playerElectionVote] = Math.max(
        0,
        (nextVotes[playerElectionVote] ?? 0) - 1,
      );
    }
    nextVotes[factionId] = (nextVotes[factionId] ?? 0) + 1;
    electionVotesRef.current = nextVotes;
    setElectionVotes(nextVotes);
    setPlayerElectionVote(factionId);
    if (!playerElectionVote) recordMissionAction("vote", 1);
  }

  async function claimMission(missionId: MissionId) {
    const definition = missionDefinitions.find(
      (mission) => mission.id === missionId,
    );
    const now = Date.now();
    const currentLevel = Math.floor(xpRef.current / XP_PER_LEVEL) + 1;
    const current = restoreMissionProgress(
      missionProgressRef.current,
      now,
      currentLevel,
    );
    const task = definition ? getMissionVariant(definition, current) : null;
    if (
      !definition ||
      !task ||
      current.claimed[missionId] ||
      current.progress[missionId] < task.target
    ) {
      missionProgressRef.current = current;
      setMissionState(current);
      return;
    }

    const supabase = getSupabaseClient();
    if (supabase && playerProfile?.provider === "google") {
      try {
        const { data, error } = await supabase.rpc("claim_mission", {
          p_mission_id: missionId,
        });
        if (error) {
          setToast(`تعذر استلام المكافأة: ${error.message}`);
          return;
        }
        if (
          !isRecord(data) ||
          typeof data.xp !== "number" ||
          typeof data.coins !== "number"
        ) {
          setToast("استجابة المكافأة من الخادم غير مكتملة");
          return;
        }
        const nextExperience = data.xp;
        const nextLevel = Math.floor(nextExperience / XP_PER_LEVEL) + 1;
        const next = restoreMissionProgress(current, now, nextLevel);
        next.claimed[missionId] = true;
        missionProgressRef.current = next;
        setMissionState(next);
        xpRef.current = nextExperience;
        setXp(nextExperience);
        setCoins(data.coins);
        if (definition.period === "daily") {
          recordMissionAction("daily-claim", 1);
        }
        setToast(
          nextLevel > currentLevel
            ? `ارتقيت إلى المستوى Lv.${nextLevel}!`
            : `استلمت مكافأة: ${definition.title}`,
        );
      } catch (error) {
        setToast(
          error instanceof Error
            ? `تعذر استلام المكافأة: ${error.message}`
            : "تعذر استلام المكافأة بسبب خطأ في الاتصال",
        );
      }
      return;
    }

    const nextExperience = xpRef.current + definition.rewardXp;
    const nextLevel = Math.floor(nextExperience / XP_PER_LEVEL) + 1;
    const next = restoreMissionProgress(current, now, nextLevel);
    next.claimed[missionId] = true;
    missionProgressRef.current = next;
    setMissionState(next);
    xpRef.current = nextExperience;
    setXp(nextExperience);
    setCoins((currentCoins) => currentCoins + definition.rewardCoins);
    if (definition.period === "daily") {
      recordMissionAction("daily-claim", 1);
    }
    setToast(
      nextLevel > currentLevel
        ? `ارتقيت إلى المستوى Lv.${nextLevel}!`
        : `استلمت مكافأة: ${definition.title}`,
    );
  }

  async function claimMissionSet(period: MissionPeriod) {
    const current = missionProgressRef.current;
    if (
      !current ||
      current.bonusClaimed[period] ||
      countCompletedMissions(current, period) < missionSetRewards[period].count
    ) {
      return;
    }
    const reward = missionSetRewards[period];
    const supabase = getSupabaseClient();
    if (supabase && playerProfile?.provider === "google") {
      try {
        const { data, error } = await supabase.rpc("claim_mission_set_bonus", {
          p_cadence: period,
        });
        if (error) {
          setToast(`تعذر استلام مكافأة المجموعة: ${error.message}`);
          return;
        }
        if (
          !isRecord(data) ||
          typeof data.xp !== "number" ||
          typeof data.gold !== "number"
        ) {
          setToast("استجابة مكافأة المجموعة من الخادم غير مكتملة");
          return;
        }
        const next = restoreMissionProgress(
          current,
          Date.now(),
          Math.floor(data.xp / XP_PER_LEVEL) + 1,
        );
        next.bonusClaimed[period] = true;
        missionProgressRef.current = next;
        setMissionState(next);
        xpRef.current = data.xp;
        setXp(data.xp);
        setGold(data.gold);
        if (typeof data.cases === "number") setCases(data.cases);
        if (typeof data.golden_cases === "number") {
          setGoldenCases(data.golden_cases);
        }
      } catch (error) {
        setToast(
          error instanceof Error
            ? `تعذر استلام مكافأة المجموعة: ${error.message}`
            : "تعذر استلام مكافأة المجموعة بسبب خطأ في الاتصال",
        );
      }
      return;
    }
    const nextXp = xpRef.current + reward.xp;
    const next = restoreMissionProgress(
      current,
      Date.now(),
      Math.floor(nextXp / XP_PER_LEVEL) + 1,
    );
    next.bonusClaimed[period] = true;
    missionProgressRef.current = next;
    setMissionState(next);
    xpRef.current = nextXp;
    setXp(nextXp);
    setGold((value) => value + reward.gold);
    setCases((value) => value + reward.cases);
    setGoldenCases((value) => value + reward.goldenCases);
    setToast(`استلمت مكافأة مجموعة المهام ${period === "daily" ? "اليومية" : period === "weekly" ? "الأسبوعية" : "الشهرية"}`);
  }

  async function rerollMission(missionId: MissionId) {
    const current = missionProgressRef.current;
    const definition = missionDefinitions.find(({ id }) => id === missionId);
    if (!current || !definition) return;
    const free = current.rerolls[definition.period] === 0;
    if (!free && gold < 2) {
      setToast("تحتاج إلى ذهبين لإعادة تدوير مهمة إضافية");
      return;
    }
    const variantCount = definition.variants.length + 1;
    const variant = ((current.variants[missionId] ?? 0) + 1) % variantCount;
    const supabase = getSupabaseClient();
    let remainingGold = gold - (free ? 0 : 2);
    if (supabase && playerProfile?.provider === "google") {
      try {
        const { data, error } = await supabase.rpc("reroll_mission", {
          p_cadence: definition.period,
          p_mission_id: missionId,
          p_variant_index: variant,
        });
        if (error) {
          setToast(`تعذرت إعادة تدوير المهمة: ${error.message}`);
          return;
        }
        if (!isRecord(data) || typeof data.gold !== "number") {
          setToast("استجابة إعادة تدوير المهمة من الخادم غير مكتملة");
          return;
        }
        remainingGold = data.gold;
      } catch (error) {
        setToast(
          error instanceof Error
            ? `تعذرت إعادة تدوير المهمة: ${error.message}`
            : "تعذرت إعادة تدوير المهمة بسبب خطأ في الاتصال",
        );
        return;
      }
    }
    const next = {
      ...current,
      progress: { ...current.progress, [missionId]: 0 },
      claimed: { ...current.claimed, [missionId]: false },
      variants: { ...current.variants, [missionId]: variant },
      rerolls: {
        ...current.rerolls,
        [definition.period]: current.rerolls[definition.period] + 1,
      },
    };
    missionProgressRef.current = next;
    setMissionState(next);
    setGold(remainingGold);
    setToast(free ? "أُعيد تدوير المهمة مجاناً" : "أُعيد تدوير المهمة مقابل ذهبين");
  }

  async function upgradeSkill() {
    if (coins < 100) {
      setToast("تحتاج إلى 100 قطعة نقدية لتطوير المهارة");
      return;
    }
    const supabase = getSupabaseClient();
    if (supabase && playerProfile?.provider === "google") {
      try {
        const { data, error } = await supabase.rpc("upgrade_attack_skill");
        if (error) {
          setToast(`تعذر تطوير المهارة: ${error.message}`);
          return;
        }
        if (!isRecord(data) || typeof data.coins !== "number") {
          setToast("استجابة التطوير من الخادم غير مكتملة");
          return;
        }
        setCoins(data.coins);
        if (typeof data.attack_skill === "number") {
          setSkillUpgrades(data.attack_skill);
        }
        recordMissionAction("training", 1);
        setToast("تم تطوير محرك الشركة ومهارة الهجوم");
      } catch (error) {
        setToast(
          error instanceof Error
            ? `تعذر تطوير المهارة: ${error.message}`
            : "تعذر تطوير المهارة بسبب خطأ في الاتصال",
        );
      }
      return;
    }
    setCoins((current) => current - 100);
    setSkillUpgrades((current) => current + 1);
    recordMissionAction("training", 1);
    setToast("تم تطوير محرك الشركة ومهارة الهجوم");
  }

  async function startGoogleSignIn() {
    const supabase = getSupabaseClient();
    if (!supabase) return { provider: "demo" as const };

    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (data.session) {
      setGoogleAuthenticated(true);
      const metadata = data.session.user.user_metadata;
      const username =
        typeof metadata.full_name === "string"
          ? metadata.full_name
          : typeof metadata.name === "string"
            ? metadata.name
            : data.session.user.email?.split("@")[0] || "";
      setGoogleUsername(username);
      return { provider: "google" as const, username };
    }

    const { error: signInError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin },
    });
    if (signInError) throw signInError;
    return { provider: "google" as const, redirected: true };
  }

  async function completePlayerProfile(profile: PlayerProfile) {
    const supabase = getSupabaseClient();
    let onlineProfile: Record<string, unknown> | null = null;
    if (supabase && profile.provider === "google") {
      try {
        const { data, error } = await supabase.rpc("complete_profile", {
          p_username: profile.username,
          p_faction_id: profile.factionId,
        });
        if (error) {
          setToast(`تعذر حفظ ملف اللاعب على الخادم: ${error.message}`);
          return;
        }
        if (!isRecord(data)) {
          setToast("استجابة إنشاء الملف من الخادم غير مكتملة");
          return;
        }
        onlineProfile = data;
      } catch (error) {
        setToast(
          error instanceof Error
            ? `تعذر حفظ ملف اللاعب: ${error.message}`
            : "تعذر حفظ ملف اللاعب بسبب خطأ في الاتصال",
        );
        return;
      }
    }

    const savedProfile =
      onlineProfile &&
      typeof onlineProfile.username === "string" &&
      typeof onlineProfile.faction_id === "string"
        ? {
            ...profile,
            username: onlineProfile.username,
            factionId: onlineProfile.faction_id,
          }
        : profile;
    const isNewPlayer = playerProfile === null;
    setPlayerProfile(savedProfile);
    setPlayerFactionId(savedProfile.factionId);
    setProfileDialogOpen(false);
    if (isNewPlayer) {
      setXp(0);
      xpRef.current = 0;
      setCoins(250);
      setSkillUpgrades(0);
      setHealth(100);
      setEnergy(30);
      setEntrepreneurship(30);
      setPoliticalPoints(0);
      setAttacks(0);
      setDamage(0);
      setEnemyHealth(100);
      const cleanMissions = createMissionProgress(
        Date.now(),
        1,
      );
      missionProgressRef.current = cleanMissions;
      setMissionState(cleanMissions);
    }
    if (onlineProfile) {
      if (typeof onlineProfile.health === "number") setHealth(onlineProfile.health);
      if (typeof onlineProfile.energy === "number") setEnergy(onlineProfile.energy);
      if (typeof onlineProfile.entrepreneurship === "number") {
        setEntrepreneurship(onlineProfile.entrepreneurship);
      }
      if (typeof onlineProfile.coins === "number") setCoins(onlineProfile.coins);
      if (typeof onlineProfile.gold === "number") setGold(onlineProfile.gold);
      if (typeof onlineProfile.cases === "number") setCases(onlineProfile.cases);
      if (typeof onlineProfile.golden_cases === "number") {
        setGoldenCases(onlineProfile.golden_cases);
      }
      if (typeof onlineProfile.political_points === "number") {
        setPoliticalPoints(onlineProfile.political_points);
      }
      if (typeof onlineProfile.xp === "number") {
        setXp(onlineProfile.xp);
        xpRef.current = onlineProfile.xp;
      }
      if (typeof onlineProfile.attack_skill === "number") {
        setSkillUpgrades(onlineProfile.attack_skill);
      }
      if (typeof onlineProfile.precision === "number") {
        setPrecision(onlineProfile.precision);
      }
      if (typeof onlineProfile.crit_chance === "number") {
        setCritChance(onlineProfile.crit_chance);
      }
      if (typeof onlineProfile.crit_damage === "number") {
        setCritDamage(onlineProfile.crit_damage);
      }
      if (typeof onlineProfile.armor === "number") setArmor(onlineProfile.armor);
      if (typeof onlineProfile.dodge === "number") setDodge(onlineProfile.dodge);
      if (typeof onlineProfile.bunker_level === "number") {
        setBunkerLevel(onlineProfile.bunker_level);
      }
      if (typeof onlineProfile.resistance === "number") {
        setResistanceBar(onlineProfile.resistance);
      }
    }
    setToast(`مرحباً ${savedProfile.username}، أهلاً بك في War Syria`);
  }

  async function logoutPlayer() {
    try {
      const supabase = getSupabaseClient();
      if (supabase) {
        const { error } = await supabase.auth.signOut();
        if (error) {
          setToast(`تعذر تسجيل الخروج: ${error.message}`);
          return;
        }
      }
      setPlayerProfile(null);
      setPlayerFactionId("");
      setGoogleAuthenticated(false);
      setGoogleUsername("");
      setProfileDialogOpen(false);
      setToast("تم تسجيل الخروج. يمكنك تبديل الحساب الآن.");
    } catch (error) {
      setToast(
        error instanceof Error
          ? `تعذر تسجيل الخروج: ${error.message}`
          : "تعذر تسجيل الخروج. حاول مرة أخرى.",
      );
    }
  }

  async function closeElection() {
    if (!electionOpen) return;
    const supabase = getSupabaseClient();
    if (supabase && playerProfile?.provider === "google") {
      try {
        const { data, error } = await supabase.rpc("close_election_round");
        if (error) {
          setToast(`تعذر إغلاق صناديق الاقتراع: ${error.message}`);
          return;
        }
        if (!isRecord(data) || typeof data.winner_faction_id !== "string") {
          setToast("استجابة إغلاق الانتخابات من الخادم غير مكتملة");
          return;
        }
        const winner = data.winner_faction_id;
        rulingFactionIdRef.current = winner;
        setRulingFactionId(winner);
        setElectionDaysRemaining(0);
        setElectionOpen(false);
        setToast(
          `أُغلقت الصناديق وفاز ${factionsById.get(winner)?.name ?? "الحزب"}`,
        );
      } catch (error) {
        setToast(
          error instanceof Error
            ? `تعذر إغلاق صناديق الاقتراع: ${error.message}`
            : "تعذر إغلاق الانتخابات بسبب خطأ في الاتصال",
        );
      }
      return;
    }
    const winner = resolveElectionWinner(
      electionVotesRef.current,
      candidateIdsRef.current,
      rulingFactionIdRef.current,
    );
    if (winner) {
      rulingFactionIdRef.current = winner;
      setRulingFactionId(winner);
    }
    setElectionDaysRemaining(0);
    setElectionOpen(false);
    setToast(
      winner
        ? `أُغلقت الصناديق وفاز ${factionsById.get(winner)?.name ?? "الحزب"}`
        : "أُغلقت الصناديق دون مرشحين",
    );
  }

  async function startNewElection() {
    if (electionOpen) return;
    const supabase = getSupabaseClient();
    if (supabase && playerProfile?.provider === "google") {
      try {
        const { data, error } = await supabase.rpc("start_election_round");
        if (error) {
          setToast(`تعذر بدء جولة انتخابية: ${error.message}`);
          return;
        }
        if (!isRecord(data) || typeof data.ends_at !== "string") {
          setToast("استجابة الجولة الانتخابية من الخادم غير مكتملة");
          return;
        }
        const noCandidates: FactionId[] = [];
        const noVotes: Record<FactionId, number> = {};
        candidateIdsRef.current = noCandidates;
        electionVotesRef.current = noVotes;
        setCandidateIds(noCandidates);
        setElectionVotes(noVotes);
        setPlayerElectionVote(null);
        const nextAt = Date.parse(data.ends_at);
        setNextElectionAt(nextAt);
        setElectionDaysRemaining(
          Math.ceil((nextAt - Date.now()) / DAY_MILLISECONDS),
        );
        setElectionOpen(true);
        setToast("بدأت جولة انتخابية جديدة");
      } catch (error) {
        setToast(
          error instanceof Error
            ? `تعذر بدء جولة انتخابية: ${error.message}`
            : "تعذر بدء الانتخابات بسبب خطأ في الاتصال",
        );
      }
      return;
    }
    const noCandidates: FactionId[] = [];
    const noVotes: Record<FactionId, number> = {};
    candidateIdsRef.current = noCandidates;
    electionVotesRef.current = noVotes;
    setCandidateIds(noCandidates);
    setElectionVotes(noVotes);
    setPlayerElectionVote(null);
    const nextAt = getNextElectionAt(Date.now(), cycleDurationMonths);
    setNextElectionAt(nextAt);
    setElectionDaysRemaining(
      Math.ceil((nextAt - Date.now()) / DAY_MILLISECONDS),
    );
    setElectionOpen(true);
    setToast("بدأت جولة انتخابية جديدة");
  }

  async function launchUprising() {
    const target = regionsWithControl.find(
      (region) => region.id === uprisingRegionId,
    );
    if (!target || !factionsById.has(oppositionFactionId)) return;
    if (
      playerProfile?.provider === "google" &&
      target.controllerId !== playerFactionId
    ) {
      await startRegionBattle(target.id, true);
      return;
    }
    const attackerFactionId =
      playerProfile?.provider === "google"
        ? playerFactionId
        : oppositionFactionId;
    setTargetRegionId(target.id);
    setActiveBattle({
      regionId: target.id,
      attackerFactionId,
    });
    battleStateRef.current = { ...initialBattleRounds };
    setBattleState({ ...initialBattleRounds });
    setEnemyHealth(300);
    setAttacks(0);
    setDamage(0);
    setFighterScores({ attackers: [], defenders: [] });
    setIsUprisingBattle(true);
    recordMissionAction("uprising", 1);
    setActiveTab("battles");
    setToast(`بدأت الانتفاضة في ${target.name}`);
  }

  useEffect(() => {
    if (!toast) return;
    const timeout = setTimeout(() => setToast(""), 3000);
    return () => clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    electionVotesRef.current = electionVotes;
    candidateIdsRef.current = candidateIds;
    rulingFactionIdRef.current = rulingFactionId;
  }, [candidateIds, electionVotes, rulingFactionId]);

  useEffect(() => {
    if (!storageReady || !electionOpen || nextElectionAt <= 0) return;
    let timeout: number | null = null;
    const updateCountdown = () => {
      const remainingMilliseconds = Math.max(0, nextElectionAt - Date.now());
      setElectionDaysRemaining(
        Math.ceil(remainingMilliseconds / DAY_MILLISECONDS),
      );
      if (remainingMilliseconds > 0) {
        timeout = window.setTimeout(
          updateCountdown,
          Math.min(remainingMilliseconds, 60_000),
        );
        return;
      }

      const supabase = getSupabaseClient();
      if (supabase && playerProfile?.provider === "google") {
        void supabase.rpc("close_election_round").then(({ data, error }) => {
          if (error) {
            setToast(`تعذر إغلاق الانتخابات بعد انتهاء الدورة: ${error.message}`);
            return;
          }
          if (!isRecord(data) || typeof data.winner_faction_id !== "string") {
            setToast("استجابة إغلاق الانتخابات من الخادم غير مكتملة");
            return;
          }
          const winner = data.winner_faction_id;
          rulingFactionIdRef.current = winner;
          setRulingFactionId(winner);
          setElectionDaysRemaining(0);
          setElectionOpen(false);
          setToast(
            `انتهت الدورة وفاز ${factionsById.get(winner)?.name ?? "الحزب"}`,
          );
        });
        return;
      }

      const winner = resolveElectionWinner(
        electionVotesRef.current,
        candidateIdsRef.current,
        rulingFactionIdRef.current,
      );
      if (winner) {
        rulingFactionIdRef.current = winner;
        setRulingFactionId(winner);
      }
      setElectionDaysRemaining(0);
      setElectionOpen(false);
      setToast("انتهت الدورة الانتخابية وأُعلنت النتائج");
    };
    updateCountdown();
    return () => {
      if (timeout !== null) window.clearTimeout(timeout);
    };
  }, [electionOpen, factionsById, nextElectionAt, playerProfile, storageReady]);

  useEffect(() => {
    if (!storageReady) return;
    const refreshMissionPeriods = () => {
      const current = missionProgressRef.current;
      if (!current) return;
      const now = Date.now();
      const keys = missionPeriodKeys(now);
      if (
        current.periodKeys.daily === keys.daily &&
        current.periodKeys.weekly === keys.weekly &&
        current.periodKeys.monthly === keys.monthly
      ) {
        return;
      }
      if (current.periodKeys.daily !== keys.daily) {
        setHealth(100);
        setEnergy(30);
        setEntrepreneurship(30);
      }
      const level = Math.floor(xpRef.current / XP_PER_LEVEL) + 1;
      const next = restoreMissionProgress(current, now, level);
      missionProgressRef.current = next;
      setMissionState(next);
    };
    refreshMissionPeriods();
    const interval = window.setInterval(refreshMissionPeriods, 60_000);
    return () => window.clearInterval(interval);
  }, [storageReady]);

  return (
    <div
      className={`game-shell${activeTab === "map" ? " game-shell-map" : ""}`}
    >
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <span className="brand-mark">
              <Shield size={22} aria-hidden="true" />
            </span>
            <div>
              <p className="brand-name">WAR SYRIA</p>
              <p className="brand-caption">استراتيجيتك، مستقبل وطنك</p>
            </div>
          </div>
          <nav className="main-nav" aria-label="التنقل الرئيسي">
            {navigation.map(({ id, label, icon: Icon }) => (
              <button
                className={`nav-button${activeTab === id ? " active" : ""}`}
                type="button"
                key={id}
                onClick={() => setActiveTab(id)}
                aria-current={activeTab === id ? "page" : undefined}
              >
                <Icon size={17} aria-hidden="true" />
                {label}
                {id === "missions" && claimableMissionCount > 0 && (
                  <span className="nav-notification-badge">
                    {claimableMissionCount.toLocaleString("ar")}
                  </span>
                )}
              </button>
            ))}
          </nav>
          <div className="topbar-actions">
            <span className="online-status">
              <span className="status-dot" />
              الخادم يعمل
            </span>
            <button
              className="profile-button"
              type="button"
              onClick={() => setProfileDialogOpen(true)}
              aria-label="فتح ملف اللاعب"
            >
              <Users size={15} aria-hidden="true" />
              <span>{playerProfile?.username ?? "الملف الشخصي"}</span>
            </button>
            <span className="icon-button" aria-label="إشعارات">
              <Sparkles size={16} aria-hidden="true" />
            </span>
          </div>
        </div>
      </header>

      <section className="hud-wrap" aria-label="إحصائيات اللاعب">
        <div className="hud-inner">
          <HudStat
            icon={Heart}
            label="الصحة"
            value={`${health.toLocaleString("ar")}/100`}
          />
          <HudStat
            icon={Zap}
            label="الطاقة"
            value={`${energy.toLocaleString("ar")}/30`}
          />
          <HudStat
            icon={BriefcaseBusiness}
            label="ريادة الأعمال"
            value={`${entrepreneurship.toLocaleString("ar")}/30`}
          />
          <HudStat
            icon={Coins}
            label="العملات"
            value={coins.toLocaleString("ar")}
          />
          <div className="hud-level-wrap">
            <HudStat
              icon={Star}
              label="المستوى"
              value={`Lv.${playerLevel}`}
            />
            <div
              className="hud-xp-track"
              role="progressbar"
              aria-label="الخبرة إلى المستوى التالي"
              aria-valuemin={0}
              aria-valuemax={XP_PER_LEVEL}
              aria-valuenow={xpWithinLevel}
            >
              <span style={{ width: `${xpPercent}%` }} />
            </div>
            <small>
              {xpWithinLevel.toLocaleString("ar")} /{" "}
              {XP_PER_LEVEL.toLocaleString("ar")} XP
            </small>
          </div>
        </div>
        <div className="hud-policy-summary" aria-label="تأثير القوانين">
          <span>الإنتاج +{productionBonus}%</span>
          <span>الضريبة {taxRate}%</span>
          <span>ضرر المعركة +{damageBonus}%</span>
          <span>الذهب {gold.toLocaleString("ar")}</span>
          <span>الصناديق {cases.toLocaleString("ar")}</span>
          {goldenCases > 0 && (
            <span>الذهبية {goldenCases.toLocaleString("ar")}</span>
          )}
        </div>
      </section>

      <main
        className={`main-content${activeTab === "map" ? " main-content-map" : ""}`}
      >
        {activeTab === "map" && (
          <MapView
            regionControl={regionControl}
            factions={factions}
            playerFactionId={playerFactionId}
            flashRegionId={flashRegionId}
            flashToken={flashToken}
            activeBattleRegionId={activeBattle?.regionId ?? null}
            onStartRegionBattle={startRegionBattle}
            onDefendRegion={defendRegion}
            onRegionsLoaded={onRegionsLoaded}
          />
        )}
        {activeTab === "battles" && (
          <BattleView
            health={health}
            attacks={attacks}
            damage={damage}
            coins={coins}
            enemyHealth={enemyHealth}
            regions={regionsWithControl}
            targetRegionId={targetRegionId}
            playerFactionId={playerFactionId}
            activeBattle={activeBattle}
            factions={factions}
            stats={combatStats}
            battleState={battleState}
            feedback={battleFeedback}
            patrioticBonus={patrioticBonus}
            resistanceBonus={resistanceBonus}
            bunkerBonus={bunkerBonus}
            supplyPenalty={supplyPenalty}
            fighters={fighterScores}
            onSelectTarget={selectBattleTarget}
            onAttack={attack}
            onDefenderTick={defenderTick}
            onHeal={healWithFood}
            onTrain={upgradeSkill}
            onSupport={supportBunker}
            onOpenCase={openLootCase}
            onOpenChat={openFactionChat}
          />
        )}
        {activeTab === "companies" && (
          <CompaniesView
            energy={energy}
            entrepreneurship={entrepreneurship}
            politicalPoints={politicalPoints}
            coins={coins}
            skillUpgrades={skillUpgrades}
            taxRate={taxRate}
            productionBonus={productionBonus}
            onUpgradeSkill={upgradeSkill}
            onWork={work}
          />
        )}
        {activeTab === "politics" && (
          <PoliticsView
            laws={laws}
            playerVotes={playerVotes}
            factions={factions}
            regions={regionsWithControl}
            playerFactionId={playerFactionId}
            playerElectionVote={playerElectionVote}
            candidateIds={candidateIds}
            electionVotes={electionVotes}
            electionOpen={electionOpen}
            electionDaysRemaining={electionDaysRemaining}
            rulingFactionId={rulingFactionId}
            oppositionFactionId={oppositionFactionId}
            uprisingRegionId={uprisingRegionId}
            onVote={vote}
            onJoinParty={joinParty}
            onCreateFaction={createFaction}
            onRegisterCandidate={registerCandidate}
            onElectionVote={castElectionVote}
            onCloseElection={closeElection}
            onStartNewElection={startNewElection}
            onSelectOpposition={(factionId) => {
              if (
                factionsById.has(factionId) &&
                factionId !== "neutral"
              ) {
                setOppositionFactionId(factionId);
                const availableRegion = regionsWithControl.find(
                  (region) => region.controllerId !== factionId,
                );
                if (availableRegion) setUprisingRegionId(availableRegion.id);
              }
            }}
            onSelectUprisingRegion={setUprisingRegionId}
            onLaunchUprising={launchUprising}
          />
        )}
        {activeTab === "missions" && (
          <MissionsView
            missionState={missionState}
            gold={gold}
            onClaim={claimMission}
            onClaimSet={claimMissionSet}
            onReroll={rerollMission}
          />
        )}
        <footer className="shell-footer">
          <span>War Syria · لعبة استراتيجية جيوسياسية</span>
          <span>كل قرار يصنع فرقاً</span>
        </footer>
      </main>
      {toast && (
        <div className="game-toast" role="status" dir="rtl">
          <Check size={15} aria-hidden="true" />
          {toast}
        </div>
      )}
      {factionChatOpen && (
        <div className="onboarding-backdrop" role="presentation">
          <section
            className="faction-chat-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="faction-chat-title"
            dir="rtl"
          >
            <div className="panel-heading">
              <div className="panel-title-wrap">
                <span className="panel-icon">
                  <Users size={17} aria-hidden="true" />
                </span>
                <div>
                  <h2 id="faction-chat-title" className="panel-title">
                    دردشة الفصيل
                  </h2>
                  <p className="panel-subtitle">
                    {factionsById.get(playerFactionId)?.name ?? "قواتك"}
                  </p>
                </div>
              </div>
              <button
                className="onboarding-close"
                type="button"
                onClick={() => setFactionChatOpen(false)}
                aria-label="إغلاق دردشة الفصيل"
              >
                ×
              </button>
            </div>
            <div className="faction-chat-body">
              <p>قناة التواصل العسكرية للفصيل.</p>
              <small>
                تم تسجيل فتح الدردشة كتقدّم للمهمة. المحادثة المباشرة تتطلب إعداد قناة Supabase.
              </small>
            </div>
          </section>
        </div>
      )}
      {storageReady && (!playerProfile || profileDialogOpen) && (
        <PlayerOnboardingModal
          key={`${playerProfile?.username ?? "new"}-${googleAuthenticated}`}
          factions={factions}
          initialProfile={playerProfile}
          isInitialSetup={!playerProfile}
          googleAuthenticated={googleAuthenticated}
          googleUsername={googleUsername}
          onGoogleSignIn={startGoogleSignIn}
          onComplete={completePlayerProfile}
          onLogout={logoutPlayer}
          onClose={() => setProfileDialogOpen(false)}
        />
      )}
    </div>
  );
}
