export enum SkillLevel {
  A = 'A', // Expert
  B = 'B', // Intermediate
  C = 'C', // Beginner
}

export interface Player {
  id: string;
  name: string;
  level: SkillLevel;
  isActive: boolean; // Present today
  gamesPlayed: number;
}

export interface MatchPlayer extends Player {
  teamId: 1 | 2;
}

export interface ActiveMatch {
  courtId: number;
  team1: [Player, Player];
  team2: [Player, Player];
  startTime: number;
}

export interface MatchRecord {
  id: string;
  timestamp: number;
  team1: [Player, Player];
  team2: [Player, Player];
  scoreTeam1: number;
  scoreTeam2: number;
  durationMinutes: number;
}

export interface AIConfig {
  courtCount: number;
}