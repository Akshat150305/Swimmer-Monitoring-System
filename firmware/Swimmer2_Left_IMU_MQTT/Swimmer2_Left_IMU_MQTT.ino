#include <WiFi.h>
#include <Wire.h>
#include <PubSubClient.h>
#include <Adafruit_MPU6050.h>
#include <Adafruit_Sensor.h>
#include <math.h>

// =====================================================
// 1. PROJECT CONFIGURATION
// =====================================================

#define SWIMMER_ID 2
#define NODE_ID "left"
#define MQTT_TOPIC "swimmer/2/left/imu"

const char* WIFI_SSID = "Akshat";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";

const char* MQTT_HOST = "10.68.132.228";
const int MQTT_PORT = 1883;
const char* MQTT_USERNAME = "swimmer";
const char* MQTT_PASSWORD = "YOUR_MQTT_PASSWORD";

// =====================================================
// 2. HARDWARE CONFIGURATION
// =====================================================

#define I2C_SDA 6
#define I2C_SCL 7

#define MPU_ADDR_1 0x68
#define MPU_ADDR_2 0x69

// Sample sensor at 100 Hz (10,000 us)
#define SAMPLE_INTERVAL_US 10000UL

// Publish every second sample = 50 MQTT messages/sec
#define PUBLISH_EVERY_N_SAMPLES 2

#define CALIBRATION_SAMPLES 300

// =====================================================
// 3. OBJECTS AND STATE
// =====================================================

Adafruit_MPU6050 mpu;

WiFiClient wifiClient;
PubSubClient mqttClient(wifiClient);

uint8_t mpuAddress = 0;

float gyroBiasX = 0.0f;
float gyroBiasY = 0.0f;
float gyroBiasZ = 0.0f;

// Left MPU6050 Accelerometer calibration
const float ACCEL_BIAS_X =  0.0224f;
const float ACCEL_BIAS_Y = -0.0118f;
const float ACCEL_BIAS_Z = -0.2210f;

const float ACCEL_SCALE_X = 0.9868f;
const float ACCEL_SCALE_Y = 0.9773f;
const float ACCEL_SCALE_Z = 1.0109f;

uint32_t sequenceNumber = 0;
uint32_t lastSampleMicros = 0;
uint32_t lastWiFiAttempt = 0;
uint32_t lastMQTTAttempt = 0;

uint32_t publishedCount = 0;
uint32_t droppedCount = 0;
uint32_t sampleCount = 0;

// Diagnostics & Timing metrics
uint32_t maxMPUReadUs = 0;
uint32_t maxMQTTPublishUs = 0;
uint32_t maxLoopGapUs = 0;
uint32_t missedSampleDeadlines = 0;
uint32_t lastTimingReportMillis = 0;

bool sensorReady = false;

// =====================================================
// 4. I2C SENSOR DETECTION & BUS SCANNER
// =====================================================

uint8_t probeI2C(uint8_t address) {
  Wire.beginTransmission(address);
  return Wire.endTransmission();
}

bool scanI2CBus(uint8_t &foundAddr) {
  Serial.println("[I2C] Scanning bus (0x01 to 0x7F)...");
  int nDevices = 0;
  foundAddr = 0;

  for (uint8_t address = 1; address < 127; address++) {
    Wire.beginTransmission(address);
    uint8_t error = Wire.endTransmission();

    if (error == 0) {
      Serial.printf("[I2C] Device discovered at address 0x%02X\n", address);
      if (address == MPU_ADDR_1 || address == MPU_ADDR_2) {
        foundAddr = address;
      }
      nDevices++;
    } else if (error == 4) {
      Serial.printf("[I2C] Unknown hardware error at address 0x%02X (check SDA/SCL pullups)\n", address);
    }
  }

  if (nDevices == 0) {
    Serial.println("[I2C] No I2C devices found! Check 3.3V, GND, SDA (GPIO 6) and SCL (GPIO 7)");
    return false;
  }
  return (foundAddr != 0);
}

bool initializeMPU() {
  uint8_t err1 = probeI2C(MPU_ADDR_1);
  if (err1 == 0) {
    mpuAddress = MPU_ADDR_1;
  } else {
    uint8_t err2 = probeI2C(MPU_ADDR_2);
    if (err2 == 0) {
      mpuAddress = MPU_ADDR_2;
    } else {
      Serial.printf("[I2C] Probe 0x68 returned error %d, 0x69 returned error %d\n", err1, err2);
      uint8_t discovered = 0;
      if (scanI2CBus(discovered)) {
        mpuAddress = discovered;
      } else {
        Serial.println("[ERROR] MPU6050 not detected on I2C bus (Check SDA/SCL wiring)");
        return false;
      }
    }
  }

  Serial.printf("[INFO] MPU6050 found at 0x%02X\n", mpuAddress);

  if (!mpu.begin(mpuAddress, &Wire)) {
    Serial.println("[ERROR] MPU initialization failed");
    return false;
  }

  mpu.setAccelerometerRange(MPU6050_RANGE_2_G);
  mpu.setGyroRange(MPU6050_RANGE_500_DEG);
  mpu.setFilterBandwidth(MPU6050_BAND_44_HZ);

  Serial.println("[SUCCESS] MPU6050 initialized");
  return true;
}

