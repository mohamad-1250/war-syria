"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Map as MapLibreMap,
  type GeoJSONSource,
  type MapLayerMouseEvent,
  NavigationControl,
  setWorkerUrl,
} from "maplibre-gl";
import type {
  Feature,
  FeatureCollection,
  Geometry,
  LineString,
  MultiPolygon,
  Point,
  Polygon,
  Position,
} from "geojson";
import {
  Shield,
  Swords,
  X,
} from "lucide-react";
import type { Faction, FactionId } from "../data/factions";
import type { MapRegionSummary } from "../data/game-types";
import "maplibre-gl/dist/maplibre-gl.css";

type Coordinate = [number, number];
type BoundarySegment = {
  key: string;
  coordinates: [Coordinate, Coordinate];
};
type AdministrativeRegion = MapRegionSummary & {
  area: number;
  boundarySegments: BoundarySegment[];
};
type ClusterEmblemProperties = {
  faction_id: string;
  region_count: number;
  cluster_area: number;
  size_factor: number;
};
const REGION_FILL_LAYER = "adm3-faction-fill";
const NEUTRAL_ID = "neutral";

const SYRIA_MAX_BOUNDS: [[number, number], [number, number]] = [
  [33.5, 31.2],
  [44.5, 38.5],
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isPosition(value: unknown): value is Position {
  return (
    Array.isArray(value) &&
    value.length >= 2 &&
    typeof value[0] === "number" &&
    typeof value[1] === "number"
  );
}

function isPolygonCoordinates(value: unknown): value is Position[][] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(
      (ring) => Array.isArray(ring) && ring.length > 0 && ring.every(isPosition),
    )
  );
}

function parseAdm3Geometry(value: Record<string, unknown>): Polygon | MultiPolygon {
  if (value.type === "Polygon" && isPolygonCoordinates(value.coordinates)) {
    return { type: "Polygon", coordinates: value.coordinates };
  }
  if (
    value.type === "MultiPolygon" &&
    Array.isArray(value.coordinates) &&
    value.coordinates.length > 0 &&
    value.coordinates.every(isPolygonCoordinates)
  ) {
    return { type: "MultiPolygon", coordinates: value.coordinates };
  }
  throw new Error("ADM3 feature has invalid polygon coordinates.");
}

function coordinateKey(coordinate: Coordinate) {
  return `${coordinate[0].toFixed(5)},${coordinate[1].toFixed(5)}`;
}

function boundarySegmentsFromCoordinates(
  geometry: Geometry,
): BoundarySegment[] {
  const polygons: Position[][][] =
    geometry.type === "Polygon"
      ? [geometry.coordinates]
      : geometry.type === "MultiPolygon"
        ? geometry.coordinates
        : [];
  const segments: BoundarySegment[] = [];

  for (const polygon of polygons) {
    for (const ring of polygon) {
      for (let index = 1; index < ring.length; index += 1) {
        const start: Coordinate = [ring[index - 1][0], ring[index - 1][1]];
        const end: Coordinate = [ring[index][0], ring[index][1]];
        const startKey = coordinateKey(start);
        const endKey = coordinateKey(end);
        if (startKey === endKey) continue;
        segments.push({
          key: startKey < endKey ? `${startKey}|${endKey}` : `${endKey}|${startKey}`,
          coordinates: [start, end],
        });
      }
    }
  }

  return segments;
}

function polygonCentroid(ring: Position[]): {
  area: number;
  centroid: Coordinate;
} {
  let twiceArea = 0;
  let x = 0;
  let y = 0;

  for (let index = 0; index < ring.length - 1; index += 1) {
    const [x1, y1] = ring[index];
    const [x2, y2] = ring[index + 1];
    const cross = x1 * y2 - x2 * y1;
    twiceArea += cross;
    x += (x1 + x2) * cross;
    y += (y1 + y2) * cross;
  }
  if (Math.abs(twiceArea) < 1e-10) {
    const points = ring.slice(0, -1);
    return {
      area: 0,
      centroid: [
        points.reduce((sum, point) => sum + point[0], 0) / points.length,
        points.reduce((sum, point) => sum + point[1], 0) / points.length,
      ],
    };
  }
  return {
    area: Math.abs(twiceArea / 2),
    centroid: [x / (3 * twiceArea), y / (3 * twiceArea)],
  };
}

