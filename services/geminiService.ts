import { GoogleGenAI, Type } from "@google/genai";
import { Player, MatchRecord, SkillLevel } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export interface SuggestedMatch {
  team1: [string, string]; // Player IDs
  team2: [string, string]; // Player IDs
  reasoning: string;
}

/**
 * Uses Gemini 2.5 Flash to generate the best possible matchup based on skills and history.
 */
export const getSmartMatchup = async (
  waitingPlayers: Player[],
  matchHistory: MatchRecord[]
): Promise<SuggestedMatch | null> => {
  
  if (waitingPlayers.length < 4) {
    return null;
  }

  // Simplify data to reduce token usage and help the model focus
  const playerData = waitingPlayers.map(p => ({
    id: p.id,
    name: p.name,
    level: p.level,
    gamesPlayed: p.gamesPlayed
  }));

  // Summarize recent pairings to avoid repetition
  const recentPairings = matchHistory.slice(-10).map(m => ({
    t1: m.team1.map(p => p.name).join('+'),
    t2: m.team2.map(p => p.name).join('+'),
  }));

  const prompt = `
    As a professional Badminton coach, select exactly 4 players from the waiting list to play a match.
    
    Waiting Players: ${JSON.stringify(playerData)}
    Recent Matches: ${JSON.stringify(recentPairings)}
    
    Objectives (in order of priority):
    1. Fairness: Select players who have played the FEWEST games (gamesPlayed).
    2. Skill Balance: Balance the teams so the match is competitive.
       - A+C vs B+B is acceptable.
       - Avoid A+A vs C+C.
    3. Variety: Try to pair people who haven't played together recently.
    
    Return the result in JSON format containing the IDs of the selected players.
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            team1: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Array containing exactly 2 Player IDs for Team 1"
            },
            team2: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Array containing exactly 2 Player IDs for Team 2"
            },
            reasoning: {
              type: Type.STRING,
              description: "Short explanation (in Thai) of why this match was chosen."
            }
          },
          required: ["team1", "team2", "reasoning"]
        }
      }
    });

    const jsonText = response.text;
    if (!jsonText) return null;
    
    const result = JSON.parse(jsonText) as SuggestedMatch;
    return result;

  } catch (error) {
    console.error("Gemini Matchmaking Error:", error);
    // Fallback can be handled by the UI or a simple randomizer
    return null;
  }
};

/**
 * Helper to calculate win rates or fun stats (Optional usage for analysis)
 */
export const analyzeSession = async (history: MatchRecord[]) => {
    // This could be expanded to generate a session summary
    return "Session analysis feature coming soon.";
}