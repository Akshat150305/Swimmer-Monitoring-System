# Swimmer Monitoring System — REST & WebSocket API Documentation

## Overview
The Swimmer Monitoring System provides a real-time WebSocket interface (via Socket.IO) alongside a RESTful HTTP API.

- **Base URL:** `http://localhost:3000`
- **Default Port:** `3000`
- **CORS Allowed Origin:** `http://localhost:5173` (configurable via `CORS_ORIGIN`)

---

## 1. REST Endpoints

### 1.1 Server Root
- **`GET /`**
  - **Description:** Basic service availability and version check.
  - **Response `200 OK`:**
    ```json
    {
      "success": true,
      "message": "Swimmer Monitoring System Backend is running",
      "version": "2.0.0"
    }
    ```

### 1.2 Health Check
- **`GET /api/health`**
  - **Description:** Returns connectivity and performance diagnostics across MongoDB, MQTT broker, Zod ingestion validation, and database batch queue.
  - **Response `200 OK` / `503 Service Unavailable`:**
    ```json
    {
      "success": true,
      "server": "running",
      "uptimeSeconds": 142,
      "database": {
        "state": "connected",
        "readyState": 1,
        "name": "swimmer_monitoring"
      },
      "mqtt": {
        "connected": true,
        "lastPackets": {
          "swimmer/1/data": "2026-11-24T04:20:00.123Z",
          "swimmer/2/left/imu": "2026-11-24T04:20:00.125Z",
          "swimmer/2/right/imu": "2026-11-24T04:20:00.125Z",
          "swimmer/2/processed": "2026-11-24T04:20:00.130Z"
        },
        "packetCounts": {
          "swimmer/1/data": 142,
          "swimmer/2/left/imu": 7100,
          "swimmer/2/right/imu": 7100,
          "swimmer/2/processed": 7100
        }
      },
      "ingestion": {
        "validation": {
          "totalReceived": 21442,
          "totalValid": 21442,
          "totalRejected": 0,
          "rejectedByTopic": {
            "swimmer/1/data": 0,
            "swimmer/2/left/imu": 0,
            "swimmer/2/right/imu": 0,
            "swimmer/2/processed": 0
          },
          "lastRejectionReason": null
        },
        "batcher": {
          "queued": 21442,
          "written": 21442,
          "dropped": 0,
          "flushes": 86,
          "errors": 0,
          "currentQueueSize": 0,
          "lastFlushAt": "2026-11-24T04:20:00.150Z"
        }
      },
      "socketClients": 1
    }
    ```

---

### 1.3 Swimmer List & Live Summary
- **`GET /api/swimmers`**
  - **Description:** Returns all configured swimmers and their live connection status, packet rates, and stream quality scores.
  - **Response `200 OK`:**
    ```json
    {
      "success": true,
      "count": 2,
      "data": [
        {
          "id": 1,
          "name": "Swimmer 1 (Physiological)",
          "type": "physiological",
          "description": "Physiological and simulated performance stream...",
          "isLive": true,
          "packetRateHz": 1.0,
          "qualityScore": 100,
          "lastPacketAt": "2026-11-24T04:20:00.123Z"
        },
        {
          "id": 2,
          "name": "Swimmer 2 (Bilateral IMU)",
          "type": "bilateral_imu",
          "description": "High-frequency bilateral IMU sensor stream...",
          "isLive": true,
          "packetRateHz": 50.0,
          "qualityScore": 99,
          "lastPacketAt": "2026-11-24T04:20:00.125Z"
        }
      ]
    }
    ```

---