// =====================================================
// 5. GYROSCOPE CALIBRATION
// =====================================================

void calibrateGyroscope() {
  Serial.println();
  Serial.println("================================");
  Serial.println("GYROSCOPE CALIBRATION");
  Serial.println("KEEP THE SENSOR COMPLETELY STILL");
  Serial.println("================================");

  delay(2000);

  double sumX = 0;
  double sumY = 0;
  double sumZ = 0;

  sensors_event_t acceleration;
  sensors_event_t gyro;
  sensors_event_t temperature;

  for (int i = 0; i < CALIBRATION_SAMPLES; i++) {
    mpu.getEvent(&acceleration, &gyro, &temperature);

    sumX += gyro.gyro.x * 180.0 / PI;
    sumY += gyro.gyro.y * 180.0 / PI;
    sumZ += gyro.gyro.z * 180.0 / PI;

    delay(10);
  }

  gyroBiasX = (float)(sumX / CALIBRATION_SAMPLES);
  gyroBiasY = (float)(sumY / CALIBRATION_SAMPLES);
  gyroBiasZ = (float)(sumZ / CALIBRATION_SAMPLES);

  Serial.println("[SUCCESS] Calibration complete");
  Serial.printf("Gyro bias X: %.3f deg/s\n", gyroBiasX);
  Serial.printf("Gyro bias Y: %.3f deg/s\n", gyroBiasY);
  Serial.printf("Gyro bias Z: %.3f deg/s\n", gyroBiasZ);
  Serial.println("================================");
}

// =====================================================
// 6. WI-FI CONNECTION MANAGEMENT
// =====================================================

void startWiFi() {
  Serial.println("[WIFI] Connecting to hotspot...");
  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false); // Disable WiFi power saving for deterministic latency
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  lastWiFiAttempt = millis();
}

void maintainWiFi() {
  if (WiFi.status() == WL_CONNECTED) {
    return;
  }

  if (millis() - lastWiFiAttempt >= 5000) {
    Serial.println("[WIFI] Reconnecting...");
    WiFi.disconnect();
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    lastWiFiAttempt = millis();
  }
}

// =====================================================
// 7. MQTT CONNECTION MANAGEMENT
// =====================================================

void maintainMQTT() {
  if (WiFi.status() != WL_CONNECTED) {
    return;
  }

  if (mqttClient.connected()) {
    mqttClient.loop();
    return;
  }

  if (millis() - lastMQTTAttempt < 3000) {
    return;
  }

  lastMQTTAttempt = millis();
  Serial.println("[MQTT] Connecting to Raspberry Pi...");

  char clientId[40];
  snprintf(
    clientId,
    sizeof(clientId),
    "swimmer2-left-%06X",
    (unsigned int)(ESP.getEfuseMac() & 0xFFFFFF)
  );

  if (mqttClient.connect(clientId, MQTT_USERNAME, MQTT_PASSWORD)) {
    Serial.println("[MQTT] Connected successfully");
    Serial.printf("[MQTT] Publishing to %s\n", MQTT_TOPIC);
  } else {
    Serial.printf("[MQTT] Connection failed. State: %d\n", mqttClient.state());
  }
}

// =====================================================
// 8. SENSOR ACQUISITION AND MQTT PUBLISHING
// =====================================================

void readAndPublishIMU() {
  sensors_event_t acceleration;
  sensors_event_t gyro;
  sensors_event_t temperature;

  uint32_t mpuStart = micros();
  mpu.getEvent(&acceleration, &gyro, &temperature);
  uint32_t mpuDuration = micros() - mpuStart;
  if (mpuDuration > maxMPUReadUs) {
    maxMPUReadUs = mpuDuration;
  }

  // Acceleration converted from m/s^2 to g
  float axRaw = acceleration.acceleration.x / 9.80665f;
  float ayRaw = acceleration.acceleration.y / 9.80665f;
  float azRaw = acceleration.acceleration.z / 9.80665f;

  // Corrected acceleration
  float ax = (axRaw - ACCEL_BIAS_X) / ACCEL_SCALE_X;
  float ay = (ayRaw - ACCEL_BIAS_Y) / ACCEL_SCALE_Y;
  float az = (azRaw - ACCEL_BIAS_Z) / ACCEL_SCALE_Z;

  // Gyroscope converted from rad/s to deg/s
  float gxRaw = gyro.gyro.x * 180.0f / PI;
  float gyRaw = gyro.gyro.y * 180.0f / PI;
  float gzRaw = gyro.gyro.z * 180.0f / PI;

  // Apply startup bias correction
  float gx = gxRaw - gyroBiasX;
  float gy = gyRaw - gyroBiasY;
  float gz = gzRaw - gyroBiasZ;

  // Acceleration magnitude
  float accelMagnitude = sqrtf(ax * ax + ay * ay + az * az);

  sampleCount++;

  // Publish every second sensor sample (100 Hz / 2 = 50 Hz MQTT stream)
  if (sampleCount % PUBLISH_EVERY_N_SAMPLES != 0) {
    return;
  }

  // Sequence number counts published MQTT packets only
  sequenceNumber++;

  if (!mqttClient.connected()) {
    droppedCount++;
    return;
  }

  char payload[384];
  snprintf(
    payload,
    sizeof(payload),
    "{"
      "\"swimmer_id\":%d,"
      "\"node_id\":\"%s\","
      "\"side\":\"%s\","
      "\"seq\":%lu,"
      "\"timestamp_ms\":%lu,"
      "\"ax_g\":%.4f,"
      "\"ay_g\":%.4f,"
      "\"az_g\":%.4f,"
      "\"gx_raw_dps\":%.4f,"
      "\"gy_raw_dps\":%.4f,"
      "\"gz_raw_dps\":%.4f,"
      "\"gx_dps\":%.4f,"
      "\"gy_dps\":%.4f,"
      "\"gz_dps\":%.4f,"
      "\"accel_magnitude_g\":%.4f"
    "}",
    SWIMMER_ID,
    NODE_ID,
    NODE_ID,
    (unsigned long)sequenceNumber,
    (unsigned long)millis(),
    ax, ay, az,
    gxRaw, gyRaw, gzRaw,
    gx, gy, gz,
    accelMagnitude
  );

  uint32_t pubStart = micros();
  bool publishSuccess = mqttClient.publish(MQTT_TOPIC, payload);
  uint32_t pubDuration = micros() - pubStart;
  if (pubDuration > maxMQTTPublishUs) {
    maxMQTTPublishUs = pubDuration;
  }

  if (publishSuccess) {
    publishedCount++;
  } else {
    droppedCount++;
  }
}

