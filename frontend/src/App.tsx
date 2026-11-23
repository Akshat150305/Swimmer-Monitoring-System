import { useState } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useTelemetry } from "./hooks/useTelemetry";
import { Layout } from "./components/Layout";
import { Overview } from "./pages/Overview";
import { Swimmers } from "./pages/Swimmers";
import { Analytics } from "./pages/Analytics";
import { SessionHistory } from "./pages/SessionHistory";
import { SwimmingIntelligence } from "./pages/SwimmingIntelligence";
import { AIPerformance } from "./pages/AIPerformance";
import { Gamification } from "./pages/Gamification";
import { Settings } from "./pages/Settings";
import type { TelemetryContextType } from "./types/context";

function AppContent() {
  const telemetry = useTelemetry();
  const [strokeLengthCalibration, setStrokeLengthCalibration] = useState<number | null>(null);
  const [chartWindowPoints, setChartWindowPoints] = useState<number>(120);

  const contextValue: TelemetryContextType = {
    ...telemetry,
    strokeLengthCalibration,
    setStrokeLengthCalibration,
    chartWindowPoints,
    setChartWindowPoints,
  };

  return (
    <Routes>
      <Route
        element={
          <Layout
            connected={telemetry.connected}
            lastUpdated={telemetry.lastUpdated}
            detectionEvents={telemetry.detectionEvents}
            telemetryContext={contextValue}
          />
        }
      >
        <Route index element={<Overview />} />
        <Route path="swimmers" element={<Swimmers />} />
        <Route path="analytics" element={<Analytics />} />
        <Route path="history" element={<SessionHistory />} />
        <Route path="intelligence" element={<SwimmingIntelligence />} />
        <Route path="ai" element={<AIPerformance />} />
        <Route path="gamification" element={<Gamification />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AppContent />
    </BrowserRouter>
  );
}

export default App;
