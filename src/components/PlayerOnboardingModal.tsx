"use client";

import { useState, type CSSProperties, type FormEvent } from "react";
import { ArrowRight, LogOut, ShieldCheck, UserRound } from "lucide-react";
import type { Faction, FactionId } from "../data/factions";
import FactionFlagPreview from "./FactionFlagPreview";

export type PlayerProfile = {
  username: string;
  factionId: FactionId;
  provider: "google" | "demo";
};

type GoogleSignInResult = {
  provider: PlayerProfile["provider"];
  username?: string;
  redirected?: boolean;
};

type PlayerOnboardingModalProps = {
  factions: Faction[];
  initialProfile: PlayerProfile | null;
  isInitialSetup: boolean;
  googleAuthenticated: boolean;
  googleUsername: string;
  onGoogleSignIn: () => Promise<GoogleSignInResult>;
  onComplete: (profile: PlayerProfile) => void;
  onLogout: () => void;
  onClose: () => void;
};

export default function PlayerOnboardingModal({
  factions,
  initialProfile,
  isInitialSetup,
  googleAuthenticated,
  googleUsername,
  onGoogleSignIn,
  onComplete,
  onLogout,
  onClose,
}: PlayerOnboardingModalProps) {
  const [username, setUsername] = useState(
    initialProfile?.username ?? googleUsername,
  );
  const [factionId, setFactionId] = useState<FactionId>(
    initialProfile?.factionId ?? "",
  );
  const [provider, setProvider] = useState<PlayerProfile["provider"] | null>(
    initialProfile?.provider ?? (googleAuthenticated ? "google" : null),
  );
  const [authMessage, setAuthMessage] = useState("");
  const [error, setError] = useState("");
  const [authPending, setAuthPending] = useState(false);

  const selectableFactions = factions.filter(
    (faction) =>
      ["alpha", "beta", "gamma", "delta"].includes(faction.id),
  );

  async function beginGoogleSignIn() {
    setError("");
    setAuthMessage("");
    setAuthPending(true);
    try {
      const result = await onGoogleSignIn();
      if (result.redirected) {
        setAuthMessage("جارٍ تحويلك إلى تسجيل الدخول عبر Google...");
        return;
      }
      setProvider(result.provider);
      if (result.username) {
        setUsername((current) => current || result.username || "");
      }
      setAuthMessage(
        result.provider === "demo"
          ? "تم تفعيل تسجيل الدخول التجريبي المحلي."
          : "تم التحقق من حساب Google. أكمل بيانات اللاعب.",
      );
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "تعذر تسجيل الدخول. حاول مرة أخرى.",
      );
    } finally {
      setAuthPending(false);
    }
  }

  function submitProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!provider || !username.trim() || !factionId) return;
    onComplete({
      username: username.trim(),
      factionId,
      provider,
    });
  }

  return (
    <div className="onboarding-backdrop" role="presentation">
      <section
        className="onboarding-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
        dir="rtl"
      >
        <div className="onboarding-heading">
          <span className="onboarding-icon">
            <ShieldCheck size={20} aria-hidden="true" />
          </span>
          <div>
            <p className="onboarding-eyebrow">
              {isInitialSetup ? "ابدأ رحلتك" : "إعدادات اللاعب"}
            </p>
            <h2 id="onboarding-title">
              {isInitialSetup ? "مرحباً بك في War Syria" : "ملف اللاعب"}
            </h2>
            <p>سجّل حسابك واختر القوات التي تريد الانضمام إليها.</p>
          </div>
          {!isInitialSetup && (
            <button
              className="onboarding-close"
              type="button"
              onClick={onClose}
              aria-label="إغلاق ملف اللاعب"
            >
              ×
            </button>
          )}
        </div>

        <button
          className={`google-signin-button${provider ? " authenticated" : ""}`}
          type="button"
          onClick={beginGoogleSignIn}
          disabled={authPending}
        >
          <span className="google-mark">G</span>
          {authPending
            ? "جارٍ التحقق..."
            : provider === "google"
              ? "تم تسجيل الدخول عبر Google"
              : "تسجيل الدخول عبر Google"}
        </button>
        {authMessage && <p className="onboarding-message">{authMessage}</p>}
        {error && (
          <p className="onboarding-error" role="alert">
            {error}
          </p>
        )}

        <form className="onboarding-form" onSubmit={submitProfile}>
          <label className="onboarding-username">
            <span>
              <UserRound size={14} aria-hidden="true" />
              اسم المستخدم
            </span>
            <input
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="اكتب اسمك داخل اللعبة"
              minLength={2}
              maxLength={24}
              required
            />
          </label>

          <fieldset className="faction-choice-fieldset">
            <legend>اختر القوات التي تريد الانضمام إليها</legend>
            <div className="faction-choice-grid">
              {selectableFactions.map((faction) => (
                <button
                  className={`faction-choice-card${factionId === faction.id ? " selected" : ""}`}
                  type="button"
                  key={faction.id}
                  onClick={() => setFactionId(faction.id)}
                  style={{ "--faction-accent": faction.color } as CSSProperties}
                  aria-pressed={factionId === faction.id}
                >
                  <FactionFlagPreview faction={faction} />
                  <span className="faction-choice-name">{faction.name}</span>
                  <span
                    className="faction-choice-color"
                    style={{ background: faction.color }}
                  />
                </button>
              ))}
            </div>
          </fieldset>

          <button
            className="onboarding-submit"
            type="submit"
            disabled={!provider || username.trim().length < 2 || !factionId}
          >
            {isInitialSetup ? "إنشاء ملف اللاعب" : "حفظ الملف"}
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        </form>

        {!isInitialSetup && (
          <button
            className="onboarding-logout"
            type="button"
            onClick={onLogout}
          >
            <LogOut size={14} aria-hidden="true" />
            تسجيل الخروج / تبديل الحساب (وضع التطوير)
          </button>
        )}
      </section>
    </div>
  );
}
