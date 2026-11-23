export interface SessionMetrics {
  totalPackets: number;
  totalDistanceMeters: number;
  laps: number;
  avgHeartRate?: number | null;
  maxHeartRate?: number | null;
  avgSpO2?: number | null;
  avgVelocity?: number | null;
  strokeCount: number;
  avgStrokeRate: number;
  turnCount: number;
  symmetryScore?: number | null;
  qualityScore: number;
}

export interface LabeledSegment {
  id: string;
  startTime: string;
  endTime: string;
  stroke: "freestyle" | "breaststroke" | "backstroke" | "butterfly" | "kickboard" | "rest";
  cadence?: number;
  rpe?: number;
  notes?: string;
}

export interface AIAnalysisResult {
  executiveSummary: string;
  biomechanicalAssessment: {
    pacingAndCadence: string;
    strokeEfficiency: string;
    bilateralSymmetryAnalysis: string;
  };
  strengths: string[];
  areasForImprovement: string[];
  recommendedDrills: {
    drillName: string;
    purpose: string;
    recommendedSets: string;
  }[];
  energySystemFocus: "Aerobic Base" | "Lactate Threshold" | "Anaerobic Power" | "Speed & Neuromuscular" | "Recovery";
  provider: string;
  generatedAt: string;
}

export interface SessionRecord {
  _id?: string;
  sessionId: string;
  swimmerId: number;
  athleteName: string;
  poolLengthMeters: number;
  strokeType: "freestyle" | "breaststroke" | "backstroke" | "butterfly" | "mixed" | "unknown";
  status: "active" | "completed" | "cancelled";
  startedAt: string;
  endedAt?: string;
  durationSeconds: number;
  totalDistance: number;
  totalLaps: number;
  averageHeartRate?: number;
  maxHeartRate?: number;
  averageVelocity?: number;
  notes?: string;
  metrics?: SessionMetrics;
  labeledSegments?: LabeledSegment[];
  aiAnalysis?: AIAnalysisResult;
}
