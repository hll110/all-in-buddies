/**
 * 前端扑克工具函数
 */

const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];
const SUITS = ['s', 'h', 'd', 'c'];
const SUIT_SYMBOLS: Record<string, string> = { s: '♠', h: '♥', d: '♦', c: '♣' };
const SUIT_NAMES: Record<string, string> = { s: 'spade', h: 'heart', d: 'diamond', c: 'club' };

/**
 * 解析扑克牌
 */
export function parseCard(card: string): { rank: string; suit: string; symbol: string; color: string } {
  const rank = card[0];
  const suit = card[1];
  return {
    rank,
    suit,
    symbol: SUIT_SYMBOLS[suit] || suit,
    color: suit === 'h' || suit === 'd' ? 'red' : 'black'
  };
}

/**
 * 获取牌的显示名称
 */
export function getCardDisplay(card: string): string {
  const { rank, symbol } = parseCard(card);
  const rankNames: Record<string, string> = {
    T: '10', J: 'J', Q: 'Q', K: 'K', A: 'A'
  };
  return `${rankNames[rank] || rank}${symbol}`;
}

/**
 * 获取牌型名称
 */
export function getHandRankName(rank: number): string {
  const names: Record<number, string> = {
    1: '高牌',
    2: '一对',
    3: '两对',
    4: '三条',
    5: '顺子',
    6: '同花',
    7: '葫芦',
    8: '四条',
    9: '同花顺',
    10: '皇家同花顺'
  };
  return names[rank] || '未知';
}

/**
 * 获取阶段名称
 */
export function getPhaseName(phase: string): string {
  const names: Record<string, string> = {
    waiting: '等待中',
    preflop: '翻牌前',
    flop: '翻牌',
    turn: '转牌',
    river: '河牌',
    showdown: '摊牌',
    finished: '已结束'
  };
  return names[phase] || phase;
}

/**
 * 格式化筹码显示
 */
export function formatChips(amount: number): string {
  if (amount >= 10000) {
    return (amount / 10000).toFixed(1) + '万';
  }
  if (amount >= 1000) {
    return (amount / 1000).toFixed(1) + 'k';
  }
  return amount.toString();
}

/**
 * 格式化下注额
 */
export function formatBet(amount: number): string {
  if (amount === 0) return '';
  return formatChips(amount);
}

/**
 * 生成6位房间号
 */
export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

/**
 * 计算座位角度 (环形布局)
 */
export function getSeatPosition(seat: number, totalSeats: number = 9, mySeat: number = 0): { angle: number; x: number; y: number } {
  // 将我方座位固定在底部中央
  const adjustedSeat = (seat - mySeat + totalSeats) % totalSeats;
  const angle = (adjustedSeat / totalSeats) * 360 - 90; // -90度从顶部开始
  const rad = (angle * Math.PI) / 180;
  const radius = 42; // 半径百分比
  const x = 50 + radius * Math.cos(rad);
  const y = 50 + radius * Math.sin(rad);
  return { angle, x, y };
}

/**
 * 判断是否可以执行某操作
 */
export function canPerformAction(action: string, gameState: any, mySeat: number): boolean {
  if (!gameState || gameState.currentSeat !== mySeat) return false;
  const me = gameState.players.find((p: any) => p.seat === mySeat);
  if (!me || me.isFolded || me.isAllIn) return false;

  const toCall = gameState.currentBet - me.bet;

  switch (action) {
    case 'fold': return true;
    case 'check': return toCall === 0;
    case 'call': return toCall > 0 && me.chips >= toCall;
    case 'raise': return me.chips > toCall;
    case 'all_in': return me.chips > 0;
    default: return false;
  }
}

/**
 * 计算倒计时进度
 */
export function getCountdownProgress(elapsed: number, total: number): number {
  return Math.max(0, Math.min(1, 1 - elapsed / total));
}