function geometryArea(geometry: Geometry) {
  const polygons: Position[][][] =
    geometry.type === "Polygon"
      ? [geometry.coordinates]
      : geometry.type === "MultiPolygon"
        ? geometry.coordinates
        : [];
  return polygons.reduce((total, polygon) => {
    const outerRingArea = polygon[0] ? polygonCentroid(polygon[0]).area : 0;
    const holesArea = polygon
      .slice(1)
      .reduce((area, ring) => area + polygonCentroid(ring).area, 0);
    return total + Math.max(0, outerRingArea - holesArea);
  }, 0);
}

function centroidFromGeometry(geometry: Geometry): Coordinate {
  const polygons: Position[][][] =
    geometry.type === "Polygon"
      ? [geometry.coordinates]
      : geometry.type === "MultiPolygon"
        ? geometry.coordinates
        : [];
  let weightedX = 0;
  let weightedY = 0;
  let totalArea = 0;
  for (const polygon of polygons) {
    const outerRing = polygon[0];
    if (!outerRing || outerRing.length === 0) continue;
    const result = polygonCentroid(outerRing);
    weightedX += result.centroid[0] * result.area;
    weightedY += result.centroid[1] * result.area;
    totalArea += result.area;
  }
  if (totalArea > 0) return [weightedX / totalArea, weightedY / totalArea];
  const firstPolygon = polygons[0];
  const firstPoint = firstPolygon?.[0]?.[0];
  if (firstPoint) return [firstPoint[0], firstPoint[1]];
  throw new Error("ADM3 feature has no valid polygon centroid.");
}

function boundsFromCoordinates(
  coordinates: unknown,
): AdministrativeRegion["bounds"] {
  const bounds = {
    west: Number.POSITIVE_INFINITY,
    south: Number.POSITIVE_INFINITY,
    east: Number.NEGATIVE_INFINITY,
    north: Number.NEGATIVE_INFINITY,
  };

  const visit = (value: unknown) => {
    if (!Array.isArray(value)) return;
    if (
      value.length >= 2 &&
      typeof value[0] === "number" &&
      typeof value[1] === "number"
    ) {
      bounds.west = Math.min(bounds.west, value[0]);
      bounds.south = Math.min(bounds.south, value[1]);
      bounds.east = Math.max(bounds.east, value[0]);
      bounds.north = Math.max(bounds.north, value[1]);
      return;
    }
    value.forEach(visit);
  };

  visit(coordinates);
  if (
    !Number.isFinite(bounds.west) ||
    !Number.isFinite(bounds.south) ||
    !Number.isFinite(bounds.east) ||
    !Number.isFinite(bounds.north)
  ) {
    throw new Error("ADM3 feature has no valid polygon coordinates.");
  }

  return [
    [bounds.west, bounds.south],
    [bounds.east, bounds.north],
  ];
}

function parseAdm3Regions(value: unknown): AdministrativeRegion[] {
  if (
    !isRecord(value) ||
    value.type !== "FeatureCollection" ||
    !Array.isArray(value.features)
  ) {
    throw new Error("ADM3 data is not a GeoJSON FeatureCollection.");
  }

  const ids = new Set<string>();
  const regions = value.features.map((feature, index) => {
    if (
      !isRecord(feature) ||
      !isRecord(feature.properties) ||
      !isRecord(feature.geometry) ||
      !Array.isArray(feature.geometry.coordinates)
    ) {
      throw new Error(`ADM3 feature ${index + 1} is malformed.`);
    }

    const { shapeName, shapeID, shapeType } = feature.properties;
    if (
      typeof shapeName !== "string" ||
      shapeName.trim() === "" ||
      typeof shapeID !== "string" ||
      shapeID.trim() === "" ||
      shapeType !== "ADM3" ||
      (feature.geometry.type !== "Polygon" &&
        feature.geometry.type !== "MultiPolygon")
    ) {
      throw new Error(`ADM3 feature ${index + 1} has invalid properties.`);
    }
    if (ids.has(shapeID)) {
      throw new Error(`ADM3 feature ID "${shapeID}" is duplicated.`);
    }
    ids.add(shapeID);
    const geometry = parseAdm3Geometry(feature.geometry);

    return {
      id: shapeID,
      name: shapeName,
      bounds: boundsFromCoordinates(feature.geometry.coordinates),
      centroid: centroidFromGeometry(geometry),
      area: geometryArea(geometry),
      boundarySegments: boundarySegmentsFromCoordinates(geometry),
    };
  });

  if (regions.length === 0) {
    throw new Error("ADM3 data does not contain any subdistricts.");
  }
  return regions;
}