### 1.4 Latest Telemetry Snapshot
- **`GET /api/swimmers/:id/latest`**
  - **Description:** Returns the most recent telemetry document stored for each data type for the specified swimmer.
  - **Path Parameters:**
    - `id`: `1` or `2`
  - **Response `200 OK` (Swimmer 2):**
    ```json
    {
      "success": true,
      "swimmerId": 2,
      "isEmpty": false,
      "data": {
        "left_imu": {
          "_id": "674000...",
          "swimmerId": 2,
          "dataType": "left_imu",
          "topic": "swimmer/2/left/imu",
          "receivedAt": "2026-11-24T04:20:00.125Z",
          "deviceTimestamp": 128450,
          "data": {
            "swimmer_id": 2,
            "node_id": "esp8266_left",
            "side": "left",
            "seq": 2541,
            "timestamp_ms": 128450,
            "ax_g": 0.12,
            "ay_g": -0.85,
            "az_g": 0.42,
            "gx_dps": 12.4,
            "gy_dps": -5.1,
            "gz_dps": 3.8,
            "accel_magnitude_g": 0.95
          }
        },
        "right_imu": { ... },
        "bilateral_processed": { ... }
      }
    }
    ```

---

### 1.5 Telemetry History Query
- **`GET /api/swimmers/:id/history`**
  - **Description:** Queries historical telemetry with filtering, pagination limits, and downsampling.
  - **Path Parameters:**
    - `id`: `1` or `2`
  - **Query Parameters:**
    - `dataType` *(string, optional)*: Filter by stream (`simulated`, `left_imu`, `right_imu`, `bilateral_processed`).
    - `sessionId` *(string, optional)*: Filter by session UUID.
    - `startTime` *(ISO string, optional)*: Beginning of time window.
    - `endTime` *(ISO string, optional)*: End of time window.
    - `limit` *(integer, optional, default: 500, max: 5000)*: Maximum records to return.
    - `downsample` *(integer, optional, default: 1)*: Step downsampling factor (e.g. `downsample=5` returns every 5th record).
  - **Response `200 OK`:**
    ```json
    {
      "success": true,
      "swimmerId": 2,
      "count": 500,
      "totalMatched": 14200,
      "limit": 500,
      "downsample": 5,
      "data": [ ... ]
    }
    ```

---

### 1.6 Stream Quality Metrics
- **`GET /api/swimmers/:id/quality`**
  - **Description:** Returns real-time health metrics including packet rates, dropped sequence numbers, duplicate packets, out-of-order packets, device reboot resets, and bilateral arrival skew.
  - **Path Parameters:**
    - `id`: `1` or `2`
  - **Response `200 OK` (Swimmer 2):**
    ```json
    {
      "success": true,
      "swimmerId": 2,
      "quality": {
        "swimmerId": 2,
        "qualityScore": 99,
        "isLive": true,
        "left": {
          "packetRateHz": 50.0,
          "totalPackets": 2400,
          "lastSeq": 2399,
          "gaps": 2,
          "duplicates": 0,
          "outOfOrder": 0,
          "resets": 0,
          "qualityScore": 99,
          "lastPacketAt": "2026-11-24T04:20:00.125Z"
        },
        "right": {
          "packetRateHz": 50.0,
          "totalPackets": 2400,
          "lastSeq": 2399,
          "gaps": 1,
          "duplicates": 0,
          "outOfOrder": 0,
          "resets": 0,
          "qualityScore": 100,
          "lastPacketAt": "2026-11-24T04:20:00.125Z"
        },
        "bilateralSync": {
          "packetRateHz": 50.0,
          "totalPairs": 2398,
          "avgArrivalDeltaMs": 1.4,
          "maxArrivalDeltaMs": 8.2,
          "lastPacketAt": "2026-11-24T04:20:00.130Z"
        }
      }
    }
    ```

---

### 1.7 Telemetry Export (CSV / JSON)
- **`GET /api/swimmers/:id/export`**
  - **Description:** Streams or exports telemetry datasets for machine learning analysis or external inspection.
  - **Path Parameters:**
    - `id`: `1` or `2`
  - **Query Parameters:**
    - `format` *(string, optional, default: `json`)*: `json` or `csv`.
    - `dataType` *(string, optional)*: Filter by stream.
    - `sessionId` *(string, optional)*: Filter by session UUID.
    - `startTime` *(ISO string, optional)*: Filter start timestamp.
    - `endTime` *(ISO string, optional)*: Filter end timestamp.
    - `limit` *(integer, optional, default: 10000, max: 50000)*: Maximum exported rows.
  - **Response Headers (CSV):**
    - `Content-Type: text/csv`
    - `Content-Disposition: attachment; filename="swimmer_2_export_2026-11-24T04-20-00.csv"`

