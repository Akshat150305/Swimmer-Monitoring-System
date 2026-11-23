
#include <WiFi.h>
#include <Wire.h>
#include <PubSubClient.h>
#include <Adafruit_MPU6050.h>
#include <Adafruit_Sensor.h>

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

// Sample sensor at 100 Hz
#define SAMPLE_INTERVAL_US 10000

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

float gyroBiasX = 0.0;
float gyroBiasY = 0.0;
float gyroBiasZ = 0.0;

unsigned long sequenceNumber = 0;
unsigned long lastSampleMicros = 0;
unsigned long lastWiFiAttempt = 0;
unsigned long lastMQTTAttempt = 0;

unsigned long publishedCount = 0;
unsigned long droppedCount = 0;

bool sensorReady = false;

// =====================================================
// 4. I2C SENSOR DETECTION
// =====================================================

bool checkI2C(uint8_t address) {
  Wire.beginTransmission(address);
  return Wire.endTransmission() == 0;
}

bool initializeMPU() {

  if (checkI2C(MPU_ADDR_1)) {
    mpuAddress = MPU_ADDR_1;
  }
  else if (checkI2C(MPU_ADDR_2)) {
    mpuAddress = MPU_ADDR_2;
  }
  else {
    Serial.println("[ERROR] MPU6050 not detected");
    return false;
  }

  Serial.printf(
    "[INFO] MPU6050 found at 0x%02X\n",
    mpuAddress
  );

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

    mpu.getEvent(
      &acceleration,
      &gyro,
      &temperature
    );

    sumX += gyro.gyro.x * 180.0 / PI;
    sumY += gyro.gyro.y * 180.0 / PI;
    sumZ += gyro.gyro.z * 180.0 / PI;

    delay(10);
  }

  gyroBiasX = sumX / CALIBRATION_SAMPLES;
  gyroBiasY = sumY / CALIBRATION_SAMPLES;
  gyroBiasZ = sumZ / CALIBRATION_SAMPLES;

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
  WiFi.setSleep(false);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  lastWiFiAttempt = millis();
}