function rasterStyle() {
  return {
    version: 8 as const,
    sources: {
      "arcgis-dark": {
        type: "raster" as const,
        tiles: [
          "https://server.arcgisonline.com/arcgis/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
        ],
        tileSize: 256,
        attribution: "Tiles © Esri — Sources: Esri, HERE, Garmin, USGS",
      },
    },
    layers: [
      {
        id: "arcgis-dark-layer",
        type: "raster" as const,
        source: "arcgis-dark",
      },
    ],
  };
}

function asFeatureCollection<T extends Geometry, P extends Record<string, unknown>>(
  features: Feature<T, P>[],
): FeatureCollection<T, P> {
  return { type: "FeatureCollection", features };
}

function roundedRectPath(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.lineTo(x + width - radius, y);
  context.quadraticCurveTo(x + width, y, x + width, y + radius);
  context.lineTo(x + width, y + height - radius);
  context.quadraticCurveTo(
    x + width,
    y + height,
    x + width - radius,
    y + height,
  );
  context.lineTo(x + radius, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - radius);
  context.lineTo(x, y + radius);
  context.quadraticCurveTo(x, y, x + radius, y);
  context.closePath();
}

function drawStar(
  context: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  outerRadius: number,
  color: string,
) {
  const innerRadius = outerRadius * 0.43;
  context.beginPath();
  for (let point = 0; point < 10; point += 1) {
    const radius = point % 2 === 0 ? outerRadius : innerRadius;
    const angle = -Math.PI / 2 + (point * Math.PI) / 5;
    const x = centerX + Math.cos(angle) * radius;
    const y = centerY + Math.sin(angle) * radius;
    if (point === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.closePath();
  context.fillStyle = color;
  context.fill();
}

function factionIcon(faction: Faction): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = 72;
  canvas.height = 48;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D context is unavailable.");

  roundedRectPath(context, 1, 1, 70, 46, 6);
  context.save();
  context.clip();
  const stripeHeight = canvas.height / 3;

  if (faction.id === "gamma") {
    ["#ce1126", "#ffffff", "#000000"].forEach((color, index) => {
      context.fillStyle = color;
      context.fillRect(0, index * stripeHeight, canvas.width, stripeHeight);
    });
    [27, 45].forEach((x) => drawStar(context, x, 24, 5.5, "#007a3d"));
  } else if (faction.id === "alpha") {
    ["#007a3d", "#ffffff", "#000000"].forEach((color, index) => {
      context.fillStyle = color;
      context.fillRect(0, index * stripeHeight, canvas.width, stripeHeight);
    });
    [18, 36, 54].forEach((x) => drawStar(context, x, 24, 4.8, "#ce1126"));
  } else if (faction.id === "beta") {
    context.fillStyle = "#facc15";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.beginPath();
    context.arc(36, 24, 13, 0, Math.PI * 2);
    context.fillStyle = "#dc2626";
    context.fill();
    context.strokeStyle = "#111827";
    context.lineWidth = 2.5;
    context.stroke();
    context.beginPath();
    context.arc(36, 24, 9.5, 0, Math.PI * 2);
    context.strokeStyle = "#ffffff";
    context.lineWidth = 2;
    context.stroke();
    context.beginPath();
    context.arc(36, 24, 5.5, 0, Math.PI * 2);
    context.fillStyle = "#007a3d";
    context.fill();
    drawStar(context, 36, 24, 3.2, "#ffffff");
  } else if (faction.id === "delta") {
    ["#00a651", "#ed1c24", "#ffde00", "#0066cc", "#ffffff"].forEach(
      (color, index) => {
        context.fillStyle = color;
        context.fillRect(0, index * (canvas.height / 5), canvas.width, canvas.height / 5);
      },
    );
  } else {
    context.fillStyle = faction.color;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "rgba(255, 255, 255, 0.3)";
    context.fillRect(0, stripeHeight, canvas.width, stripeHeight);
    context.fillStyle = "rgba(0, 0, 0, 0.28)";
    context.fillRect(0, stripeHeight * 2, canvas.width, stripeHeight);
    drawStar(context, 36, 24, 5, "#ffffff");
  }
  context.restore();

  roundedRectPath(context, 1.5, 1.5, 69, 45, 5.5);
  context.lineWidth = faction.id === "beta" ? 3 : 2;
  context.strokeStyle = faction.id === "beta" ? "#111827" : "#f8fafc";
  context.stroke();
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

type IndexedEdge = {
  coordinates: [Coordinate, Coordinate];
  regionIds: Set<string>;
};

type RegionCluster = {
  factionId: FactionId;
  regions: AdministrativeRegion[];
  area: number;
  center: Coordinate;
};

function indexRegionEdges(regions: AdministrativeRegion[]) {
  const edges = new Map<string, IndexedEdge>();
  for (const region of regions) {
    for (const segment of region.boundarySegments) {
      const edge = edges.get(segment.key) ?? {
        coordinates: segment.coordinates,
        regionIds: new Set<string>(),
      };
      edge.regionIds.add(region.id);
      edges.set(segment.key, edge);
    }
  }
  return edges;
}

function adjacencyFromEdges(edges: Map<string, IndexedEdge>) {
  const regionsByVertex = new Map<string, Set<string>>();
  for (const edge of edges.values()) {
    for (const coordinate of edge.coordinates) {
      const vertexKey = coordinateKey(coordinate);
      const regionIds = regionsByVertex.get(vertexKey) ?? new Set<string>();
      edge.regionIds.forEach((regionId) => regionIds.add(regionId));
      regionsByVertex.set(vertexKey, regionIds);
    }
  }

  const adjacency = new Map<string, Set<string>>();
  for (const regionIdsAtVertex of regionsByVertex.values()) {
    const regionIds = [...regionIdsAtVertex];
    for (const regionId of regionIds) {
      const neighbors = adjacency.get(regionId) ?? new Set<string>();
      for (const neighborId of regionIds) {
        if (neighborId !== regionId) neighbors.add(neighborId);
      }
      adjacency.set(regionId, neighbors);
    }
  }
  return adjacency;
}

function frontlineFeatures(
  edges: Map<string, IndexedEdge>,
  regionControl: Record<string, FactionId>,
  factionsById: Map<FactionId, Faction>,
): Feature<LineString, { color: string }>[] {
  const lines: Feature<LineString, { color: string }>[] = [];
  for (const edge of edges.values()) {
    const [firstRegionId, secondRegionId] = edge.regionIds;
    if (!secondRegionId) continue;
    const firstFactionId = regionControl[firstRegionId] ?? NEUTRAL_ID;
    const secondFactionId = regionControl[secondRegionId] ?? NEUTRAL_ID;
    if (firstFactionId === secondFactionId) continue;
    const faction = factionsById.get(firstFactionId);
    lines.push({
      type: "Feature",
      properties: {
        color:
          faction?.color ??
          factionsById.get(NEUTRAL_ID)?.color ??
          "#334155",
      },
      geometry: { type: "LineString", coordinates: edge.coordinates },
    });
  }
  return lines;
}

function outerBorderFeatures(
  edges: Map<string, IndexedEdge>,
): Feature<LineString, { outline: true }>[] {
  return [...edges.values()]
    .filter((edge) => edge.regionIds.size === 1)
    .map((edge) => ({
      type: "Feature",
      properties: { outline: true },
      geometry: { type: "LineString", coordinates: edge.coordinates },
    }));
}

function clusterEmblemFeatures(
  regions: AdministrativeRegion[],
  adjacency: Map<string, Set<string>>,
  regionControl: Record<string, FactionId>,
): Feature<Point, ClusterEmblemProperties>[] {
  const regionsById = new Map(regions.map((region) => [region.id, region]));
  const visited = new Set<string>();
  const clusters: RegionCluster[] = [];

  for (const region of regions) {
    const factionId = regionControl[region.id];
    if (!factionId || visited.has(region.id)) continue;

    const members: AdministrativeRegion[] = [];
    const pending = [region.id];
    visited.add(region.id);
    while (pending.length > 0) {
      const regionId = pending.pop();
      if (!regionId) continue;
      const member = regionsById.get(regionId);
      if (!member) continue;
      members.push(member);
      for (const neighborId of adjacency.get(regionId) ?? []) {
        if (
          !visited.has(neighborId) &&
          regionControl[neighborId] === factionId
        ) {
          visited.add(neighborId);
          pending.push(neighborId);
        }
      }
    }

    const area = members.reduce((total, member) => total + member.area, 0);
    const weightedArea = members.reduce(
      (total, member) => total + Math.max(member.area, Number.EPSILON),
      0,
    );
    const weightedCenter: Coordinate = [
      members.reduce(
        (total, member) =>
          total + member.centroid[0] * Math.max(member.area, Number.EPSILON),
        0,
      ) / weightedArea,
      members.reduce(
        (total, member) =>
          total + member.centroid[1] * Math.max(member.area, Number.EPSILON),
        0,
      ) / weightedArea,
    ];
    const centerRegion = members.reduce((closest, member) => {
      const closestDistance =
        (closest.centroid[0] - weightedCenter[0]) ** 2 +
        (closest.centroid[1] - weightedCenter[1]) ** 2;
      const memberDistance =
        (member.centroid[0] - weightedCenter[0]) ** 2 +
        (member.centroid[1] - weightedCenter[1]) ** 2;
      return memberDistance < closestDistance ? member : closest;
    });
    clusters.push({
      factionId,
      regions: members,
      area,
      center: centerRegion.centroid,
    });
  }

  const maxRegionCount = Math.max(1, ...clusters.map(({ regions: members }) => members.length));
  const maxArea = Math.max(Number.EPSILON, ...clusters.map(({ area }) => area));
  return clusters.map((cluster) => {
    const regionCount = cluster.regions.length;
    const countScale = Math.sqrt(regionCount / maxRegionCount);
    const areaScale = Math.sqrt(cluster.area / maxArea);
    const sizeFactor = 0.68 + 0.52 * ((countScale + areaScale) / 2);
    return {
      type: "Feature" as const,
      properties: {
        faction_id: cluster.factionId,
        region_count: regionCount,
        cluster_area: cluster.area,
        size_factor: sizeFactor,
      },
      geometry: { type: "Point" as const, coordinates: cluster.center },
    };
  });
}

type SyriaMapProps = {
  regionControl: Record<string, FactionId>;
  factions: Faction[];
  playerFactionId: FactionId;
  flashRegionId: string | null;
  flashToken: number;
  activeBattleRegionId: string | null;
  onStartRegionBattle: (regionId: string) => void;
  onDefendRegion: (regionId: string) => void;
  onRegionsLoaded: (regions: MapRegionSummary[]) => void;
};

export default function SyriaMap({
  regionControl,
  factions,
  playerFactionId,
  flashRegionId,
  flashToken,
  activeBattleRegionId,
  onStartRegionBattle,
  onDefendRegion,
  onRegionsLoaded,
}: SyriaMapProps) {
  const mapContainer = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeBattleRef = useRef<string | null>(null);
  const [regions, setRegions] = useState<AdministrativeRegion[]>([]);
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(null);
  const [hoveredRegionId, setHoveredRegionId] = useState<string | null>(null);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [regionsLoading, setRegionsLoading] = useState(true);
  const [message, setMessage] = useState("");

  const regionsById = useMemo(
    () => new Map(regions.map((region) => [region.id, region])),
    [regions],
  );
  const selectedRegion = selectedRegionId
    ? (regionsById.get(selectedRegionId) ?? null)
    : null;
  const hoveredRegion = hoveredRegionId
    ? (regionsById.get(hoveredRegionId) ?? null)
    : null;
  const factionsById = useMemo(
    () => new Map(factions.map((faction) => [faction.id, faction])),
    [factions],
  );
  const edgeIndex = useMemo(() => indexRegionEdges(regions), [regions]);
  const adjacency = useMemo(() => adjacencyFromEdges(edgeIndex), [edgeIndex]);
  const factionForRegion = (regionId: string) =>
    regionControl[regionId] ?? NEUTRAL_ID;
  const factionName = (id: FactionId) =>
    factionsById.get(id)?.name ??
    factionsById.get(NEUTRAL_ID)?.name ??
    "محايد";
  const factionColor = (id: FactionId) =>
    factionsById.get(id)?.color ??
    factionsById.get(NEUTRAL_ID)?.color ??
    "#334155";

  useEffect(() => {
    const controller = new AbortController();
    const loadRegions = async () => {
      try {
        const response = await fetch("/data/syria-adm3.geojson", {
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`ADM3 request failed with status ${response.status}.`);
        }
        const data: unknown = await response.json();
        const parsedRegions = parseAdm3Regions(data);
        setRegions(parsedRegions);
        const adjacency = adjacencyFromEdges(indexRegionEdges(parsedRegions));
        onRegionsLoaded(
          parsedRegions.map(({ id, name, bounds, centroid }) => ({
            id,
            name,
            bounds,
            centroid,
            neighbors: [...(adjacency.get(id) ?? [])],
          })),
        );
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setMessage(
          `تعذّر تحميل التقسيمات الإدارية: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      } finally {
        if (!controller.signal.aborted) setRegionsLoading(false);
      }
    };

    void loadRegions();
    return () => controller.abort();
  }, [onRegionsLoaded]);

  useEffect(() => {
    const container = mapContainer.current;
    if (!container) return;

    const workerUrl =
      process.env.NODE_ENV === "development"
        ? new URL(
            "../../node_modules/maplibre-gl/dist/maplibre-gl-worker-dev.mjs",
            import.meta.url,
          )
        : new URL(
            "../../node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs",
            import.meta.url,
          );
    setWorkerUrl(workerUrl.href);

    const map = new MapLibreMap({
      container,
      style: rasterStyle(),
      center: [38.45, 34.85],
      zoom: 6.2,
      minZoom: 5.8,
      maxZoom: 13,
      maxBounds: SYRIA_MAX_BOUNDS,
      dragRotate: false,
      pitchWithRotate: false,
    });
    mapRef.current = map;
    map.addControl(
      new NavigationControl({ showCompass: false, showZoom: true }),
      "bottom-left",
    );

    map.on("load", () => {
      map.addSource("adm3-regions", {
        type: "geojson",
        data: "/data/syria-adm3.geojson",
        promoteId: "shapeID",
      });
      map.addSource("syria-outline", {
        type: "geojson",
        data: asFeatureCollection<LineString, { outline: true }>([]),
      });
      map.addSource("frontline-lines", {
        type: "geojson",
        data: asFeatureCollection<LineString, { color: string }>([]),
      });
      map.addSource("cluster-emblems", {
        type: "geojson",
        data: asFeatureCollection<Point, ClusterEmblemProperties>([]),
      });
      map.addLayer({
        id: "adm3-faction-fill",
        type: "fill",
        source: "adm3-regions",
        paint: {
          "fill-color": [
            "coalesce",
            ["feature-state", "faction_color"],
            "#334155",
          ],
          "fill-opacity": [
            "case",
            ["boolean", ["feature-state", "hover"], false],
            0.8,
            0.62,
          ],
          "fill-opacity-transition": { duration: 180 },
          "fill-color-transition": { duration: 700 },
          "fill-outline-color": [
            "case",
            ["boolean", ["feature-state", "hover"], false],
            "#bae6fd",
            "rgba(0, 0, 0, 0)",
          ],
        },
      });
      map.addLayer({
        id: "adm3-subdistrict-borders",
        type: "line",
        source: "adm3-regions",
        paint: {
          "line-color": "#a9b9d0",
          "line-width": 0.35,
          "line-opacity": 0.2,
        },
      });
      map.addLayer({
        id: "adm3-frontlines",
        type: "line",
        source: "frontline-lines",
        paint: {
          "line-color": ["get", "color"],
          "line-width": 1.45,
          "line-opacity": 0.94,
          "line-blur": 0.2,
        },
      });
      map.addLayer({
        id: "cluster-emblem-icons",
        type: "symbol",
        source: "cluster-emblems",
        layout: {
          "icon-image": ["concat", "faction-", ["get", "faction_id"]],
          "icon-size": [
            "interpolate",
            ["linear"],
            ["zoom"],
            5.8,
            ["*", ["get", "size_factor"], 0.45],
            8.2,
            ["*", ["get", "size_factor"], 0.63],
            13,
            ["*", ["get", "size_factor"], 0.88],
          ],
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
        },
      });
      map.addLayer({
        id: "adm3-capture-flash",
        type: "line",
        source: "adm3-regions",
        paint: {
          "line-color": "#f8fafc",
          "line-width": [
            "case",
            ["boolean", ["feature-state", "capture"], false],
            3,
            0,
          ],
          "line-opacity": [
            "case",
            ["boolean", ["feature-state", "capture"], false],
            0.95,
            0,
          ],
          "line-opacity-transition": { duration: 260 },
        },
      });
      map.addLayer({
        id: "adm3-active-battle",
        type: "line",
        source: "adm3-regions",
        paint: {
          "line-color": "#fb923c",
          "line-width": [
            "case",
            ["boolean", ["feature-state", "active_battle"], false],
            2.5,
            0,
          ],
          "line-opacity": [
            "case",
            ["boolean", ["feature-state", "active_battle"], false],
            0.92,
            0,
          ],
        },
      });
      map.addLayer({
        id: "syria-outline-glow",
        type: "line",
        source: "syria-outline",
        paint: {
          "line-color": "#38bdf8",
          "line-width": 4,
          "line-opacity": 0.14,
          "line-blur": 2,
        },
      });
      map.addLayer({
        id: "syria-outline-line",
        type: "line",
        source: "syria-outline",
        paint: {
          "line-color": "#38bdf8",
          "line-width": 1.6,
          "line-opacity": 0.95,
        },
      });

      map.on("click", (event) => {
        const feature = map.queryRenderedFeatures(event.point, {
          layers: [REGION_FILL_LAYER],
        })[0];
        const regionId = feature?.properties?.shapeID;
        if (typeof regionId === "string") setSelectedRegionId(regionId);
      });

      let activeHoverId: string | null = null;
      const handleRegionHover = (event: MapLayerMouseEvent) => {
        const feature = event.features?.[0];
        const regionId = feature?.properties?.shapeID;
        if (typeof regionId !== "string") return;
        if (activeHoverId !== regionId) {
          if (activeHoverId) {
            map.setFeatureState(
              { source: "adm3-regions", id: activeHoverId },
              { hover: false },
            );
          }
          activeHoverId = regionId;
        }
        map.setFeatureState(
          { source: "adm3-regions", id: regionId },
          { hover: true },
        );
        setHoveredRegionId((current) =>
          current === regionId ? current : regionId,
        );
        map.getCanvas().style.cursor = "pointer";
      };
      map.on("mousemove", REGION_FILL_LAYER, handleRegionHover);
      map.on("mouseleave", REGION_FILL_LAYER, () => {
        if (activeHoverId) {
          map.setFeatureState(
            { source: "adm3-regions", id: activeHoverId },
            { hover: false },
          );
          activeHoverId = null;
        }
        setHoveredRegionId(null);
        map.getCanvas().style.cursor = "";
      });

      map.on("error", (event) => {
        if (event.error) {
          setMessage(`تعذّر تحميل بعض موارد الخريطة: ${event.error.message}`);
        }
      });
      map.once("idle", () => setMapLoaded(true));
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapLoaded || !map) return;

    for (const faction of factions) {
      const imageId = `faction-${faction.id}`;
      const image = factionIcon(faction);
      if (map.hasImage(imageId)) {
        map.updateImage(imageId, image);
      } else {
        map.addImage(imageId, image, { pixelRatio: 2 });
      }
    }

    for (const region of regions) {
      map.setFeatureState(
        { source: "adm3-regions", id: region.id },
        {
          faction_id: regionControl[region.id] ?? NEUTRAL_ID,
          faction_color:
            factionsById.get(regionControl[region.id] ?? NEUTRAL_ID)?.color ??
            factionsById.get(NEUTRAL_ID)?.color ??
            "#334155",
        },
      );
    }
    (map.getSource("frontline-lines") as GeoJSONSource).setData(
      asFeatureCollection(
        frontlineFeatures(edgeIndex, regionControl, factionsById),
      ),
    );
    (map.getSource("syria-outline") as GeoJSONSource).setData(
      asFeatureCollection(outerBorderFeatures(edgeIndex)),
    );
    (map.getSource("cluster-emblems") as GeoJSONSource).setData(
      asFeatureCollection(
        clusterEmblemFeatures(regions, adjacency, regionControl),
      ),
    );
  }, [
    mapLoaded,
    regions,
    regionControl,
    factions,
    factionsById,
    edgeIndex,
    adjacency,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapLoaded || !map || !flashRegionId) return;

    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    map.setFeatureState(
      { source: "adm3-regions", id: flashRegionId },
      { capture: true },
    );
    flashTimerRef.current = setTimeout(() => {
      map.setFeatureState(
        { source: "adm3-regions", id: flashRegionId },
        { capture: false },
      );
      flashTimerRef.current = null;
    }, 1450);
    return () => {
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
      flashTimerRef.current = null;
    };
  }, [mapLoaded, flashRegionId, flashToken]);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapLoaded || !map) return;
    if (activeBattleRef.current) {
      map.setFeatureState(
        { source: "adm3-regions", id: activeBattleRef.current },
        { active_battle: false },
      );
    }
    activeBattleRef.current = activeBattleRegionId;
    if (activeBattleRegionId) {
      map.setFeatureState(
        { source: "adm3-regions", id: activeBattleRegionId },
        { active_battle: true },
      );
    }
  }, [mapLoaded, activeBattleRegionId]);

  return (
    <div className="syria-map-layout" dir="rtl">
      <section className="map-stage" aria-label="خريطة النواحي الإدارية السورية">
        <div className="maplibre-container" ref={mapContainer} />

        {hoveredRegion && (
          <div className="map-hover-tooltip" dir="rtl" aria-live="polite">
            <strong>{hoveredRegion.name}</strong>
            <span>{factionName(factionForRegion(hoveredRegion.id))}</span>
          </div>
        )}

        {selectedRegion && (
          <article className="village-detail" dir="rtl">
            <div className="village-detail-header">
              <div>
                <p>ناحية · ADM3</p>
                <h2>{selectedRegion.name}</h2>
              </div>
              <button
                type="button"
                aria-label="إغلاق تفاصيل الناحية"
                onClick={() => setSelectedRegionId(null)}
              >
                <X size={17} aria-hidden="true" />
              </button>
            </div>
            <div className="region-current-faction">
              <span
                className="region-current-dot"
                style={{
                  background: factionColor(
                    factionForRegion(selectedRegion.id),
                  ),
                }}
              />
              السيطرة الحالية:{" "}
              {factionName(factionForRegion(selectedRegion.id))}
            </div>
            <p className="region-faction-hint">
              لا تتغير السيطرة إلا بعد حسم معركة على الناحية.
            </p>
            <div className="region-control-actions">
              {factionForRegion(selectedRegion.id) === playerFactionId ? (
                <>
                  <span className="region-owned-status">
                    <Shield size={14} aria-hidden="true" />
                    منطقة تابعة لقواتك
                  </span>
                  {activeBattleRegionId === selectedRegion.id && (
                    <button
                      className="region-battle-button"
                      type="button"
                      onClick={() => onDefendRegion(selectedRegion.id)}
                    >
                      <Shield size={14} aria-hidden="true" />
                      تعزيز دفاع قواتك
                    </button>
                  )}
                </>
              ) : (
                <button
                  className="region-battle-button"
                  type="button"
                  onClick={() => onStartRegionBattle(selectedRegion.id)}
                >
                  <Swords size={14} aria-hidden="true" />
                  شن هجوم / إطلاق معركة على الناحية
                </button>
              )}
            </div>
          </article>
        )}
        {message && (
          <div className="map-message" role="status">
            <span>{message}</span>
            <button
              type="button"
              aria-label="إخفاء الرسالة"
              onClick={() => setMessage("")}
            >
              <X size={13} aria-hidden="true" />
            </button>
          </div>
        )}
        {(!mapLoaded || regionsLoading) && (
          <div className="map-loading-overlay" role="status">
            جارٍ تحميل التقسيمات الإدارية...
          </div>
        )}
      </section>
    </div>
  );
}