---

### 1.8 Real-Time ML Stroke Prediction
- **`GET /api/swimmers/:id/prediction`**
  - **Description:** Returns the latest real-time stroke prediction, model confidence, estimated cadence (SPM), and inference buffer diagnostics.
  - **Path Parameters:**
    - `id`: `1` or `2`
  - **Response `200 OK` (Swimmer 2):**
    ```json
    {
      "success": true,
      "swimmerId": 2,
      "prediction": {
        "swimmerId": 2,
        "stroke": "freestyle",
        "rawStroke": "freestyle",
        "confidence": 0.985,
        "strokeRate": 36.2,
        "model": "prototype-random-forest-v1",
        "backend": "onnx",
        "timestamp": "2026-11-24T04:45:10.125Z"
      },
      "inferenceStatus": {
        "isReady": true,
        "backend": "onnx",
        "leftBufferSize": 128,
        "rightBufferSize": 128,
        "windowSize": 128,
        "metrics": {
          "predictionsTotal": 85,
          "errorsTotal": 0,
          "lastPredictionAt": "2026-11-24T04:45:10.125Z"
        }
      }
    }
    ```

---

### 1.9 Swimming Kinematics & Event Analytics
- **`GET /api/swimmers/:id/kinematics`**
  - **Description:** Returns live stroke count, instantaneous stroke rate (SPM), turn candidates, completed laps, and hybrid estimated distance/velocity.
  - **Path Parameters:**
    - `id`: `1` or `2`
  - **Response `200 OK` (Swimmer 2):**
    ```json
    {
      "success": true,
      "swimmerId": 2,
      "kinematics": {
        "swimmerId": 2,
        "strokeCount": 142,
        "strokeRateSPM": 36.4,
        "turnCandidateCount": 5,
        "laps": 5,
        "estimatedDistanceMeters": 132,
        "estimatedVelocityMs": 1.48,
        "poolLengthMeters": 25,
        "isEstimate": true,
        "timestamp": "2026-11-24T04:50:00.125Z"
      }
    }
    ```

- **`POST /api/swimmers/:id/kinematics/reset`**
  - **Description:** Resets real-time kinematics counters for the specified athlete.

---

### 1.10 Session Management
- **`POST /api/sessions/start`**
  - **Description:** Starts a new live recording session for an athlete. If a session is already active for this swimmer, it will be automatically stopped and summarized first.
  - **Body Schema (JSON):**
    ```json
    {
      "swimmerId": 2,
      "athleteName": "Alex Chen",
      "poolLengthMeters": 25,
      "strokeType": "freestyle",
      "notes": "Interval training session 1"
    }
    ```
  - **Response `201 Created`:**
    ```json
    {
      "success": true,
      "message": "Session started for Swimmer 2",
      "session": {
        "sessionId": "4b54e7d1-...",
        "swimmerId": 2,
        "athleteName": "Alex Chen",
        "poolLengthMeters": 25,
        "strokeType": "freestyle",
        "status": "active",
        "startedAt": "2026-11-24T04:30:00.000Z",
        "metrics": { ... }
      }
    }
    ```

- **`POST /api/sessions/:id/stop`**
  - **Description:** Stops an active session and calculates aggregated performance metrics across stored telemetry.
  - **Path Parameters:**
    - `id`: `sessionId` (UUID) or MongoDB `_id`
  - **Response `200 OK`:**
    ```json
    {
      "success": true,
      "message": "Session stopped and metrics calculated",
      "session": {
        "sessionId": "4b54e7d1-...",
        "status": "completed",
        "startedAt": "2026-11-24T04:30:00.000Z",
        "endedAt": "2026-11-24T04:45:00.000Z",
        "durationSeconds": 900,
        "metrics": {
          "totalPackets": 45000,
          "totalDistanceMeters": 400,
          "laps": 16,
          "strokeCount": 380,
          "avgStrokeRate": 25.3,
          "symmetryScore": 94,
          "qualityScore": 99
        }
      }
    }
    ```

