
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
#define NODE_ID "right"
#define MQTT_TOPIC "swimmer/2/right/imu"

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

#define SAMPLE_INTERVAL_US 10000UL
#define PUBLISH_EVERY_N_SAMPLES 2

#define CALIBRATION_SAMPLES 500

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

// =====================================================
// RIGHT MPU6050 PROVISIONAL ACCELEROMETER CALIBRATION
// Estimated from previous six-orientation measurements
// =====================================================

const float accelBiasX = 0.05229f;
const float accelBiasY = 0.01020f;
const float accelBiasZ = -0.07910f;


uint32_t sequenceNumber = 0;

uint32_t lastSampleMicros = 0;
uint32_t lastWiFiAttempt = 0;
uint32_t lastMQTTAttempt = 0;

uint32_t publishedCount = 0;
uint32_t droppedCount = 0;
uint32_t sampleCount = 0;

uint32_t maxMPUReadUs = 0;
uint32_t maxMQTTPublishUs = 0;

uint32_t mpuReadCount = 0;
uint32_t mqttPublishCount = 0;

bool sensorReady = false;

// =====================================================
// LOOP TIMING DIAGNOSTICS
// =====================================================

uint32_t lastLoopCheckMicros = 0;
uint32_t lastTimingReportMillis = 0;

uint32_t maxLoopGapUs = 0;
uint32_t maxSampleGapUs = 0;

uint32_t missedSampleDeadlines = 0;
uint32_t diagnosticSamples = 0;

// Individual function execution-time diagnostics
uint32_t maxWiFiFunctionUs = 0;
uint32_t maxMQTTFunctionUs = 0;
uint32_t maxIMUFunctionUs = 0;

uint32_t wifiCallCount = 0;
uint32_t mqttCallCount = 0;
uint32_t imuCallCount = 0;

// Connection state tracking
bool previousWiFiState = false;
bool previousMQTTState = false;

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
// 5. RIGHT SENSOR GYROSCOPE CALIBRATION
// =====================================================

