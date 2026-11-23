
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
  gx_dps: number;
  gy_dps: number;
  gz_dps: number;
  accel_magnitude_g: number;
}


export interface Swimmer2ProcessedData {
  swimmer_id: number;
  data_type: "bilateral_processed";

  left_source: string;
  right_source: string;

  left_session_id: string;
  right_session_id: string;

  left_seq: number;
  right_seq: number;

  left_timestamp_ms: number;
  right_timestamp_ms: number;

  pair_id: number;
  arrival_delta_ms: number;

  left_accel_magnitude_g: number;
  right_accel_magnitude_g: number;
  mean_accel_magnitude_g: number;
  accel_magnitude_difference_g: number;

  left_gyro_magnitude_dps: number;
  right_gyro_magnitude_dps: number;
  mean_gyro_magnitude_dps: number;
  gyro_magnitude_difference_dps: number;

  accel_symmetry_ratio: number;
  gyro_symmetry_ratio: number;
}

