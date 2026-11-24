export interface Swimmer1Data {
  id: number;
  status: string;
  stroke_type: string;
  hr: number;
  spo2: number;
  br: number;
  fatigue: number;
  velocity: number;
  distance: number;
  lap: number;
  length: number;
  timestamp: number;
  alert: string;
  imu: {
    ax: number;
    ay: number;
    az: number;
    gx: number;
    gy: number;
    gz: number;
  };
}

export interface Swimmer2IMUData {
  swimmer_id: number;
  node_id: string;
  side: "left" | "right";
  seq: number;
  timestamp_ms: number;
  ax_g: number;
  ay_g: number;
  az_g: number;
  gx_raw_dps?: number;
  gy_raw_dps?: number;
  gz_raw_dps?: number;
  gx_dps: number;
  gy_dps: number;
  gz_dps: number;
  accel_magnitude_g: number;
}

export interface Swimmer2ProcessedData {
  swimmer_id: number;
  data_type?: "bilateral_processed";

  left_source?: string;
  right_source?: string;

  left_session_id?: string;
  right_session_id?: string;

  left_seq: number;
  right_seq: number;

  left_timestamp_ms: number;
  right_timestamp_ms: number;

  pair_id: number | string;
  arrival_delta_ms: number;

  left_accel_magnitude_g: number;
  right_accel_magnitude_g: number;
  mean_accel_magnitude_g: number;
  accel_magnitude_difference_g: number;
  accel_difference_g?: number;

  left_gyro_magnitude_dps: number;
  right_gyro_magnitude_dps: number;
  mean_gyro_magnitude_dps: number;
  gyro_magnitude_difference_dps: number;

  accel_symmetry_ratio: number;
  gyro_symmetry_ratio: number;
}

export interface PredictionData {
  swimmerId: number;
  stroke: "freestyle" | "breaststroke" | "backstroke" | "butterfly" | "rest" | "turn" | "unknown";
  rawStroke?: string;
  confidence: number;
  strokeRate: number;
  model: string;
  backend: string;
  timestamp: string;
}

export interface KinematicsData {
  swimmerId: number;
  strokeCount: number;
  strokeRateSPM: number;
  armTurnoverSPM?: number;
  turnCandidateCount: number;
  laps: number;
  estimatedDistanceMeters: number;
  estimatedVelocityMs: number;
  dynamicVelocityMs?: number;
  poolLengthMeters: number;
  isEstimate: boolean;
  timestamp: string;
}

export interface KinematicEventPayload {
  swimmerId: number;
  eventType: "stroke" | "turn_candidate" | "lap_completed";
  timestamp: string;
  details: {
    strokeCount?: number;
    strokeRate?: number;
    armTurnover?: number;
    turnCandidateCount?: number;
    dynamicVelocity?: number;
    laps?: number;
    estimatedDistance?: number;
    estimatedVelocity?: number;
    peakGyroDps?: number;
    peakAccel?: number;
    isEstimate: boolean;
  };
}

export interface TelemetryEvent {
  swimmerId: number;
  dataType: "simulated" | "left_imu" | "right_imu" | "bilateral_processed" | string;
  topic: string;
  receivedAt: string;
  data: Record<string, unknown>;
}

export interface ChartPoint {
  time: string;
  timestampMs?: number;
  hr?: number;
  velocity?: number;
  fatigue?: number;
  leftAccel?: number;
  rightAccel?: number;
  leftGyro?: number;
  rightGyro?: number;
  strokeDetected?: boolean;
  turnCandidate?: boolean;
}

export interface DetectionEvent {
  id: string;
  type: "Stroke candidate" | "Turn candidate" | "Alert" | string;
  time: string;
  timestampMs: number;
  signal: string;
  value: number;
  threshold: string;
  swimmerId?: number;
}

export interface SystemStatus {
  connected: boolean;
  lastUpdated: string;
  backendUrl: string;
  packetRate: number;
  topicCounts: {
    swimmer1: number;
    leftImu: number;
    rightImu: number;
    processed: number;
  };
}
