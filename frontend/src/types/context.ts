import type {
  Swimmer1Data,
  Swimmer2IMUData,
  Swimmer2ProcessedData,
  ChartPoint,
  DetectionEvent,
  SystemStatus,
} from "./telemetry";

export interface TelemetryContextType {
  connected: boolean;
  swimmer1: Swimmer1Data | null;
  leftIMU: Swimmer2IMUData | null;
  rightIMU: Swimmer2IMUData | null;
  processed: Swimmer2ProcessedData | null;
  swimmer1History: ChartPoint[];
  swimmer2History: ChartPoint[];
  rawLeftHistory: Swimmer2IMUData[];
  rawRightHistory: Swimmer2IMUData[];
  detectionEvents: DetectionEvent[];
  strokeCount: number;
  turnCandidateCount: number;
  strokeRate: number;
  armTurnover: number;
  dynamicVelocity: number;
  strokeLengthCalibration: number | null;
  setStrokeLengthCalibration: (val: number | null) => void;
  chartWindowPoints: number;
  setChartWindowPoints: (val: number) => void;
  lastUpdated: string;
  systemStatus: SystemStatus;
}
