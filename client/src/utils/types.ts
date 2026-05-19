/**
 * 类型定义
 */

export interface User {
  id: number;
  nickname: string;
  avatar_url: string;
  chips: number;
  total_played: number;
  total_won: number;
  best_hand: string | null;
}

export interface Room {
  id: number;
  room_code: string;
  host_id: number;
  host_name: string;
  max_players: number;
  status: 'waiting' | 'playing' | 'paused' | 'finished' | 'disbanded';
  small_blind: number;
  big_blind: number;
  ante: number;
  buy_in_min: number;
  buy_in_max: number;
  think_time: number;
  is_password_protected: boolean;
  current_players: number;
  player_count?: number;
  created_at: string;
}

export interface Player {
  id: number;
  nickname: string;
  avatar_url: string;
  seat: number;
  status: 'waiting' | 'playing' | 'folded' | 'all_in' | 'left' | 'disconnected';
  current_chips: number;
  isHost: boolean;
  isDealer?: boolean;
  isSmallBlind?: boolean;
  isBigBlind?: boolean;
  isFolded?: boolean;
  isAllIn?: boolean;
  bet?: number;
  totalBet?: number;
  holeCards?: string[];
}

export interface GameState {
  roomId: number;
  phase: 'waiting' | 'preflop' | 'flop' | 'turn' | 'river' | 'showdown' | 'finished';
  handNumber: number;
  communityCards: string[];
  pot: number;
  sidePots: SidePot[];
  currentBet: number;
  currentSeat: number;
  dealerSeat: number;
  smallBlind: number;
  bigBlind: number;
  minRaise: number;
  players: GamePlayer[];
  winners: Winner[];
  actionHistory: GameAction[];
}

export interface GamePlayer {
  seat: number;
  userId: number;
  nickname: string;
  avatar: string;
  chips: number;
  bet: number;
  totalBet: number;
  isFolded: boolean;
  isAllIn: boolean;
  isDealer: boolean;
  isSmallBlind: boolean;
  isBigBlind: boolean;
  holeCards: string[] | null;
}

export interface SidePot {
  amount: number;
  eligibleSeats: number[];
}

export interface Winner {
  seat: number;
  winAmount: number;
  hand: {
    rank: number;
    name: string;
    kickers: number[];
  } | null;
  holeCards?: string[];
}

export interface GameAction {
  seat: number;
  action: string;
  amount: number;
  timestamp: number;
}

export interface RoomConfig {
  maxPlayers: number;
  smallBlind: number;
  bigBlind: number;
  ante: number;
  buyInMin: number;
  buyInMax: number;
  thinkTime: number;
}

export interface ChatMessage {
  userId: number;
  nickname: string;
  avatar: string;
  message: string;
  type: string;
  timestamp: number;
}