void maintainWiFi() {

  if (WiFi.status() == WL_CONNECTED) {
    return;
  }

  if (millis() - lastWiFiAttempt >= 10000) {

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

  if (millis() - lastMQTTAttempt < 5000) {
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

  if (mqttClient.connect(
        clientId,
        MQTT_USERNAME,
        MQTT_PASSWORD
      )) {

    Serial.println("[MQTT] Connected successfully");
    Serial.printf("[MQTT] Publishing to %s\n", MQTT_TOPIC);

  } else {

    Serial.printf(
      "[MQTT] Connection failed. State: %d\n",
      mqttClient.state()
    );
  }
}

// =====================================================
// 8. SENSOR ACQUISITION AND MQTT PUBLISHING
// =====================================================

void readAndPublishIMU() {

  sensors_event_t acceleration;
  sensors_event_t gyro;
  sensors_event_t temperature;

  mpu.getEvent(
    &acceleration,
    &gyro,
    &temperature
  );

  // Acceleration converted from m/s^2 to g
  float axRaw = acceleration.acceleration.x / 9.80665f;
  float ayRaw = acceleration.acceleration.y / 9.80665f;
  float azRaw = acceleration.acceleration.z / 9.80665f;

  // Preliminary MPU6050 accelerometer calibration
  const float ACCEL_BIAS_X =  0.0224f;
  const float ACCEL_BIAS_Y = -0.0118f;
  const float ACCEL_BIAS_Z = -0.2210f;

  const float ACCEL_SCALE_X = 0.9868f;
  const float ACCEL_SCALE_Y = 0.9773f;
  const float ACCEL_SCALE_Z = 1.0109f;

  // Corrected acceleration
  float ax = (axRaw - ACCEL_BIAS_X) / ACCEL_SCALE_X;
  float ay = (ayRaw - ACCEL_BIAS_Y) / ACCEL_SCALE_Y;
  float az = (azRaw - ACCEL_BIAS_Z) / ACCEL_SCALE_Z;

  // TEMPORARY MPU6050 DIAGNOSTICS
  static unsigned long diagnosticCount = 0;

  diagnosticCount++;

  if (diagnosticCount % 100 == 0) {

    float rawMagnitude = sqrt(
      acceleration.acceleration.x *
      acceleration.acceleration.x +

      acceleration.acceleration.y *
      acceleration.acceleration.y +

      acceleration.acceleration.z *
      acceleration.acceleration.z
    );

    float magnitudeG = rawMagnitude / 9.80665f;

    Serial.println("\n===== MPU6050 DIAGNOSTICS =====");

    Serial.printf(
      "Acceleration (m/s2): X=%.3f Y=%.3f Z=%.3f\n",
      acceleration.acceleration.x,
      acceleration.acceleration.y,
      acceleration.acceleration.z
    );

    Serial.printf(
      "Acceleration (g): X=%.4f Y=%.4f Z=%.4f\n",
      ax, ay, az
    );

    Serial.printf(
      "Acceleration magnitude: %.4f g\n",
      magnitudeG
    );

    Serial.println("===============================\n");
  }


  // Gyroscope converted from rad/s to deg/s
  float gxRaw = gyro.gyro.x * 180.0f / PI;
  float gyRaw = gyro.gyro.y * 180.0f / PI;
  float gzRaw = gyro.gyro.z * 180.0f / PI;

  // Apply startup bias correction
  float gx = gxRaw - gyroBiasX;
  float gy = gyRaw - gyroBiasY;
  float gz = gzRaw - gyroBiasZ;

  // Acceleration magnitude
  float accelMagnitude = sqrt(
    ax * ax + ay * ay + az * az
  );

  // Count sensor acquisition samples separately
  static unsigned long sampleCount = 0;
  sampleCount++;

  // Publish every second sensor sample
  if (sampleCount % PUBLISH_EVERY_N_SAMPLES != 0) {
      return;
  }

  // Sequence number counts published MQTT packets only
  sequenceNumber++;

  if (!mqttClient.connected()) {
    droppedCount++;
    return;
  }

  char payload[512];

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
    sequenceNumber,
    millis(),

    ax, ay, az,

    gxRaw, gyRaw, gzRaw,

    gx, gy, gz,

    accelMagnitude
  );

  if (mqttClient.publish(MQTT_TOPIC, payload)) {

    publishedCount++;

    if (publishedCount % 50 == 0) {
      Serial.printf(
        "[MQTT] Published: %lu | Dropped: %lu\n",
        publishedCount,
        droppedCount
      );
    }

  } else {

    droppedCount++;

    Serial.println("[WARNING] MQTT publish failed");
  }
}

// =====================================================
// 9. SETUP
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

  Wire.begin(I2C_SDA, I2C_SCL);
  Wire.setClock(100000);

  Serial.println("[I2C] Initialized");

  sensorReady = initializeMPU();

  if (!sensorReady) {
    Serial.println("[FATAL] Check sensor wiring");

    while (true) {
      delay(1000);
    }
  }

  // Calibrate before starting movement
  calibrateGyroscope();

  // Configure MQTT
  mqttClient.setServer(MQTT_HOST, MQTT_PORT);
  mqttClient.setBufferSize(512);
  mqttClient.setKeepAlive(30);
  mqttClient.setSocketTimeout(3);

  // Start Wi-Fi
  startWiFi();

  lastSampleMicros = micros();

  Serial.println("[SYSTEM] Initialization complete");
}

// =====================================================
// 10. MAIN LOOP
// =====================================================

void loop() {

  maintainWiFi();
  maintainMQTT();

  if (!sensorReady) {
    return;
  }

  unsigned long now = micros();

  if ((unsigned long)(now - lastSampleMicros)
      >= SAMPLE_INTERVAL_US) {

    lastSampleMicros += SAMPLE_INTERVAL_US;

    readAndPublishIMU();
  }
}