// =====================================================
// 9. NON-BLOCKING PERIODIC DIAGNOSTICS (Every 3 seconds)
// =====================================================

void printDiagnostics() {
  uint32_t nowMs = millis();
  if (nowMs - lastTimingReportMillis < 3000) {
    return;
  }
  lastTimingReportMillis = nowMs;

  Serial.println("----- [LEFT NODE PERFORMANCE REPORT] -----");
  Serial.printf("Published: %lu | Dropped: %lu | Missed deadlines: %lu\n",
    (unsigned long)publishedCount,
    (unsigned long)droppedCount,
    (unsigned long)missedSampleDeadlines
  );
  Serial.printf("Max MPU Read: %lu us | Max MQTT Pub: %lu us | Max Loop Gap: %lu us\n",
    (unsigned long)maxMPUReadUs,
    (unsigned long)maxMQTTPublishUs,
    (unsigned long)maxLoopGapUs
  );
  Serial.println("------------------------------------------");

  // Reset peak interval measurements
  maxMPUReadUs = 0;
  maxMQTTPublishUs = 0;
  maxLoopGapUs = 0;
  missedSampleDeadlines = 0;
}

// =====================================================
// 10. SETUP
// =====================================================

void setup() {
  Serial.begin(115200);
  delay(1500);

  Serial.println();
  Serial.println("====================================");
  Serial.println("SWIMMER MONITORING SYSTEM");
  Serial.println("SWIMMER 2 - LEFT IMU NODE");
  Serial.println("ESP32-C6 + MPU6050 + MQTT");
  Serial.println("====================================");

  // Standard 100 kHz I2C mode (proven matching Right node)
  Wire.begin(I2C_SDA, I2C_SCL);
  Wire.setClock(100000);
  delay(100); // Sensor power-on stabilization delay

  Serial.println("[I2C] Initialized (100 kHz Standard Mode on SDA=6, SCL=7)");

  sensorReady = initializeMPU();
  if (!sensorReady) {
    Serial.println("[FATAL] Check sensor wiring");
    while (true) {
      delay(1000);
    }
  }

  // Calibrate gyroscope at rest
  calibrateGyroscope();

  // Configure MQTT with 1-second socket timeout
  mqttClient.setServer(MQTT_HOST, MQTT_PORT);
  mqttClient.setBufferSize(512);
  mqttClient.setKeepAlive(30);
  mqttClient.setSocketTimeout(1);

  // Start Wi-Fi
  startWiFi();

  lastSampleMicros = micros();
  Serial.println("[SYSTEM] Left node initialization complete");
}

// =====================================================
// 11. MAIN LOOP
// =====================================================

void loop() {
  uint32_t loopStart = micros();

  maintainWiFi();
  maintainMQTT();

  if (!sensorReady) {
    return;
  }

  uint32_t now = micros();
  uint32_t elapsed = now - lastSampleMicros;

  if (elapsed >= SAMPLE_INTERVAL_US) {
    if (elapsed >= 2 * SAMPLE_INTERVAL_US) {
      missedSampleDeadlines += (elapsed / SAMPLE_INTERVAL_US) - 1;
    }

    // Cleanly advance deadline without debt accumulation
    lastSampleMicros = now;

    readAndPublishIMU();
  }

  // Output non-blocking diagnostics once every 3 seconds
  printDiagnostics();

  uint32_t loopEnd = micros();
  uint32_t gap = loopEnd - loopStart;
  if (gap > maxLoopGapUs) {
    maxLoopGapUs = gap;
  }
}
