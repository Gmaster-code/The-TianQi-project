export interface ControlPoint {
  x: number;
  y: number;
  z: number;
}

export interface KeyframeState {
  id: string;
  t: number;
  border: number | null;
  points: ControlPoint[];
}

export interface Section4D {
  id: string;
  w: number;
  name: string;
  frames: KeyframeState[];
}

export interface AxisConfig {
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  cyclic: boolean;
}

export interface Axis4DConfig {
  label: string;
  unit: string;
  interpolate4D: boolean;
  cyclic4D: boolean;
}

export type SolverMethod = 'rbf_multiquadric' | 'rbf_tps' | 'idw_smooth';

export interface SolverConfig {
  method: SolverMethod;
  smoothIterations: number;
  peakCurvature: number;
  idwPower: number;
}

export type NudgeAxis = 'x' | 'y' | 'z';

export type DisplayMode =
  | 'surface'
  | 'gradient'
  | 'wire'
  | 'triangles'
  | 'points'
  | 'controls'
  | 'overlay';

export interface DisplayConfig {
  displayMode: DisplayMode;
  palette: string;
  palInvert: boolean;
  palBands: number;
  customColors: [string, string, string];
  heatmap: boolean;
  contours: boolean;
  legend: boolean;
  zScale: number;
  surfaceColor: string;
  wireColor: string;
  pointColor: string;
  bgColor: string;
  opacity: number;
  pointSize: number;
  realAspect: boolean;
  perspective: boolean;
}

export type TemplateId =
  | 'gaussian'
  | 'sigmoid_x'
  | 'sigmoid_y'
  | 'sigmoid_diag'
  | 'double_sigmoid'
  | 'paraboloid'
  | 'saddle'
  | 'sine_wave'
  | 'concentric'
  | 'ramp'
  | 'ridge'
  | 'crater'
  | 'multipeak'
  | 'twist';

export interface TemplateParams {
  id: TemplateId;
  amplitude: number;
  base: number;
  centerX: number; // 0..1 normalized
  centerY: number; // 0..1 normalized
  spread: number; // 0.1..1.5 normalized width / steepness
  angleDeg: number; // rotation angle for directional templates
  applyScope: 'replace' | 'add' | 'all_frames';
}

export type ExportDataType =
  | 'int8_t'
  | 'uint8_t'
  | 'int16_t'
  | 'uint16_t'
  | 'int32_t'
  | 'uint32_t'
  | 'float'
  | 'double';

export type ExportFormat =
  | 'c_header'
  | 'brackets_only'
  | 'braces_only'
  | 'json'
  | 'csv'
  | 'tsv'
  | 'numpy'
  | 'matlab';

export type ExportScope = 'current_2d' | 'timeline_3d' | 'tensor_4d';

export interface ExportOptions {
  dataType: ExportDataType;
  format: ExportFormat;
  scope: ExportScope;
  decimals: number;
  variableName: string;
  timelineSamples: number;
}

export interface CameraState {
  yaw: number;
  pitch: number;
  roll: number;
  d: number;
  tx: number;
  ty: number;
  tz: number;
}

export interface PolyMathProject {
  version: 7;
  nx: number;
  ny: number;
  solver: SolverConfig;
  axis: AxisConfig;
  axis4D: Axis4DConfig;
  sections: Section4D[];
  currentT: number;
  currentW: number;
  activeSectionId: string;
}

export type UiBgStyle = 'aurora' | 'mesh' | 'radial' | 'grad' | 'flat';
export type UiBtnStyle = 'gradient' | 'all' | 'outline' | 'solid' | 'glass';
export type UiBtnShape = 'pill' | 'round' | 'soft' | 'square';
export type UiDensity = 'compact' | 'normal' | 'roomy';

export interface UiThemeConfig {
  preset: string;
  bgStyle: UiBgStyle;
  bgAnim: boolean;
  bg1: string;
  bg2: string;
  bg3: string;
  panel: string;
  panelAlpha: number;
  text: string;
  muted: string;
  accent: string;
  accent2: string;
  btn1: string;
  btn2: string;
  btnAngle: number;
  btnStyle: UiBtnStyle;
  btnShape: UiBtnShape;
  blur: number;
  radius: number;
  density: UiDensity;
  fontBody: string;
  fontHead: string;
  fontCustom: string;
  fontSize: number;
  canvasBg: string;
  wireColor: string;
}

