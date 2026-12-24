export type MapRegionSummary = {
  id: string;
  name: string;
  centroid: [number, number];
  bounds: [[number, number], [number, number]];
  neighbors?: string[];
};
