export type FactionId = string;

export type Faction = {
  id: FactionId;
  name: string;
  color: string;
  kind: "party" | "opposition" | "neutral";
};

export const initialFactions: Faction[] = [
  { id: "alpha", name: "المعارضة السورية", color: "#10b981", kind: "party" },
  {
    id: "beta",
    name: "قوات سوريا الديمقراطية (قسد)",
    color: "#eab308",
    kind: "party",
  },
  { id: "gamma", name: "النظام السوري", color: "#dc2626", kind: "party" },
  { id: "delta", name: "الدروز", color: "#2563eb", kind: "party" },
  { id: "neutral", name: "محايد", color: "#334155", kind: "neutral" },
];

export function isFaction(value: unknown): value is Faction {
  if (typeof value !== "object" || value === null) return false;
  const faction = value as Partial<Faction>;
  return (
    typeof faction.id === "string" &&
    faction.id.trim().length > 0 &&
    typeof faction.name === "string" &&
    faction.name.trim().length > 0 &&
    typeof faction.color === "string" &&
    /^#[0-9a-f]{6}$/i.test(faction.color) &&
    (faction.kind === "party" ||
      faction.kind === "opposition" ||
      faction.kind === "neutral")
  );
}
