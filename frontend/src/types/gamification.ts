export interface EarnedBadge {
  badgeId: string;
  name: string;
  description: string;
  icon: string;
  earnedAt: string;
}

export interface PersonalRecords {
  longestDistanceMeters: number;
  maxVelocityMs: number;
  bestSymmetryScore: number;
  highestCadenceSPM: number;
  longestDurationSeconds: number;
}

export interface GamificationProfileData {
  swimmerId: number;
  athleteName: string;
  rankTitle: string;
  level: number;
  totalXP: number;
  currentLevelXP: number;
  nextLevelXP: number;
  totalDistanceMeters: number;
  totalDurationSeconds: number;
  totalSessions: number;
  streakDays: number;
  lastWorkoutDate?: string;
  badges: EarnedBadge[];
  personalRecords: PersonalRecords;
  updatedAt?: string;
}
