import { useEffect, useRef, useState } from "react";
import { socket } from "../services/socket";
import type {
  Swimmer1Data,
  Swimmer2IMUData,
  Swimmer2ProcessedData,
  TelemetryEvent,
  ChartPoint,
  DetectionEvent,
  SystemStatus,
} from "../types/telemetry";
import { MAX_HISTORY } from "../lib/signalUtils";

export function useTelemetry() {
  const [connected, setConnected] = useState(socket.connected);
  const [swimmer1, setSwimmer1] = useState<Swimmer1Data | null>(null);
  const [leftIMU, setLeftIMU] = useState<Swimmer2IMUData | null>(null);
  const [rightIMU, setRightIMU] = useState<Swimmer2IMUData | null>(null);
  const [processed, setProcessed] = useState<Swimmer2ProcessedData | null>(null);

  const [swimmer1History, setSwimmer1History] = useState<ChartPoint[]>([]);
  const [swimmer2History, setSwimmer2History] = useState<ChartPoint[]>([]);
  const [rawLeftHistory, setRawLeftHistory] = useState<Swimmer2IMUData[]>([]);
  const [rawRightHistory, setRawRightHistory] = useState<Swimmer2IMUData[]>([]);

  const [detectionEvents, setDetectionEvents] = useState<DetectionEvent[]>([]);
  const [strokeCount, setStrokeCount] = useState(0);
  const [turnCandidateCount, setTurnCandidateCount] = useState(0);
  const [strokeRate, setStrokeRate] = useState(0);
  const [armTurnover, setArmTurnover] = useState(0);
  const [dynamicVelocity, setDynamicVelocity] = useState(0.85);
  const [lastUpdated, setLastUpdated] = useState("--");

  const [systemStatus, setSystemStatus] = useState<SystemStatus>({
    connected: socket.connected,
    lastUpdated: "--",
    backendUrl: import.meta.env.VITE_API_URL || "http://localhost:3000",
    packetRate: 0,
    topicCounts: {
      swimmer1: 0,
      leftImu: 0,
      rightImu: 0,
      processed: 0,
    },
  });

  // Buffering refs to decouple high-frequency socket events from React render tree
  const bufferRef = useRef<{
    swimmer1: Swimmer1Data | null;
    leftIMU: Swimmer2IMUData | null;
    rightIMU: Swimmer2IMUData | null;
    processed: Swimmer2ProcessedData | null;
    newSwimmer1Points: ChartPoint[];
    newSwimmer2Points: ChartPoint[];
    newRawLeft: Swimmer2IMUData[];
    newRawRight: Swimmer2IMUData[];
    newDetectionEvents: DetectionEvent[];
    lastTime: string;
    hasNewData: boolean;
  }>({
    swimmer1: null,
    leftIMU: null,
    rightIMU: null,
    processed: null,
    newSwimmer1Points: [],
    newSwimmer2Points: [],
    newRawLeft: [],
    newRawRight: [],
    newDetectionEvents: [],
    lastTime: "--",
    hasNewData: false,
  });

  // Heuristic detector state kept in refs for high-frequency accuracy
  const strokeSamplesRef = useRef<{ timestampMs: number; accel: number; gyro: number }[]>([]);
  const strokeTimestampsRef = useRef<number[]>([]);
  const lastStrokeTimestampRef = useRef(0);
  const lastTurnTimestampRef = useRef(0);
  const strokeCountRef = useRef(0);
  const turnCandidateCountRef = useRef(0);
  const lastProcessedTimestampRef = useRef(0);

  // Packet rate counters
  const packetCounterRef = useRef(0);
  const topicCountsRef = useRef({
    swimmer1: 0,
    leftImu: 0,
    rightImu: 0,
    processed: 0,
  });

  useEffect(() => {
    // Initial telemetry history hydration from backend REST API
    const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:3000";
    fetch(`${apiUrl}/api/swimmers/1/history?limit=120`)
      .then((res) => res.json())
      .then((res) => {
        if (res.success && Array.isArray(res.data) && res.data.length > 0) {
          const points: ChartPoint[] = res.data.map(
            (item: { receivedAt: string; data?: { timestamp?: number; hr?: number; velocity?: number; fatigue?: number } }) => ({
              time: new Date(item.receivedAt).toLocaleTimeString(),
              timestampMs: item.data?.timestamp || new Date(item.receivedAt).getTime(),
              hr: item.data?.hr ?? 100,
              velocity: item.data?.velocity ?? 0.9,
              fatigue: (item.data?.fatigue ?? 0) * 100,
            })
          );
          setSwimmer1History(points);
          if (res.data[res.data.length - 1]?.data) {
            setSwimmer1(res.data[res.data.length - 1].data as Swimmer1Data);
          }
        }
      })
      .catch(() => {});

    // Hydrate kinematics state
    fetch(`${apiUrl}/api/swimmers/2/kinematics`)
      .then((res) => res.json())
      .then((res) => {
        if (res.success && res.data) {
          if (typeof res.data.strokeCount === "number") setStrokeCount(res.data.strokeCount);
          if (typeof res.data.strokeRateSPM === "number") setStrokeRate(res.data.strokeRateSPM);
          if (typeof res.data.armTurnoverSPM === "number") setArmTurnover(res.data.armTurnoverSPM);
          if (typeof res.data.dynamicVelocityMs === "number") setDynamicVelocity(res.data.dynamicVelocityMs);
        }
      })
      .catch(() => {});

    // Hydrate latest Swimmer 2 telemetry
    fetch(`${apiUrl}/api/swimmers/2/latest`)
      .then((res) => res.json())
      .then((res) => {
        if (res.success && res.data) {
          const buf = bufferRef.current;
          if (res.data.left_imu?.data) {
            buf.leftIMU = res.data.left_imu.data;
            setLeftIMU(res.data.left_imu.data);
          }
          if (res.data.right_imu?.data) {
            buf.rightIMU = res.data.right_imu.data;
            setRightIMU(res.data.right_imu.data);
          }
          if (res.data.bilateral_processed?.data) {
            buf.processed = res.data.bilateral_processed.data;
            setProcessed(res.data.bilateral_processed.data);
            lastProcessedTimestampRef.current = Date.now();
          }
        }
      })
      .catch(() => {});

    // Hydrate recent Swimmer 2 points for acceleration comparison chart
    fetch(`${apiUrl}/api/swimmers/2/history?limit=120`)
      .then((res) => res.json())
      .then((res) => {
        if (res.success && Array.isArray(res.data) && res.data.length > 0) {
          const pts: ChartPoint[] = [];
          for (const item of res.data) {
            const time = new Date(item.receivedAt).toLocaleTimeString();
            const tMs = new Date(item.receivedAt).getTime();
            if (item.dataType === "bilateral_processed" && item.data) {
              pts.push({
                time,
                timestampMs: item.data.left_timestamp_ms || tMs,
                leftAccel: item.data.left_accel_magnitude_g,
                rightAccel: item.data.right_accel_magnitude_g,
                leftGyro: item.data.left_gyro_magnitude_dps,
                rightGyro: item.data.right_gyro_magnitude_dps,
              });
            }
          }
          if (pts.length > 0) {
            setSwimmer2History(pts.slice(-120));
          }
        }
      })
      .catch(() => {});

    const handleConnect = () => {
      setConnected(true);
      setSystemStatus((prev) => ({ ...prev, connected: true }));
    };

    const handleDisconnect = () => {
      setConnected(false);
      setSystemStatus((prev) => ({ ...prev, connected: false }));
    };

    const triggerStrokeAndPointFallback = (activeSide: "left" | "right", activeRaw: Swimmer2IMUData) => {
      const time = new Date().toLocaleTimeString();
      const now = Date.now();
      const buf = bufferRef.current;
      const l = buf.leftIMU;
      const r = buf.rightIMU;

      const leftMag = l
        ? typeof l.accel_magnitude_g === "number"
          ? l.accel_magnitude_g
          : Math.sqrt((l.ax_g || 0) ** 2 + (l.ay_g || 0) ** 2 + (l.az_g || 0) ** 2)
        : 1.0;
      const rightMag = r
        ? typeof r.accel_magnitude_g === "number"
          ? r.accel_magnitude_g
          : Math.sqrt((r.ax_g || 0) ** 2 + (r.ay_g || 0) ** 2 + (r.az_g || 0) ** 2)
        : 1.0;
      const leftGyro = l ? Math.sqrt((l.gx_dps || 0) ** 2 + (l.gy_dps || 0) ** 2 + (l.gz_dps || 0) ** 2) : 0;
      const rightGyro = r ? Math.sqrt((r.gx_dps || 0) ** 2 + (r.gy_dps || 0) ** 2 + (r.gz_dps || 0) ** 2) : 0;

      const maxAccel = Math.max(leftMag, rightMag, 0.0001);
      const maxGyro = Math.max(leftGyro, rightGyro, 0.0001);
      buf.processed = {
        swimmer_id: 2,
        pair_id: `synth-${l?.seq ?? 0}-${r?.seq ?? 0}`,
        arrival_delta_ms: Math.abs((l?.timestamp_ms || now) - (r?.timestamp_ms || now)),
        left_timestamp_ms: l?.timestamp_ms || now,
        right_timestamp_ms: r?.timestamp_ms || now,
        left_accel_magnitude_g: Number(leftMag.toFixed(4)),
        right_accel_magnitude_g: Number(rightMag.toFixed(4)),
        mean_accel_magnitude_g: Number(((leftMag + rightMag) / 2).toFixed(4)),
        accel_magnitude_difference_g: Number(Math.abs(leftMag - rightMag).toFixed(4)),
        accel_difference_g: Number(Math.abs(leftMag - rightMag).toFixed(4)),
        left_gyro_magnitude_dps: Number(leftGyro.toFixed(2)),
        right_gyro_magnitude_dps: Number(rightGyro.toFixed(2)),
        mean_gyro_magnitude_dps: Number(((leftGyro + rightGyro) / 2).toFixed(2)),
        gyro_magnitude_difference_dps: Number(Math.abs(leftGyro - rightGyro).toFixed(2)),
        accel_symmetry_ratio: Number(((Math.min(leftMag, rightMag) / maxAccel) * 100).toFixed(2)),
        gyro_symmetry_ratio: Number(((Math.min(leftGyro, rightGyro) / maxGyro) * 100).toFixed(2)),
        left_seq: l?.seq ?? 0,
        right_seq: r?.seq ?? 0,
      };

      const activeMag = activeSide === "left" ? leftMag : rightMag;
      const activeGyro = activeSide === "left" ? leftGyro : rightGyro;
      const tMs = activeRaw.timestamp_ms || now;

      const sample = { timestampMs: tMs, accel: activeMag, gyro: activeGyro };
      const samples = [...strokeSamplesRef.current, sample].slice(-18);
      strokeSamplesRef.current = samples;

      let strokeDetected = false;
      if (samples.length >= 6) {
        const baselineSamples = samples.slice(0, -3).map((x) => x.accel).filter(Number.isFinite);
        const baseline = baselineSamples.length ? baselineSamples.reduce((a, b) => a + b, 0) / baselineSamples.length : 1;
        const [prev, peak, next] = samples.slice(-3);
        if (
          peak.accel > baseline + 0.07 &&
          peak.accel > prev.accel &&
          peak.accel >= next.accel &&
          peak.timestampMs - lastStrokeTimestampRef.current >= 450
        ) {
          strokeDetected = true;
          lastStrokeTimestampRef.current = peak.timestampMs;
          strokeCountRef.current += 1;
          strokeTimestampsRef.current = [...strokeTimestampsRef.current, peak.timestampMs].filter(
            (t) => peak.timestampMs - t <= 60000
          );

          buf.newDetectionEvents.push({
            id: `stroke-${peak.timestampMs}-${strokeCountRef.current}`,
            type: "Stroke candidate",
            time: new Date(peak.timestampMs).toLocaleTimeString(),
            timestampMs: peak.timestampMs,
            signal: `${activeSide === "left" ? "Left" : "Right"} acceleration magnitude`,
            value: peak.accel,
            threshold: "baseline + 0.07 g; debounce 450 ms",
            swimmerId: 2,
          });
        }
      }

      const turnCandidate = activeGyro >= 180 && tMs - lastTurnTimestampRef.current >= 12000;
      if (turnCandidate) {
        lastTurnTimestampRef.current = tMs;
        turnCandidateCountRef.current += 1;

        buf.newDetectionEvents.push({
          id: `turn-${tMs}-${turnCandidateCountRef.current}`,
          type: "Turn candidate",
          time: new Date(tMs).toLocaleTimeString(),
          timestampMs: tMs,
          signal: `${activeSide === "left" ? "Left" : "Right"} gyro magnitude`,
          value: activeGyro,
          threshold: "≥180 dps; cooldown 12 s",
          swimmerId: 2,
        });
      }

      buf.newSwimmer2Points.push({
        time,
        timestampMs: tMs,
        leftAccel: leftMag,
        rightAccel: rightMag,
        leftGyro,
        rightGyro,
        strokeDetected,
        turnCandidate,
      });
    };

    const handleTelemetry = (event: TelemetryEvent) => {
      packetCounterRef.current += 1;
      const time = new Date(event.receivedAt).toLocaleTimeString();
      const buf = bufferRef.current;
      buf.lastTime = time;
      buf.hasNewData = true;

      if (event.dataType === "simulated") {
        const data = event.data as unknown as Swimmer1Data;
        buf.swimmer1 = data;
        topicCountsRef.current.swimmer1 += 1;
        buf.newSwimmer1Points.push({
          time,
          timestampMs: data.timestamp,
          hr: data.hr,
          velocity: data.velocity,
          fatigue: data.fatigue * 100,
        });
      } else if (event.dataType === "left_imu") {
        const raw = event.data as unknown as Swimmer2IMUData;
        buf.leftIMU = raw;
        topicCountsRef.current.leftImu += 1;
        buf.newRawLeft.push(raw);

        // If edge Pi processed telemetry has not arrived recently, run bilateral pairing fallback
        if (Date.now() - lastProcessedTimestampRef.current > 600) {
          triggerStrokeAndPointFallback("left", raw);
        }
      } else if (event.dataType === "right_imu") {
        const raw = event.data as unknown as Swimmer2IMUData;
        buf.rightIMU = raw;
        topicCountsRef.current.rightImu += 1;
        buf.newRawRight.push(raw);

        // If edge Pi processed telemetry has not arrived recently, run bilateral pairing fallback
        if (Date.now() - lastProcessedTimestampRef.current > 600) {
          triggerStrokeAndPointFallback("right", raw);
        }
      } else if (event.dataType === "bilateral_processed") {
        const data = event.data as unknown as Swimmer2ProcessedData;
        buf.processed = data;
        topicCountsRef.current.processed += 1;
        lastProcessedTimestampRef.current = Date.now();

        const timestampMs = Number(data.left_timestamp_ms || Date.now());
        const sample = {
          timestampMs,
          accel: Number(data.left_accel_magnitude_g),
          gyro: Number(data.mean_gyro_magnitude_dps),
        };
        const samples = [...strokeSamplesRef.current, sample].slice(-18);
        strokeSamplesRef.current = samples;

        let strokeDetected = false;
        // Peak-based stroke heuristic: local peak above baseline + 0.07 g, refractory 450 ms
        if (samples.length >= 6) {
          const baselineSamples = samples.slice(0, -3).map((x) => x.accel).filter(Number.isFinite);
          const baseline = baselineSamples.length ? baselineSamples.reduce((a, b) => a + b, 0) / baselineSamples.length : 1;
          const [prev, peak, next] = samples.slice(-3);
          if (
            peak.accel > baseline + 0.07 &&
            peak.accel > prev.accel &&
            peak.accel >= next.accel &&
            peak.timestampMs - lastStrokeTimestampRef.current >= 450
          ) {
            strokeDetected = true;
            lastStrokeTimestampRef.current = peak.timestampMs;
            strokeCountRef.current += 1;
            strokeTimestampsRef.current = [...strokeTimestampsRef.current, peak.timestampMs].filter(
              (t) => peak.timestampMs - t <= 60000
            );

            buf.newDetectionEvents.push({
              id: `stroke-${peak.timestampMs}-${strokeCountRef.current}`,
              type: "Stroke candidate",
              time: new Date(peak.timestampMs).toLocaleTimeString(),
              timestampMs: peak.timestampMs,
              signal: "Acceleration magnitude",
              value: peak.accel,
              threshold: "baseline + 0.07 g; debounce 450 ms",
              swimmerId: 2,
            });
          }
        }

        // Turn candidate: gyro burst >= 180 dps with 12s refractory
        const turnCandidate = sample.gyro >= 180 && timestampMs - lastTurnTimestampRef.current >= 12000;
        if (turnCandidate) {
          lastTurnTimestampRef.current = timestampMs;
          turnCandidateCountRef.current += 1;

          buf.newDetectionEvents.push({
            id: `turn-${timestampMs}-${turnCandidateCountRef.current}`,
            type: "Turn candidate",
            time: new Date(timestampMs).toLocaleTimeString(),
            timestampMs,
            signal: "Mean gyro magnitude",
            value: sample.gyro,
            threshold: "≥180 dps; cooldown 12 s",
            swimmerId: 2,
          });
        }

        buf.newSwimmer2Points.push({
          time,
          timestampMs,
          leftAccel: data.left_accel_magnitude_g,
          rightAccel: data.right_accel_magnitude_g,
          leftGyro: data.left_gyro_magnitude_dps,
          rightGyro: data.right_gyro_magnitude_dps,
          strokeDetected,
          turnCandidate,
        });
      }
    };

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("swimmer:data", handleTelemetry);

    // Flush buffered telemetry to React state at a controlled 8 Hz rate (125 ms interval)
    const flushInterval = setInterval(() => {
      const buf = bufferRef.current;
      if (!buf.hasNewData) {
        return;
      }

      if (buf.swimmer1) setSwimmer1(buf.swimmer1);
      if (buf.leftIMU) setLeftIMU(buf.leftIMU);
      if (buf.rightIMU) setRightIMU(buf.rightIMU);
      if (buf.processed) setProcessed(buf.processed);

      if (buf.newSwimmer1Points.length > 0) {
        setSwimmer1History((prev) => [...prev, ...buf.newSwimmer1Points].slice(-MAX_HISTORY));
        buf.newSwimmer1Points = [];
      }

      const latestPoint =
        buf.newSwimmer2Points.length > 0
          ? buf.newSwimmer2Points[buf.newSwimmer2Points.length - 1]
          : null;

      if (buf.newSwimmer2Points.length > 0) {
        setSwimmer2History((prev) => [...prev, ...buf.newSwimmer2Points].slice(-MAX_HISTORY));
        buf.newSwimmer2Points = [];
      }

      if (buf.newRawLeft.length > 0) {
        setRawLeftHistory((prev) => [...prev, ...buf.newRawLeft].slice(-MAX_HISTORY));
        buf.newRawLeft = [];
      }

      if (buf.newRawRight.length > 0) {
        setRawRightHistory((prev) => [...prev, ...buf.newRawRight].slice(-MAX_HISTORY));
        buf.newRawRight = [];
      }

      if (buf.newDetectionEvents.length > 0) {
        setDetectionEvents((prev) => [...buf.newDetectionEvents, ...prev].slice(0, 100));
        buf.newDetectionEvents = [];
      }

      setStrokeCount(strokeCountRef.current);
      setTurnCandidateCount(turnCandidateCountRef.current);

      const activeArmTurnover = strokeTimestampsRef.current.length;
      // Cycle cadence: 1 full swimming cycle = 2 arm stroke entries
      const cycleCadence = Math.round(activeArmTurnover / 2);
      setArmTurnover(activeArmTurnover);
      setStrokeRate(cycleCadence);

      // Compute dynamic intra-cycle velocity from latest IMU acceleration surge
      const accel =
        latestPoint?.leftAccel ||
        latestPoint?.rightAccel ||
        buf.processed?.left_accel_magnitude_g ||
        buf.rightIMU?.accel_magnitude_g ||
        buf.leftIMU?.accel_magnitude_g ||
        1.0;
      const baseVel = cycleCadence > 0 ? (cycleCadence * 1.35) / 60 : 0.85;
      const surge = Math.max(-0.35, Math.min(0.75, (accel - 1.0) * 0.42));
      const dynV = Math.max(0.15, Number((baseVel + surge).toFixed(2)));
      setDynamicVelocity(dynV);

      setLastUpdated(buf.lastTime);

      setSystemStatus((prev) => ({
        ...prev,
        connected: socket.connected,
        lastUpdated: buf.lastTime,
        topicCounts: { ...topicCountsRef.current },
      }));

      buf.hasNewData = false;
    }, 125);

    // Measure packet rate once per second
    const rateInterval = setInterval(() => {
      setSystemStatus((prev) => ({
        ...prev,
        packetRate: packetCounterRef.current,
      }));
      packetCounterRef.current = 0;
    }, 1000);

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("swimmer:data", handleTelemetry);
      clearInterval(flushInterval);
      clearInterval(rateInterval);
    };
  }, []);

  return {
    connected,
    swimmer1,
    leftIMU,
    rightIMU,
    processed,
    swimmer1History,
    swimmer2History,
    rawLeftHistory,
    rawRightHistory,
    detectionEvents,
    strokeCount,
    turnCandidateCount,
    strokeRate,
    armTurnover,
    dynamicVelocity,
    lastUpdated,
    systemStatus,
  };
}