- **`GET /api/sessions`**
  - **Description:** Queries historical sessions with filtering.
  - **Query Parameters:**
    - `swimmerId` *(number, optional)*
    - `status` *(string, optional, `active` | `completed` | `cancelled`)*
    - `limit` *(integer, optional, default: 50)*
    - `skip` *(integer, optional, default: 0)*

- **`GET /api/sessions/active`**
  - **Description:** Returns all currently running active sessions across swimmers.

- **`GET /api/sessions/:id`**
  - **Description:** Retrieves complete session metadata, computed metrics, and labeled segments.

- **`POST /api/sessions/:id/labels`**
  - **Description:** Attaches a labeled segment to the session for machine learning ground-truth collection.
  - **Body Schema (JSON):**
    ```json
    {
      "startTime": "2026-11-24T04:31:00.000Z",
      "endTime": "2026-11-24T04:33:30.000Z",
      "stroke": "breaststroke",
      "cadence": 32,
      "rpe": 7,
      "notes": "Target pace lap 2-3"
    }
    ```

- **`DELETE /api/sessions/:id`**
  - **Description:** Deletes a session record.

- **`POST /api/sessions/:id/ai-analysis`**
  - **Description:** Generates structured biomechanical coaching commentary from verified session metrics using Gemini 2.0 Flash (or the offline sports analytics engine if no key is configured). Strictly prevents metric hallucination per Rule 10.
  - **Body Schema (optional JSON):**
    ```json
    {
      "force": false
    }
    ```
  - **Response `200 OK`:**
    ```json
    {
      "success": true,
      "cached": false,
      "analysis": {
        "executiveSummary": "Completed a 400m freestyle session over 4m 30s...",
        "biomechanicalAssessment": {
          "pacingAndCadence": "Optimal aerobic race-pace cadence of 36.4 SPM...",
          "strokeEfficiency": "Strong velocity output of 1.48 m/s indicates efficient propulsive impulse...",
          "bilateralSymmetryAnalysis": "Exceptional bilateral arm symmetry (94%)..."
        },
        "strengths": [
          "Maintained consistent rhythm with 36.4 SPM throughout the session.",
          "Bilateral coordination scored 94%, demonstrating balanced limb propulsion."
        ],
        "areasForImprovement": [
          "Optimize breakout streamline duration following turn candidates...",
          "Focus on maintaining catch depth during the final third..."
        ],
        "recommendedDrills": [
          {
            "drillName": "Catch-Up Drill with Thumb Drag",
            "purpose": "Refines high-elbow recovery and reinforces balanced bilateral glide.",
            "recommendedSets": "4 x 50m with 15s rest"
          }
        ],
        "energySystemFocus": "Aerobic Base",
        "provider": "google-gemini-2.0-flash",
        "generatedAt": "2026-11-24T05:00:00.000Z"
      }
    }
    ```

- **`GET /api/sessions/:id/ai-analysis`**
  - **Description:** Retrieves previously generated and cached AI analysis for a workout.

---

## 2. WebSocket Events (Socket.IO)

Clients connect to `http://localhost:3000`.

### 2.1 Server-to-Client Events

#### `swimmer:data` (Protected Contract)
- **Trigger:** Broadcast immediately on every valid MQTT packet ingested.
- **Payload Schema:**
  ```typescript
  interface SwimmerDataEvent {
    swimmerId: 1 | 2;
    dataType: "simulated" | "left_imu" | "right_imu" | "bilateral_processed";
    topic: string;
    sessionId?: string | null;
    receivedAt: string; // ISO 8601
    data: any;          // Validated against Contract 1, 2, or 3
  }
  ```

