import React from 'react';
import { Player, SkillLevel } from '../types';

interface PlayerCardProps {
  player: Player;
  onToggleStatus?: (id: string) => void;
  onDelete?: (id: string) => void;
  variant?: 'compact' | 'full';
}

const levelColors = {
  [SkillLevel.A]: 'bg-red-100 text-red-800 border-red-200',
  [SkillLevel.B]: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  [SkillLevel.C]: 'bg-green-100 text-green-800 border-green-200',
};

export const PlayerCard: React.FC<PlayerCardProps> = ({ player, onToggleStatus, onDelete, variant = 'full' }) => {
  if (variant === 'compact') {
    return (
      <div className={`flex items-center justify-between p-2 rounded-lg border ${levelColors[player.level]} mb-1`}>
        <span className="font-semibold text-sm truncate">{player.name}</span>
        <span className="text-xs font-bold opacity-75 px-1">Level {player.level}</span>
      </div>
    );
  }

  return (
    <div className="relative group bg-white border border-slate-200 rounded-xl p-4 shadow-sm hover:shadow-md transition-all duration-200">
      <div className="flex justify-between items-start">
        <div>
          <h3 className="font-bold text-slate-800 text-lg">{player.name}</h3>
          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${levelColors[player.level]} mt-1`}>
            ระดับ {player.level}
          </span>
        </div>
        <div className="text-right">
          <div className="text-xs text-slate-500">เล่นแล้ว</div>
          <div className="text-xl font-bold text-indigo-600">{player.gamesPlayed}</div>
        </div>
      </div>
      
      <div className="mt-3 flex gap-2">
        {onToggleStatus && (
          <button 
            onClick={() => onToggleStatus(player.id)}
            className={`flex-1 text-xs py-1.5 rounded font-medium transition-colors ${
              player.isActive 
                ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200' 
                : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
            }`}
          >
            {player.isActive ? 'พร้อมเล่น' : 'พัก/ไม่มา'}
          </button>
        )}
        {onDelete && (
          <button 
            onClick={() => onDelete(player.id)}
            className="px-3 py-1.5 text-xs rounded font-medium bg-red-50 text-red-600 hover:bg-red-100 transition-colors opacity-0 group-hover:opacity-100"
          >
            ลบ
          </button>
        )}
      </div>
    </div>
  );
};