void calibrateGyroscope() {

    Serial.println();
    Serial.println("================================");
    Serial.println("RIGHT MPU6050 GYROSCOPE CALIBRATION");
    Serial.println("KEEP SENSOR COMPLETELY STILL");
    Serial.println("================================");

    delay(2000);

    double sumX = 0.0;
    double sumY = 0.0;
    double sumZ = 0.0;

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

    Serial.println("[SUCCESS] Right gyroscope calibration complete");

    Serial.printf("Gyro bias X: %.4f deg/s\n", gyroBiasX);
    Serial.printf("Gyro bias Y: %.4f deg/s\n", gyroBiasY);
    Serial.printf("Gyro bias Z: %.4f deg/s\n", gyroBiasZ);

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

    if (millis() - lastWiFiAttempt >= 10000UL) {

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

    if (millis() - lastMQTTAttempt < 5000UL) {
        return;
    }

    lastMQTTAttempt = millis();

    Serial.println("[MQTT] Connecting to Raspberry Pi...");

    char clientId[48];

    snprintf(
        clientId,
        sizeof(clientId),
        "swimmer2-right-%06X",
        (unsigned int)(ESP.getEfuseMac() & 0xFFFFFF)
    );

    if (mqttClient.connect(
        clientId,
        MQTT_USERNAME,
        MQTT_PASSWORD
    )) {

        Serial.println("[MQTT] Connected successfully");
        Serial.printf("[MQTT] Publishing to %s\n", MQTT_TOPIC);

    }
    else {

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

    uint32_t mpuStart = micros();

    mpu.getEvent(
        &acceleration,
        &gyro,
        &temperature
    );

    uint32_t mpuDuration = micros() - mpuStart;

    mpuReadCount++;

    if (mpuDuration > maxMPUReadUs) {
        maxMPUReadUs = mpuDuration;
    }

    // Raw acceleration converted to g.
    // No left-sensor calibration values are applied here.
    // Raw acceleration in g
    float axRaw = acceleration.acceleration.x / 9.80665f;
    float ayRaw = acceleration.acceleration.y / 9.80665f;
    float azRaw = acceleration.acceleration.z / 9.80665f;

    // Apply RIGHT IMU provisional calibration
    float ax = axRaw - accelBiasX;
    float ay = ayRaw - accelBiasY;
    float az = azRaw - accelBiasZ;

    // Gyroscope converted to degrees per second.

    float gxRaw = gyro.gyro.x * 180.0f / PI;
    float gyRaw = gyro.gyro.y * 180.0f / PI;
    float gzRaw = gyro.gyro.z * 180.0f / PI;

    // Apply this sensor's own gyro calibration.

    float gx = gxRaw - gyroBiasX;
    float gy = gyRaw - gyroBiasY;
    float gz = gzRaw - gyroBiasZ;

    float accelMagnitude = sqrtf(
        ax * ax + ay * ay + az * az
    );

    sampleCount++;

    // Publish every second sensor sample.

    if (sampleCount % PUBLISH_EVERY_N_SAMPLES != 0) {
        return;
    }

    if (!mqttClient.connected()) {
        droppedCount++;
        return;
    }

    // Sequence counts attempted published packets.
    sequenceNumber++;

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
        (unsigned long)sequenceNumber,
        (unsigned long)millis(),

        ax, ay, az,

        gxRaw, gyRaw, gzRaw,

        gx, gy, gz,

        accelMagnitude
    );

    uint32_t publishStart = micros();

    bool publishSuccess = mqttClient.publish(MQTT_TOPIC, payload);

    uint32_t publishDuration = micros() - publishStart;

    mqttPublishCount++;

    if (publishDuration > maxMQTTPublishUs) {
        maxMQTTPublishUs = publishDuration;
    }

    if (publishSuccess)  {

        publishedCount++;

        if (publishedCount % 50 == 0) {

            Serial.printf(
                "[MQTT] Published: %lu | Dropped: %lu\n",
                (unsigned long)publishedCount,
                (unsigned long)droppedCount
            );
        }

    }
    else {

        droppedCount++;

        Serial.println("[WARNING] MQTT publish failed");
    }
}

// =====================================================
// 9. DIAGNOSTICS
// =====================================================

void printDiagnostics() {

    static uint32_t diagnosticCount = 0;

    diagnosticCount++;

    if (diagnosticCount % 100 != 0) {
        return;
    }

    sensors_event_t acceleration;
    sensors_event_t gyro;
    sensors_event_t temperature;

    mpu.getEvent(
        &acceleration,
        &gyro,
        &temperature
    );

    float axRaw = acceleration.acceleration.x / 9.80665f;
    float ayRaw = acceleration.acceleration.y / 9.80665f;
    float azRaw = acceleration.acceleration.z / 9.80665f;

    float ax = axRaw - accelBiasX;
    float ay = ayRaw - accelBiasY;
    float az = azRaw - accelBiasZ;

    float magnitude = sqrtf(
        ax * ax + ay * ay + az * az
    );

    float gx = gyro.gyro.x * 180.0f / PI - gyroBiasX;
    float gy = gyro.gyro.y * 180.0f / PI - gyroBiasY;
    float gz = gyro.gyro.z * 180.0f / PI - gyroBiasZ;

    float gyroMagnitude = sqrtf(
        gx * gx + gy * gy + gz * gz
    );

    Serial.println();
    Serial.println("===== RIGHT MPU6050 DIAGNOSTICS =====");

    Serial.printf(
        "Acceleration (g): X=%.4f Y=%.4f Z=%.4f\n",
        ax, ay, az
    );

    Serial.printf(
        "Acceleration magnitude: %.4f g\n",
        magnitude
    );

    Serial.printf(
        "Gyroscope magnitude: %.3f deg/s\n",
        gyroMagnitude
    );

    Serial.println("=====================================");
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
    Serial.println("SWIMMER 2 - RIGHT IMU NODE");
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

    calibrateGyroscope();

    mqttClient.setServer(MQTT_HOST, MQTT_PORT);
    mqttClient.setBufferSize(512);
    mqttClient.setKeepAlive(30);
    mqttClient.setSocketTimeout(3);

    startWiFi();

    lastSampleMicros = micros();

    Serial.println("[SYSTEM] Right node initialization complete");
}

// =====================================================
// 11. MAIN LOOP
// =====================================================

void loop() {

    uint32_t loopStart = micros();

    // ---------------------------------------------
    // 1. Measure loop-to-loop interval
    // ---------------------------------------------

    if (lastLoopCheckMicros != 0) {

        uint32_t loopGap = loopStart - lastLoopCheckMicros;

        if (loopGap > maxLoopGapUs) {
            maxLoopGapUs = loopGap;
        }
    }

    lastLoopCheckMicros = loopStart;

    // ---------------------------------------------
    // 2. Measure Wi-Fi maintenance duration
    // ---------------------------------------------

    uint32_t wifiStart = micros();

    maintainWiFi();

    uint32_t wifiDuration = micros() - wifiStart;

    wifiCallCount++;

    if (wifiDuration > maxWiFiFunctionUs) {
        maxWiFiFunctionUs = wifiDuration;
    }

    // ---------------------------------------------
    // 3. Measure MQTT maintenance duration
    // ---------------------------------------------

    uint32_t mqttStart = micros();

    maintainMQTT();

    uint32_t mqttDuration = micros() - mqttStart;

    mqttCallCount++;

    if (mqttDuration > maxMQTTFunctionUs) {
        maxMQTTFunctionUs = mqttDuration;
    }

    // ---------------------------------------------
    // 4. Check connection state changes
    // ---------------------------------------------

    bool currentWiFiState = (WiFi.status() == WL_CONNECTED);
    bool currentMQTTState = mqttClient.connected();

    if (currentWiFiState != previousWiFiState) {

        Serial.printf(
            "[EVENT] WiFi state changed: %s\n",
            currentWiFiState ? "CONNECTED" : "DISCONNECTED"
        );

        previousWiFiState = currentWiFiState;
    }

    if (currentMQTTState != previousMQTTState) {

        Serial.printf(
            "[EVENT] MQTT state changed: %s\n",
            currentMQTTState ? "CONNECTED" : "DISCONNECTED"
        );

        previousMQTTState = currentMQTTState;
    }

    if (!sensorReady) {
        return;
    }

    // ---------------------------------------------
    // 5. Sensor sampling
    // ---------------------------------------------

    uint32_t now = micros();

    uint32_t elapsed = now - lastSampleMicros;

    if (elapsed >= SAMPLE_INTERVAL_US) {

        if (elapsed >= 2 * SAMPLE_INTERVAL_US) {

            missedSampleDeadlines +=
                (elapsed / SAMPLE_INTERVAL_US) - 1;
        }

        if (elapsed > maxSampleGapUs) {
            maxSampleGapUs = elapsed;
        }

        lastSampleMicros = now;

        // -----------------------------------------
        // 6. Measure complete IMU + MQTT publishing
        // -----------------------------------------

        uint32_t imuStart = micros();

        readAndPublishIMU();

        uint32_t imuDuration = micros() - imuStart;

        imuCallCount++;

        if (imuDuration > maxIMUFunctionUs) {
            maxIMUFunctionUs = imuDuration;
        }

        diagnosticSamples++;
    }

    // ---------------------------------------------
    // 7. Five-second diagnostic report
    // ---------------------------------------------

    if (millis() - lastTimingReportMillis >= 5000UL) {

        lastTimingReportMillis = millis();

        Serial.println();
        Serial.println("========== RIGHT NODE DIAGNOSTICS ==========");

        Serial.printf(
            "WiFi connected: %s\n",
            currentWiFiState ? "YES" : "NO"
        );

        Serial.printf(
            "MQTT connected: %s\n",
            currentMQTTState ? "YES" : "NO"
        );

        Serial.printf(
            "Published: %lu | Dropped: %lu\n",
            (unsigned long)publishedCount,
            (unsigned long)droppedCount
        );

        Serial.println("--- Loop and sampling ---");

        Serial.printf(
            "Maximum loop gap: %lu us\n",
            (unsigned long)maxLoopGapUs
        );

        Serial.printf(
            "Maximum sample gap: %lu us\n",
            (unsigned long)maxSampleGapUs
        );

        Serial.printf(
            "Missed sample deadlines: %lu\n",
            (unsigned long)missedSampleDeadlines
        );

        Serial.printf(
            "Samples processed: %lu\n",
            (unsigned long)diagnosticSamples
        );

        Serial.println("--- Function execution times ---");

        Serial.printf(
            "Max WiFi function time: %lu us\n",
            (unsigned long)maxWiFiFunctionUs
        );

        Serial.printf(
            "Max MQTT function time: %lu us\n",
            (unsigned long)maxMQTTFunctionUs
        );

        Serial.printf(
            "Max IMU + publish time: %lu us\n",
            (unsigned long)maxIMUFunctionUs
        );

        Serial.println("--- Function call counts ---");

        Serial.printf(
            "WiFi calls: %lu | MQTT calls: %lu | IMU calls: %lu\n",
            (unsigned long)wifiCallCount,
            (unsigned long)mqttCallCount,
            (unsigned long)imuCallCount
        );

        Serial.println("--- Detailed operation timing ---");

        Serial.printf(
            "Maximum MPU6050 read time: %lu us\n",
            (unsigned long)maxMPUReadUs
        );

        Serial.printf(
            "Maximum MQTT publish time: %lu us\n",
            (unsigned long)maxMQTTPublishUs
        );

        Serial.printf(
            "MPU reads: %lu | MQTT publishes: %lu\n",
            (unsigned long)mpuReadCount,
            (unsigned long)mqttPublishCount
        );
        Serial.println("=============================================");

        // Reset interval measurements

        maxLoopGapUs = 0;
        maxSampleGapUs = 0;
        missedSampleDeadlines = 0;
        diagnosticSamples = 0;

        maxWiFiFunctionUs = 0;
        maxMQTTFunctionUs = 0;
        maxIMUFunctionUs = 0;

        wifiCallCount = 0;
        mqttCallCount = 0;
        imuCallCount = 0;

        maxMPUReadUs = 0;
        maxMQTTPublishUs = 0;

        mpuReadCount = 0;
        mqttPublishCount = 0;
    }
}