#### `swimmer:quality` (Additive Contract)
- **Trigger:** Broadcast at 1 Hz and immediately on client connection.
- **Payload Schema:**
  ```typescript
  interface QualityBroadcast {
    swimmer1: {
      swimmerId: 1;
      packetRateHz: number;
      totalPackets: number;
      lastPacketAt: string | null;
      qualityScore: number;
      isLive: boolean;
    };
    swimmer2: {
      swimmerId: 2;
      qualityScore: number;
      isLive: boolean;
      left: StreamQuality;
      right: StreamQuality;
      bilateralSync: BilateralQuality;
    };
    timestamp: string;
  }
  ```

#### `session:started` (Additive Contract)
- **Trigger:** Emitted when a new session begins.
- **Payload:** The created `Session` document.

#### `session:stopped` (Additive Contract)
- **Trigger:** Emitted when a session completes with finalized metrics.
- **Payload:** The updated `Session` document with aggregated metrics.

#### `swimmer:prediction` (Additive Contract)
- **Trigger:** Broadcast at 2 Hz (~every 500 ms) when a 128-sample window is processed by the ML inference engine.
- **Payload Schema:**
  ```typescript
  interface PredictionBroadcast {
    swimmerId: 1 | 2;
    stroke: "freestyle" | "breaststroke" | "backstroke" | "butterfly" | "rest" | "turn";
    rawStroke: string;
    confidence: number; // 0.0 - 1.0
    strokeRate: number; // SPM
    model: string;
    backend: "onnx" | "joblib" | "stream";
    timestamp: string;
  }
  ```

#### `swimmer:event` (Additive Contract)
- **Trigger:** Broadcast when a discrete physical event is detected (stroke cycle peak, turn candidate, or lap completion).
- **Payload Schema:**
  ```typescript
  interface KinematicsEventBroadcast {
    swimmerId: 1 | 2;
    eventType: "stroke" | "turn_candidate" | "lap_completed";
    timestamp: string;
    details: {
      strokeCount?: number;
      strokeRate?: number;
      laps?: number;
      estimatedDistance?: number;
      estimatedVelocity?: number;
      peakGyroDps?: number;
      peakAccel?: number;
      isEstimate: true;
    };
  }
  ```

#### `gamification:updated` (Additive Contract)
- **Trigger:** Broadcast when session completion awards XP, recalculates athlete levels, or unlocks achievement badges.
- **Payload Schema:**
  ```typescript
  interface GamificationUpdateBroadcast {
    swimmerId: 1 | 2;
    earnedXP: number;
    profile: GamificationProfileData;
    newBadges: Array<{
      badgeId: string;
      name: string;
      description: string;
      icon: string;
    }>;
  }
  ```

---

## 3. Gamification & Athlete Progression Endpoints

### 3.1 List All Gamification Profiles
- **`GET /api/gamification`**
  - **Description:** Returns athlete progression profiles across registered swimmers.
  - **Response `200 OK`:**
    ```json
    {
      "success": true,
      "count": 1,
      "profiles": [
        {
          "swimmerId": 2,
          "athleteName": "Athlete 2",
          "rankTitle": "Pool Rookie",
          "level": 1,
          "totalXP": 150,
          "currentLevelXP": 50,
          "nextLevelXP": 300,
          "totalDistanceMeters": 600,
          "totalDurationSeconds": 480,
          "totalSessions": 2,
          "badges": [],
          "personalRecords": {
            "longestDistanceMeters": 400,
            "maxVelocityMs": 1.45,
            "bestSymmetryScore": 92.4,
            "highestCadenceSPM": 36,
            "longestDurationSeconds": 300
          }
        }
      ]
    }
    ```

### 3.2 Get Specific Athlete Profile
- **`GET /api/gamification/:swimmerId`**
  - **Description:** Returns level, total XP, next level threshold, PRs, and unlocked badges for a given swimmer.
  - **Path Parameters:**
    - `swimmerId`: `1` or `2`

### 3.3 Recalculate Athlete Progression
- **`POST /api/gamification/:swimmerId/recalculate`**
  - **Description:** Idempotently recalculates XP, level progression, badges, and personal records from all historical completed sessions in MongoDB.
  - **Path Parameters:**
    - `swimmerId`: `1` or `2`

