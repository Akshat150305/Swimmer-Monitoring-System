import axios from "axios";
import type { SessionRecord } from "../types/session";
import type { GamificationProfileData } from "../types/gamification";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:3000";

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
});

export const api = {
  // Swimmer Endpoints
  async getSwimmers() {
    const res = await apiClient.get("/api/swimmers");
    return res.data;
  },

  async getSwimmerLatest(id: number) {
    const res = await apiClient.get(`/api/swimmers/${id}/latest`);
    return res.data;
  },

  async getSwimmerQuality(id: number) {
    const res = await apiClient.get(`/api/swimmers/${id}/quality`);
    return res.data;
  },

  async getSwimmerPrediction(id: number) {
    const res = await apiClient.get(`/api/swimmers/${id}/prediction`);
    return res.data;
  },

  async getSwimmerKinematics(id: number) {
    const res = await apiClient.get(`/api/swimmers/${id}/kinematics`);
    return res.data;
  },

  async resetSwimmerKinematics(id: number) {
    const res = await apiClient.post(`/api/swimmers/${id}/kinematics/reset`);
    return res.data;
  },

  // Session Endpoints
  async getSessions(params?: { swimmerId?: number; status?: string; limit?: number }) {
    const res = await apiClient.get<{ success: boolean; total: number; count: number; sessions: SessionRecord[] }>(
      "/api/sessions",
      { params }
    );
    return res.data;
  },

  async getActiveSessions() {
    const res = await apiClient.get<{ success: boolean; count: number; sessions: SessionRecord[] }>(
      "/api/sessions/active"
    );
    return res.data;
  },

  async startSession(payload: {
    swimmerId: number;
    athleteName: string;
    poolLengthMeters: number;
    strokeType: string;
    notes?: string;
  }) {
    const res = await apiClient.post<{ success: boolean; message: string; session: SessionRecord }>(
      "/api/sessions/start",
      payload
    );
    return res.data;
  },

  async stopSession(sessionId: string) {
    const res = await apiClient.post<{ success: boolean; message: string; session: SessionRecord }>(
      `/api/sessions/${sessionId}/stop`
    );
    return res.data;
  },

  async deleteSession(sessionId: string) {
    const res = await apiClient.delete<{ success: boolean; message: string }>(
      `/api/sessions/${sessionId}`
    );
    return res.data;
  },

  async addSessionLabel(sessionId: string, label: {
    startTime: string;
    endTime: string;
    stroke: string;
    cadence?: number;
    rpe?: number;
    notes?: string;
  }) {
    const res = await apiClient.post<{ success: boolean; message: string; session: SessionRecord }>(
      `/api/sessions/${sessionId}/labels`,
      label
    );
    return res.data;
  },

  async deleteSessionLabel(sessionId: string, labelId: string) {
    const res = await apiClient.delete<{ success: boolean; message: string; session: SessionRecord }>(
      `/api/sessions/${sessionId}/labels/${labelId}`
    );
    return res.data;
  },

  async getSessionAIAnalysis(sessionId: string) {
    const res = await apiClient.get<{ success: boolean; analysis: import("../types/session").AIAnalysisResult }>(
      `/api/sessions/${sessionId}/ai-analysis`
    );
    return res.data;
  },

  async generateSessionAIAnalysis(sessionId: string, force: boolean = false) {
    const res = await apiClient.post<{ success: boolean; cached: boolean; analysis: import("../types/session").AIAnalysisResult }>(
      `/api/sessions/${sessionId}/ai-analysis`,
      { force }
    );
    return res.data;
  },

  getDatasetExportUrl(sessionId: string, format: "csv" | "json" = "csv", labeledOnly: boolean = true) {
    return `${API_BASE_URL}/api/sessions/${sessionId}/export-dataset?format=${format}&labeledOnly=${labeledOnly}`;
  },

  getExportUrl(swimmerId: number, sessionId?: string, format: "csv" | "json" = "csv") {
    let url = `${API_BASE_URL}/api/swimmers/${swimmerId}/export?format=${format}`;
    if (sessionId) {
      url += `&sessionId=${encodeURIComponent(sessionId)}`;
    }
    return url;
  },

  // Gamification Endpoints
  async getGamificationProfile(swimmerId: number = 2) {
    const res = await apiClient.get<{ success: boolean; profile: GamificationProfileData }>(
      `/api/gamification/${swimmerId}`
    );
    return res.data;
  },

  async recalculateGamification(swimmerId: number = 2) {
    const res = await apiClient.post<{ success: boolean; message: string; profile: GamificationProfileData }>(
      `/api/gamification/${swimmerId}/recalculate`
    );
    return res.data;
  },
};
