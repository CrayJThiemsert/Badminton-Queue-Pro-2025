import React, { useState, useEffect, useCallback } from 'react';
import { Trash2, UserPlus, Activity, History, Settings, Trophy, CheckCircle, Loader2, Users } from 'lucide-react';
import { Player, SkillLevel, ActiveMatch, MatchRecord } from './types';
import { PlayerCard } from './components/PlayerCard';
import { getSmartMatchup, SuggestedMatch } from './services/geminiService';

// --- Helper Components defined locally for cohesive file structure ---

interface ModalProps {
  children: React.ReactNode;
  onClose: () => void;
}

const Modal: React.FC<ModalProps> = ({ children, onClose }) => (
  <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
    <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden animate-in fade-in zoom-in duration-200">
      {children}
    </div>
    <div className="absolute inset-0 -z-10" onClick={onClose} />
  </div>
);

export default function App() {
  // --- State ---
  const [players, setPlayers] = useState<Player[]>(() => {
    const saved = localStorage.getItem('bqp_players');
    return saved ? JSON.parse(saved) : [];
  });
  
  const [courtCount, setCourtCount] = useState<number>(() => {
    const saved = localStorage.getItem('bqp_courts');
    return saved ? parseInt(saved) : 2;
  });

  const [activeMatches, setActiveMatches] = useState<ActiveMatch[]>(() => {
    const saved = localStorage.getItem('bqp_active');
    return saved ? JSON.parse(saved) : [];
  });

  const [matchHistory, setMatchHistory] = useState<MatchRecord[]>(() => {
    const saved = localStorage.getItem('bqp_history');
    return saved ? JSON.parse(saved) : [];
  });

  // UI States
  const [isAddPlayerOpen, setIsAddPlayerOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isFinishMatchOpen, setIsFinishMatchOpen] = useState<number | null>(null); // Stores courtId
  const [isGenerating, setIsGenerating] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState<{suggestion: SuggestedMatch, courtId: number} | null>(null);

  // Form States
  const [newPlayerName, setNewPlayerName] = useState('');
  const [newPlayerLevel, setNewPlayerLevel] = useState<SkillLevel>(SkillLevel.B);
  const [matchScore, setMatchScore] = useState({ t1: 0, t2: 0 });

  // --- Effects (Persistence) ---
  useEffect(() => { localStorage.setItem('bqp_players', JSON.stringify(players)); }, [players]);
  useEffect(() => { localStorage.setItem('bqp_courts', courtCount.toString()); }, [courtCount]);
  useEffect(() => { localStorage.setItem('bqp_active', JSON.stringify(activeMatches)); }, [activeMatches]);
  useEffect(() => { localStorage.setItem('bqp_history', JSON.stringify(matchHistory)); }, [matchHistory]);

  // --- Logic ---

  const addPlayer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlayerName.trim()) return;
    const newPlayer: Player = {
      id: Date.now().toString(),
      name: newPlayerName,
      level: newPlayerLevel,
      isActive: true,
      gamesPlayed: 0,
    };
    setPlayers([...players, newPlayer]);
    setNewPlayerName('');
    setIsAddPlayerOpen(false);
  };

  const deletePlayer = (id: string) => {
    if (confirm('ต้องการลบผู้เล่นนี้ใช่หรือไม่?')) {
      setPlayers(players.filter(p => p.id !== id));
    }
  };

  const togglePlayerStatus = (id: string) => {
    setPlayers(players.map(p => p.id === id ? { ...p, isActive: !p.isActive } : p));
  };

  const getPlayingPlayerIds = useCallback(() => {
    const ids = new Set<string>();
    activeMatches.forEach(m => {
      m.team1.forEach(p => ids.add(p.id));
      m.team2.forEach(p => ids.add(p.id));
    });
    return ids;
  }, [activeMatches]);

  const getWaitingPlayers = () => {
    const playingIds = getPlayingPlayerIds();
    return players.filter(p => p.isActive && !playingIds.has(p.id)).sort((a, b) => a.gamesPlayed - b.gamesPlayed);
  };

  const handleSmartMatch = async (courtId: number) => {
    const waiting = getWaitingPlayers();
    if (waiting.length < 4) {
      alert('ผู้เล่นไม่เพียงพอสำหรับจัดทีม (ต้องมีอย่างน้อย 4 คน)');
      return;
    }

    setIsGenerating(true);
    // Use AI
    const suggestion = await getSmartMatchup(waiting, matchHistory);
    
    setIsGenerating(false);

    if (suggestion) {
      setAiSuggestion({ suggestion, courtId });
    } else {
      // Fallback logic if AI fails or returns null
      alert('ระบบ AI ไม่สามารถจัดทีมได้ หรือมีข้อผิดพลาด (Fallback: Auto assign)');
      const selected = waiting.slice(0, 4);
      // Simple sort: 1&4 vs 2&3 to balance based on games played (rough heuristic) or just random
      startMatch(courtId, [selected[0], selected[3]], [selected[1], selected[2]]);
    }
  };

  const confirmAiMatch = () => {
    if (!aiSuggestion) return;
    const { suggestion, courtId } = aiSuggestion;
    
    // Explicitly type the map to ensure .get() returns Player | undefined, not string | Player | undefined
    const pMap = new Map<string, Player>(players.map(p => [p.id, p]));
    
    const t1p1 = pMap.get(suggestion.team1[0]);
    const t1p2 = pMap.get(suggestion.team1[1]);
    const t2p1 = pMap.get(suggestion.team2[0]);
    const t2p2 = pMap.get(suggestion.team2[1]);

    if (t1p1 && t1p2 && t2p1 && t2p2) {
        startMatch(courtId, [t1p1, t1p2], [t2p1, t2p2]);
    }
    setAiSuggestion(null);
  };

  const startMatch = (courtId: number, t1: Player[], t2: Player[]) => {
    const newMatch: ActiveMatch = {
      courtId,
      team1: [t1[0], t1[1]] as [Player, Player],
      team2: [t2[0], t2[1]] as [Player, Player],
      startTime: Date.now(),
    };
    setActiveMatches([...activeMatches.filter(m => m.courtId !== courtId), newMatch]);
  };

  const finishMatch = () => {
    if (isFinishMatchOpen === null) return;
    const match = activeMatches.find(m => m.courtId === isFinishMatchOpen);
    if (!match) return;

    const duration = Math.round((Date.now() - match.startTime) / 60000);
    
    const record: MatchRecord = {
      id: Date.now().toString(),
      timestamp: Date.now(),
      team1: match.team1,
      team2: match.team2,
      scoreTeam1: matchScore.t1,
      scoreTeam2: matchScore.t2,
      durationMinutes: duration,
    };

    // Update history
    setMatchHistory([record, ...matchHistory]);

    // Update players games played
    const playerIdsInMatch = new Set([...match.team1, ...match.team2].map(p => p.id));
    setPlayers(players.map(p => 
      playerIdsInMatch.has(p.id) ? { ...p, gamesPlayed: p.gamesPlayed + 1 } : p
    ));

    // Clear active match
    setActiveMatches(activeMatches.filter(m => m.courtId !== isFinishMatchOpen));
    setIsFinishMatchOpen(null);
    setMatchScore({ t1: 0, t2: 0 });
  };

  // --- Render Logic ---

  const renderCourt = (courtId: number) => {
    const match = activeMatches.find(m => m.courtId === courtId);

    return (
      <div key={courtId} className="bg-white rounded-2xl shadow border border-slate-200 overflow-hidden flex flex-col h-full">
        <div className="bg-slate-50 border-b border-slate-100 p-3 flex justify-between items-center">
          <h3 className="font-bold text-slate-700">คอร์ท {courtId}</h3>
          {match && (
            <span className="flex items-center gap-1 text-xs font-medium text-emerald-600 bg-emerald-50 px-2 py-1 rounded-full animate-pulse">
              <Activity size={12} /> กำลังแข่งขัน
            </span>
          )}
        </div>
        
        <div className="flex-1 p-4 flex flex-col justify-center min-h-[200px]">
          {match ? (
            <div className="space-y-4">
              {/* Team 1 */}
              <div className="bg-blue-50 p-3 rounded-xl border border-blue-100">
                <div className="text-xs text-blue-500 font-bold mb-2 uppercase tracking-wider">ทีม 1</div>
                <div className="space-y-2">
                   {match.team1.map(p => <PlayerCard key={p.id} player={p} variant="compact" />)}
                </div>
              </div>
              
              <div className="flex items-center justify-center text-slate-400 text-sm font-bold">VS</div>

              {/* Team 2 */}
              <div className="bg-orange-50 p-3 rounded-xl border border-orange-100">
                <div className="text-xs text-orange-500 font-bold mb-2 uppercase tracking-wider">ทีม 2</div>
                <div className="space-y-2">
                   {match.team2.map(p => <PlayerCard key={p.id} player={p} variant="compact" />)}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center text-slate-400 py-8">
              <div className="mx-auto w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mb-3">
                <Users className="w-8 h-8 text-slate-300" />
              </div>
              <p className="text-sm">คอร์ทว่าง</p>
            </div>
          )}
        </div>

        <div className="p-3 border-t border-slate-100 bg-slate-50">
          {match ? (
            <button 
              onClick={() => setIsFinishMatchOpen(courtId)}
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2 rounded-lg transition-colors flex items-center justify-center gap-2 shadow-sm"
            >
              <CheckCircle size={18} /> จบเกม / บันทึกผล
            </button>
          ) : (
            <button 
              onClick={() => handleSmartMatch(courtId)}
              disabled={isGenerating}
              className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-semibold py-2 rounded-lg transition-colors flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isGenerating ? <Loader2 className="animate-spin" size={18}/> : <Activity size={18} />}
              {isGenerating ? 'AI กำลังคิด...' : 'จัดทีมลงเล่น (AI)'}
            </button>
          )}
        </div>
      </div>
    );
  };

  const waitingPlayers = getWaitingPlayers();

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-indigo-600 p-2 rounded-lg">
              <Trophy className="text-white w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold text-slate-800 hidden sm:block">Badminton Queue Pro</h1>
          </div>
          
          <div className="flex items-center gap-3">
            <div className="text-sm text-slate-500 hidden sm:block">
              ผู้เล่นทั้งหมด: <span className="font-bold text-slate-800">{players.length}</span> | 
              รอคิว: <span className="font-bold text-indigo-600">{waitingPlayers.length}</span>
            </div>
            <button 
              onClick={() => setIsAddPlayerOpen(true)}
              className="bg-indigo-50 text-indigo-600 hover:bg-indigo-100 p-2 rounded-lg transition-colors"
            >
              <UserPlus size={20} />
            </button>
            <button 
              onClick={() => setIsSettingsOpen(true)}
              className="bg-slate-50 text-slate-600 hover:bg-slate-100 p-2 rounded-lg transition-colors"
            >
              <Settings size={20} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl mx-auto w-full p-4 grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left: Courts (Responsive Grid) */}
        <div className="lg:col-span-8 space-y-6">
          <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
            <Activity className="text-indigo-500" size={20} /> สนามแบดมินตัน
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Array.from({ length: courtCount }).map((_, i) => renderCourt(i + 1))}
          </div>

          {/* History Section (Bottom of left col on Desktop) */}
          <div className="mt-8">
             <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2 mb-4">
              <History className="text-indigo-500" size={20} /> ประวัติการแข่งขัน ({matchHistory.length})
            </h2>
            <div className="bg-white rounded-2xl shadow border border-slate-200 overflow-hidden">
              {matchHistory.length === 0 ? (
                <div className="p-8 text-center text-slate-400">ยังไม่มีประวัติการแข่งขัน</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-200">
                      <tr>
                        <th className="p-4">เวลา</th>
                        <th className="p-4">ทีม 1</th>
                        <th className="p-4 text-center">ผล</th>
                        <th className="p-4">ทีม 2</th>
                        <th className="p-4 text-right">ระยะเวลา</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {matchHistory.map(m => (
                        <tr key={m.id} className="hover:bg-slate-50">
                          <td className="p-4 text-slate-500">
                            {new Date(m.timestamp).toLocaleTimeString('th-TH', {hour: '2-digit', minute:'2-digit'})}
                          </td>
                          <td className="p-4">
                            <div className="flex flex-col">
                              {m.team1.map(p => <span key={p.id}>{p.name}</span>)}
                            </div>
                          </td>
                          <td className="p-4 text-center font-bold text-indigo-600">
                            {m.scoreTeam1} - {m.scoreTeam2}
                          </td>
                          <td className="p-4">
                             <div className="flex flex-col">
                              {m.team2.map(p => <span key={p.id}>{p.name}</span>)}
                            </div>
                          </td>
                          <td className="p-4 text-right text-slate-500">{m.durationMinutes} นาที</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Player Queue */}
        <div className="lg:col-span-4 flex flex-col h-[calc(100vh-6rem)] sticky top-20">
           <div className="bg-white rounded-2xl shadow border border-slate-200 flex flex-col h-full overflow-hidden">
             <div className="p-4 border-b border-slate-100 bg-slate-50">
                <h2 className="font-bold text-slate-800 flex items-center justify-between">
                  <span>คิวรอเล่น</span>
                  <span className="bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full text-xs">
                    {waitingPlayers.length} คน
                  </span>
                </h2>
                <p className="text-xs text-slate-500 mt-1">เรียงตามจำนวนเกมที่เล่นน้อยที่สุด</p>
             </div>
             <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {waitingPlayers.length === 0 ? (
                  <div className="text-center text-slate-400 py-10">
                    <Users className="mx-auto mb-2 opacity-50" />
                    ไม่มีผู้เล่นที่รอคิว
                  </div>
                ) : (
                  waitingPlayers.map(p => (
                    <PlayerCard 
                      key={p.id} 
                      player={p} 
                      onToggleStatus={togglePlayerStatus}
                      onDelete={deletePlayer}
                    />
                  ))
                )}
                
                {/* Inactive Players Section */}
                {players.some(p => !p.isActive) && (
                  <div className="mt-8 pt-4 border-t border-slate-100">
                    <h3 className="text-sm font-bold text-slate-400 mb-3 uppercase tracking-wider">พัก / ไม่พร้อมลง</h3>
                    <div className="space-y-3 opacity-60">
                       {players.filter(p => !p.isActive).map(p => (
                          <PlayerCard 
                            key={p.id} 
                            player={p} 
                            onToggleStatus={togglePlayerStatus}
                            onDelete={deletePlayer}
                          />
                       ))}
                    </div>
                  </div>
                )}
             </div>
           </div>
        </div>

      </main>

      {/* --- Modals --- */}

      {/* Add Player Modal */}
      {isAddPlayerOpen && (
        <Modal onClose={() => setIsAddPlayerOpen(false)}>
          <div className="p-6">
            <h3 className="text-xl font-bold text-slate-800 mb-4">เพิ่มผู้เล่นใหม่</h3>
            <form onSubmit={addPlayer} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">ชื่อเล่น</label>
                <input 
                  autoFocus
                  type="text" 
                  value={newPlayerName}
                  onChange={e => setNewPlayerName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                  placeholder="เช่น บอย, นุ่น, เอก"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">ระดับฝีมือ</label>
                <div className="grid grid-cols-3 gap-2">
                  {Object.values(SkillLevel).map(lvl => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setNewPlayerLevel(lvl)}
                      className={`py-2 border rounded-lg font-bold transition-all ${
                        newPlayerLevel === lvl 
                          ? 'bg-indigo-600 text-white border-indigo-600' 
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-500 mt-2">
                  A = เก่งมาก, B = ปานกลาง, C = มือใหม่
                </p>
              </div>
              <button 
                type="submit" 
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 rounded-lg mt-2"
              >
                บันทึก
              </button>
            </form>
          </div>
        </Modal>
      )}

      {/* Settings Modal */}
      {isSettingsOpen && (
        <Modal onClose={() => setIsSettingsOpen(false)}>
          <div className="p-6">
            <h3 className="text-xl font-bold text-slate-800 mb-4">ตั้งค่า</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">จำนวนคอร์ท</label>
                <div className="flex items-center gap-4">
                  <button 
                    onClick={() => setCourtCount(Math.max(1, courtCount - 1))}
                    className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center font-bold hover:bg-slate-200"
                  >-</button>
                  <span className="text-xl font-bold w-8 text-center">{courtCount}</span>
                  <button 
                    onClick={() => setCourtCount(courtCount + 1)}
                    className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center font-bold hover:bg-slate-200"
                  >+</button>
                </div>
              </div>
              <div className="pt-4 border-t border-slate-100">
                <button 
                   onClick={() => {
                     if(confirm('ลบข้อมูลทั้งหมด?')) {
                       localStorage.clear();
                       window.location.reload();
                     }
                   }}
                   className="text-red-600 text-sm flex items-center gap-2 hover:underline"
                >
                  <Trash2 size={16} /> ล้างข้อมูลทั้งหมด (Reset App)
                </button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Finish Match Modal */}
      {isFinishMatchOpen !== null && (
        <Modal onClose={() => setIsFinishMatchOpen(null)}>
          <div className="p-6">
            <h3 className="text-xl font-bold text-slate-800 mb-4 text-center">บันทึกผลการแข่งขัน</h3>
            <div className="flex justify-center items-center gap-6 mb-6">
              <div className="text-center">
                <div className="text-sm font-bold text-blue-600 mb-2">ทีม 1</div>
                <input 
                  type="number" 
                  value={matchScore.t1} 
                  onChange={e => setMatchScore({...matchScore, t1: parseInt(e.target.value) || 0})}
                  className="w-20 h-20 text-3xl text-center border-2 border-slate-200 rounded-2xl focus:border-blue-500 outline-none"
                />
              </div>
              <div className="text-2xl font-bold text-slate-300">-</div>
              <div className="text-center">
                <div className="text-sm font-bold text-orange-600 mb-2">ทีม 2</div>
                <input 
                  type="number" 
                  value={matchScore.t2} 
                  onChange={e => setMatchScore({...matchScore, t2: parseInt(e.target.value) || 0})}
                  className="w-20 h-20 text-3xl text-center border-2 border-slate-200 rounded-2xl focus:border-orange-500 outline-none"
                />
              </div>
            </div>
            <button 
              onClick={finishMatch}
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 rounded-lg"
            >
              บันทึกและจบเกม
            </button>
          </div>
        </Modal>
      )}

      {/* AI Suggestion Modal */}
      {aiSuggestion && (
        <Modal onClose={() => setAiSuggestion(null)}>
           <div className="p-6 bg-gradient-to-b from-white to-slate-50">
             <div className="flex items-center gap-2 mb-4 text-emerald-600">
                <Activity size={24} />
                <h3 className="text-xl font-bold">AI แนะนำคู่ที่เหมาะสม</h3>
             </div>
             
             <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm mb-4">
                <div className="flex justify-between items-center mb-4">
                    <div className="w-1/2 pr-2 border-r border-slate-100">
                        <div className="text-xs text-slate-400 uppercase font-bold mb-2">ทีม 1</div>
                        {aiSuggestion.suggestion.team1.map(id => {
                            const p = players.find(x => x.id === id);
                            return p ? <div key={id} className="font-semibold text-slate-700">{p.name} <span className="text-xs text-slate-400">({p.level})</span></div> : null
                        })}
                    </div>
                    <div className="w-1/2 pl-4">
                        <div className="text-xs text-slate-400 uppercase font-bold mb-2">ทีม 2</div>
                        {aiSuggestion.suggestion.team2.map(id => {
                            const p = players.find(x => x.id === id);
                            return p ? <div key={id} className="font-semibold text-slate-700">{p.name} <span className="text-xs text-slate-400">({p.level})</span></div> : null
                        })}
                    </div>
                </div>
                <div className="text-sm text-slate-600 bg-slate-50 p-3 rounded-lg italic">
                    "{aiSuggestion.suggestion.reasoning}"
                </div>
             </div>

             <div className="flex gap-3">
                 <button 
                   onClick={() => setAiSuggestion(null)}
                   className="flex-1 py-3 rounded-lg font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
                 >
                    ยกเลิก
                 </button>
                 <button 
                   onClick={confirmAiMatch}
                   className="flex-1 py-3 rounded-lg font-semibold bg-emerald-600 text-white hover:bg-emerald-700 shadow-lg shadow-emerald-200 transition-all"
                 >
                    ยืนยันเริ่มเกม
                 </button>
             </div>
           </div>
        </Modal>
      )}
    </div>
  );
}