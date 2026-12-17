export type GranularityMode = 'variants' | 'types';

export type OverlayStyle = 'boxes' | 'pins' | 'clean';

export interface CategorySummary {
  id: string;
  code: string;
  name: string;
  distinguishingFeatures: string;
  color: string;
  estimatedTotal: number;
  visible: boolean;
}

export interface DetectedObject {
  id: string;
  index: number;
  categoryId: string;
  label: string;
  ymin: number;
  xmin: number;
  ymax: number;
  xmax: number;
  confidence: 'high' | 'medium' | 'low';
  note: string;
  isManual?: boolean;
}

export interface CountAnalysisResult {
  sceneSummary: string;
  differentiationBasis: string;
  countingNotes: string;
  categories: CategorySummary[];
  detections: DetectedObject[];
  analyzedAt: string;
  granularity: GranularityMode;
  focusPrompt: string;
}

export interface HistoryEntry {
  id: string;
  title: string;
  thumbnailUrl: string;
  totalCount: number;
  categoryCount: number;
  createdAt: string;
  result: CountAnalysisResult;
}

export interface SamplePhoto {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  defaultPrompt: string;
}
