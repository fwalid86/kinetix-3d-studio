import { Vec3Tuple } from '../types/studio';

export interface BuiltinAssetMetrics {
  size: Vec3Tuple;
  min: Vec3Tuple;
  max: Vec3Tuple;
  forwardAxis?: '+Z' | '+X' | '-Z';
}

export const BUILTIN_ASSET_METRICS: Record<string, BuiltinAssetMetrics> = {
  realistic_human: { size: [0.7, 1.859, 0.349], min: [-0.35, 0, -0.174], max: [0.35, 1.859, 0.174], forwardAxis: '+Z' },
  cinema_camera: { size: [1.55, 1.29, 2.35], min: [-0.775, 0, -1.175], max: [0.775, 1.29, 1.175], forwardAxis: '+Z' },
  drone_quad: { size: [2.586, 0.802, 2.252], min: [-1.293, 0, -1.126], max: [1.293, 0.802, 1.126], forwardAxis: '+Z' },
  luxury_clock: { size: [1.78, 2.06, 0.75], min: [-0.89, 0, -0.375], max: [0.89, 2.06, 0.375], forwardAxis: '+Z' },
  mech_arm: { size: [1.7, 2.262, 2.112], min: [-0.85, 0, -1.056], max: [0.85, 2.262, 1.056], forwardAxis: '+Z' },
  sports_coupe: { size: [1.92, 1.21, 4.048], min: [-0.96, 0, -2.024], max: [0.96, 1.21, 2.024], forwardAxis: '+Z' },
  studio_lamp: { size: [1.24, 2.397, 1.684], min: [-0.62, 0, -0.842], max: [0.62, 2.397, 0.842], forwardAxis: '+Z' },
  realistic_tree_hd: { size: [4.37, 6.438, 4.069], min: [-2.191, -0.241, -2.025], max: [2.178, 6.198, 2.043] },
  pine_diorama: { size: [2.8, 3.266, 2.8], min: [-1.4, 0, -1.4], max: [1.4, 3.266, 1.4] },
  stage_plinth: { size: [4.5, 0.38, 4.5], min: [-2.25, 0, -2.25], max: [2.25, 0.38, 2.25] },

  explainer_arrow_3d: { size: [2.11, 0.64, 0.64], min: [-1.13, 0.53, -0.32], max: [0.98, 1.17, 0.32], forwardAxis: '+X' },
  explainer_callout_pin: { size: [1.6, 1.722, 1.6], min: [-0.8, 0.008, -0.8], max: [0.8, 1.73, 0.8] },
  explainer_route_arc: { size: [4.976, 1.368, 0.776], min: [-2.488, 0, -0.388], max: [2.488, 1.368, 0.388] },
  explainer_chart_bars: { size: [3.2, 2.778, 1.15], min: [-1.6, 0, -0.575], max: [1.6, 2.778, 0.575] },
  explainer_check_badge: { size: [1.85, 1.85, 0.28], min: [-0.925, 0.125, -0.14], max: [0.925, 1.975, 0.14] },
  explainer_earth_globe: { size: [2.51, 2.426, 2.634], min: [-1.255, 0, -1.317], max: [1.255, 2.426, 1.317] },

  world_terrain: { size: [160, 45.437, 160], min: [-80, -2.35, -80], max: [80, 43.087, 80] },
  modern_villa: { size: [9, 5.86, 8.2], min: [-4.5, 0, -4.1], max: [4.5, 5.86, 4.1], forwardAxis: '+Z' },
  city_tower: { size: [5.6, 23.86, 6.9], min: [-2.8, 0, -3.45], max: [2.8, 23.86, 3.45], forwardAxis: '+Z' },
  lighthouse: { size: [7.091, 13.425, 6.983], min: [-3.545, 0, -3.491], max: [3.545, 13.425, 3.491] },
  wooden_cabin: { size: [5.207, 4.9, 5.1], min: [-2.604, 0, -2.55], max: [2.604, 4.9, 2.55], forwardAxis: '+Z' },
  sailboat: { size: [1.828, 4.81, 4.043], min: [-0.914, 0, -2.022], max: [0.914, 4.81, 2.022], forwardAxis: '+Z' },
  street_lamp: { size: [0.56, 4.1, 1.37], min: [-0.28, 0, -0.685], max: [0.28, 4.1, 0.685], forwardAxis: '+Z' },
  wind_turbine: { size: [7.453, 16.234, 2.625], min: [-3.726, 0, -1.313], max: [3.726, 16.234, 1.313], forwardAxis: '+Z' },

  box: { size: [1.2, 1.2, 1.2], min: [-0.6, 0, -0.6], max: [0.6, 1.2, 0.6] },
  sphere: { size: [1.5, 1.5, 1.5], min: [-0.75, 0, -0.75], max: [0.75, 1.5, 0.75] },
  cylinder: { size: [1.2, 1.4, 1.2], min: [-0.6, 0, -0.6], max: [0.6, 1.4, 0.6] },
  cone: { size: [1.4, 1.4, 1.4], min: [-0.7, 0, -0.7], max: [0.7, 1.4, 0.7] },
  torus: { size: [1.78, 1.78, 0.48], min: [-0.89, 0, -0.24], max: [0.89, 1.78, 0.24] },
  torus_knot: { size: [1.833, 1.909, 0.905], min: [-0.828, 0, -0.453], max: [1.005, 1.909, 0.453] },
  icosahedron: { size: [1.5, 1.5, 1.5], min: [-0.75, 0, -0.75], max: [0.75, 1.5, 0.75] },
  capsule: { size: [0.9, 1.6, 0.9], min: [-0.45, 0, -0.45], max: [0.45, 1.6, 0.45] },

  plane_2d: { size: [1.8, 1.8, 0], min: [-0.9, 0, 0], max: [0.9, 1.8, 0] },
  circle_2d: { size: [1.7, 1.7, 0], min: [-0.85, 0.05, 0], max: [0.85, 1.75, 0] },
  ring_2d: { size: [1.84, 1.84, 0], min: [-0.92, -0.02, 0], max: [0.92, 1.82, 0] },
  triangle_2d: { size: [1.645, 1.425, 0], min: [-0.823, 0.425, 0], max: [0.823, 1.85, 0] },
  rounded_rect_2d: { size: [1.9, 1.1, 0], min: [-0.95, 0.35, 0], max: [0.95, 1.45, 0] },
  banner_2d: { size: [3.8, 1.9, 0], min: [-1.9, 0.65, 0], max: [1.9, 2.55, 0] },
  callout_3d: { size: [2.55, 1.06, 0], min: [-1.275, 0.05, 0], max: [1.275, 1.11, 0] },
  counter_3d: { size: [2.45, 1.08, 0], min: [-1.225, 0.04, 0], max: [1.225, 1.12, 0] },
  flow_arrow_3d: { size: [3.2, 0.798, 0.798], min: [-1.6, 0, -0.399], max: [1.6, 0.798, 0.399] },
  pie_chart_3d: { size: [3.2, 1.75, 0], min: [-1.6, 0.045, 0], max: [1.6, 1.795, 0] },
  star_2d: { size: [1.82, 1.73, 0.28], min: [-0.91, 0, -0.14], max: [0.91, 1.73, 0.14] },
  director_camera: { size: [0.46, 0.42, 0.87], min: [-0.23, -0.17, -0.56], max: [0.23, 0.25, 0.31], forwardAxis: '-Z' },
};

export function formatBuiltinAssetDimensionsSummary(): string {
  const keys = Object.keys(BUILTIN_ASSET_METRICS);
  return keys
    .map((k) => {
      const m = BUILTIN_ASSET_METRICS[k];
      const fw = m.forwardAxis ? `, hadap ${m.forwardAxis}` : '';
      return `${k}=[${m.size[0]}x${m.size[1]}x${m.size[2]}m, minY=${m.min[1]}${fw}]`;
    })
    .join('; ');
}
