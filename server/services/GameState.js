/**
 * 游戏状态管理器
 * 管理单局游戏的生命周期: 发牌 -> 翻牌前下注 -> 翻牌 -> 转牌 -> 河牌 -> 摊牌
 */

const { PokerEngine } = require('../utils/poker-engine');

const GAME_PHASES = {
  WAITING: 'waiting',       // 等待中
  PREFLOP: 'preflop',       // 翻牌前
  FLOP: 'flop',             // 翻牌 (3张公共牌)
  TURN: 'turn',             // 转牌 (第4张)
  RIVER: 'river',           // 河牌 (第5张)
  SHOWDOWN: 'showdown',     // 摊牌
  FINISHED: 'finished'      // 结束
};

const PLAYER_ACTIONS = {
  FOLD: 'fold',         // 弃牌
  CHECK: 'check',       // 过牌
  CALL: 'call',         // 跟注
  RAISE: 'raise',       // 加注
  ALL_IN: 'all_in',     // 全下
  BET: 'bet'            // 下注
};

class GameState {
  constructor(roomId, config = {}) {
    this.roomId = roomId;
    this.phase = GAME_PHASES.WAITING;
    this.deck = [];
    this.communityCards = [];
    this.pot = 0;
    this.sidePots = [];
    this.players = []; // { seat, userId, holeCards, chips, bet, isFolded, isAllIn, isDealer, isSmallBlind, isBigBlind }
    this.currentSeat = -1; // 当前行动座位
    this.dealerSeat = -1;
    this.smallBlindSeat = -1;
    this.bigBlindSeat = -1;
    this.lastRaiseSeat = -1;
    this.currentBet = 0; // 当前轮次最高下注额
    this.minRaise = config.bigBlind || 20;
    this.smallBlind = config.smallBlind || 10;
    this.bigBlind = config.bigBlind || 20;
    this.ante = config.ante || 0;
    this.thinkTime = config.thinkTime || 30;
    this.handNumber = 0;
    this.actionHistory = [];
    this.winners = [];
    this.timer = null;
    this.onStateChange = null; // 状态变更回调
    this.onActionRequired = null; // 需要行动回调
  }

  /**
   * 开始新一局
   */
  startNewHand(players, dealerSeat) {
    this.handNumber++;
    this.phase = GAME_PHASES.PREFLOP;
    this.deck = PokerEngine.createDeck();
    this.communityCards = [];
    this.pot = 0;
    this.sidePots = [];
    this.currentBet = 0;
    this.winners = [];
    this.actionHistory = [];

    // 设置玩家
    this.players = players.map((p, index) => ({
      ...p,
      holeCards: [],
      bet: 0,
      isFolded: false,
      isAllIn: false,
      totalBet: 0
    }));

    // 设置庄家、盲注位
    const numPlayers = this.players.length;
    this.dealerSeat = dealerSeat;
    this.smallBlindSeat = this.getNextSeat(dealerSeat);
    this.bigBlindSeat = this.getNextSeat(this.smallBlindSeat);

    // 发手牌 (每人2张)
    for (let i = 0; i < 2; i++) {
      for (const player of this.players) {
        player.holeCards.push(this.deck.pop());
      }
    }

    // 收取前注
    if (this.ante > 0) {
      for (const player of this.players) {
        const anteAmount = Math.min(this.ante, player.chips);
        player.chips -= anteAmount;
        player.bet = anteAmount;
        player.totalBet = anteAmount;
        this.pot += anteAmount;
        this.logAction(player.seat, 'ante', anteAmount);
      }
    }

    // 收取盲注
    const sbPlayer = this.players.find(p => p.seat === this.smallBlindSeat);
    if (sbPlayer) {
      const sbAmount = Math.min(this.smallBlind, sbPlayer.chips);
      sbPlayer.chips -= sbAmount;
      sbPlayer.bet = sbAmount;
      sbPlayer.totalBet = sbAmount;
      this.pot += sbAmount;
      if (sbAmount < this.smallBlind) sbPlayer.isAllIn = true;
      this.logAction(sbPlayer.seat, 'small_blind', sbAmount);
    }

    const bbPlayer = this.players.find(p => p.seat === this.bigBlindSeat);
    if (bbPlayer) {
      const bbAmount = Math.min(this.bigBlind, bbPlayer.chips);
      bbPlayer.chips -= bbAmount;
      bbPlayer.bet = bbAmount;
      bbPlayer.totalBet = bbAmount;
      this.pot += bbAmount;
      this.currentBet = bbAmount;
      if (bbAmount < this.bigBlind) bbPlayer.isAllIn = true;
      this.logAction(bbPlayer.seat, 'big_blind', bbAmount);
    }

    // 翻牌前: 从大盲下家开始
    this.currentSeat = this.getNextSeat(this.bigBlindSeat);
    this.lastRaiseSeat = this.bigBlindSeat;

    // 检查是否只剩一个活跃玩家
    if (this.getActivePlayers().length === 1) {
      this.autoFinish();
      return;
    }

    this.startTurnTimer();
    this.emitStateChange('hand_started');
    this.emitActionRequired(this.currentSeat);
  }

  /**
   * 处理玩家动作
   */
  processAction(seat, action, amount = 0) {
    const player = this.players.find(p => p.seat === seat);
    if (!player || player.isFolded || player.isAllIn) {
      return { success: false, error: '玩家不能行动' };
    }
    if (seat !== this.currentSeat) {
      return { success: false, error: '不是你的回合' };
    }

    this.clearTimer();

    const toCall = this.currentBet - player.bet;

    switch (action) {
      case 'fold':
        player.isFolded = true;
        this.logAction(seat, 'fold', 0);
        break;

      case 'check':
        if (toCall > 0) {
          return { success: false, error: '需要跟注才能过牌' };
        }
        this.logAction(seat, 'check', 0);
        break;

      case 'call':
        const callAmount = Math.min(toCall, player.chips);
        player.chips -= callAmount;
        player.bet += callAmount;
        player.totalBet += callAmount;
        this.pot += callAmount;
        if (player.chips === 0) player.isAllIn = true;
        this.logAction(seat, 'call', callAmount);
        break;

      case 'raise':
        if (amount < toCall + this.minRaise && player.chips > toCall + this.minRaise) {
          return { success: false, error: `加注至少为 ${this.currentBet + this.minRaise}` };
        }
        const raiseAmount = Math.min(amount, player.chips);
        player.chips -= raiseAmount;
        const newBet = player.bet + raiseAmount;
        const raiseSize = newBet - this.currentBet;
        player.bet = newBet;
        player.totalBet += raiseAmount;
        this.pot += raiseAmount;
        this.currentBet = newBet;
        if (raiseSize > this.minRaise) this.minRaise = raiseSize;
        if (player.chips === 0) player.isAllIn = true;
        this.lastRaiseSeat = seat;
        this.logAction(seat, 'raise', raiseAmount);
        break;

      case 'all_in':
        const allInAmount = player.chips;
        if (allInAmount <= 0) {
          return { success: false, error: '筹码不足' };
        }
        const newTotalBet = player.bet + allInAmount;
        if (newTotalBet > this.currentBet) {
          this.lastRaiseSeat = seat;
          const raiseSize = newTotalBet - this.currentBet;
          if (raiseSize > this.minRaise) this.minRaise = raiseSize;
        }
        player.chips = 0;
        player.bet = newTotalBet;
        player.totalBet += allInAmount;
        this.pot += allInAmount;
        this.currentBet = Math.max(this.currentBet, newTotalBet);
        player.isAllIn = true;
        this.logAction(seat, 'all_in', allInAmount);
        break;

      default:
        return { success: false, error: '未知动作' };
    }

    this.emitStateChange('action_processed', { seat, action, amount });

    // 检查是否只剩一个未弃牌玩家
    const activeNotFolded = this.players.filter(p => !p.isFolded);
    if (activeNotFolded.length === 1) {
      this.winners = [{ seat: activeNotFolded[0].seat, winAmount: this.pot, hand: null }];
      this.phase = GAME_PHASES.FINISHED;
      this.emitStateChange('hand_finished');
      return { success: true, phase: this.phase, winners: this.winners };
    }

    // 检查轮次是否结束
    if (this.isBettingRoundComplete()) {
      this.advancePhase();
    } else {
      this.currentSeat = this.getNextActiveSeat();
      this.startTurnTimer();
      this.emitActionRequired(this.currentSeat);
    }

    return { success: true, phase: this.phase, currentSeat: this.currentSeat };
  }

  /**
   * 检查下注轮次是否完成
   * (所有人都行动过，且下注额相等，或已全下/弃牌)
   */
  isBettingRoundComplete() {
    const activePlayers = this.players.filter(p => !p.isFolded);
    const allActed = activePlayers.every(p => {
      if (p.isAllIn) return true;
      if (this.phase === GAME_PHASES.PREFLOP && p.seat === this.bigBlindSeat && this.currentBet === this.bigBlind && this.lastRaiseSeat === this.bigBlindSeat) {
        // 大盲注特殊: 如果没有人加注，大盲还有选择权
        return p.seat !== this.currentSeat || this.actionHistory.some(a => a.seat === this.bigBlindSeat && ['raise', 'call', 'check'].includes(a.action));
      }
      return p.bet === this.currentBet || p.isAllIn;
    });

    // 所有人都下注相等或全下
    const betsEqual = activePlayers.every(p => p.isAllIn || p.isFolded || p.bet === this.currentBet);

    return allActed && betsEqual;
  }

  /**
   * 推进到下一下注阶段
   */
  advancePhase() {
    // 重置轮次下注
    for (const p of this.players) {
      p.totalBet += p.bet;
      p.bet = 0;
    }
    this.currentBet = 0;
    this.lastRaiseSeat = -1;
    this.minRaise = this.bigBlind;

    switch (this.phase) {
      case GAME_PHASES.PREFLOP:
        // 发翻牌 (3张)
        this.deck.pop(); // 烧牌
        this.communityCards.push(this.deck.pop(), this.deck.pop(), this.deck.pop());
        this.phase = GAME_PHASES.FLOP;
        this.currentSeat = this.getNextActiveSeat(this.smallBlindSeat - 1);
        break;

      case GAME_PHASES.FLOP:
        this.deck.pop();
        this.communityCards.push(this.deck.pop());
        this.phase = GAME_PHASES.TURN;
        this.currentSeat = this.getNextActiveSeat(this.smallBlindSeat - 1);
        break;

      case GAME_PHASES.TURN:
        this.deck.pop();
        this.communityCards.push(this.deck.pop());
        this.phase = GAME_PHASES.RIVER;
        this.currentSeat = this.getNextActiveSeat(this.smallBlindSeat - 1);
        break;

      case GAME_PHASES.RIVER:
        this.phase = GAME_PHASES.SHOWDOWN;
        this.handleShowdown();
        return;

      default:
        return;
    }

    this.emitStateChange('phase_changed', { phase: this.phase, communityCards: this.communityCards });

    // 检查是否只剩一个活跃玩家
    if (this.getActivePlayers().length <= 1) {
      this.handleShowdown();
      return;
    }

    this.startTurnTimer();
    this.emitActionRequired(this.currentSeat);
  }

  /**
   * 摊牌处理
   */
  handleShowdown() {
    this.clearTimer();

    // 计算边池
    const potData = this.players.map(p => ({
      seat: p.seat,
      bet: p.totalBet + p.bet,
      isAllIn: p.isAllIn,
      isFolded: p.isFolded,
      holeCards: p.holeCards
    }));
    this.sidePots = PokerEngine.calculateSidePots(potData);

    // 确定赢家
    const activePlayers = this.players.filter(p => !p.isFolded);
    if (activePlayers.length === 1) {
      this.winners = [{ seat: activePlayers[0].seat, winAmount: this.pot, hand: null }];
    } else {
      this.winners = PokerEngine.determineWinners(
        this.players.map(p => ({
          seat: p.seat,
          holeCards: p.holeCards,
          isFolded: p.isFolded
        })),
        this.communityCards,
        this.sidePots
      );
    }

    this.phase = GAME_PHASES.FINISHED;
    this.emitStateChange('hand_finished', { winners: this.winners, communityCards: this.communityCards });
  }

  /**
   * 自动完成 (只剩一个玩家时)
   */
  autoFinish() {
    this.clearTimer();
    const active = this.players.filter(p => !p.isFolded);
    if (active.length === 1) {
      this.winners = [{ seat: active[0].seat, winAmount: this.pot, hand: null }];
    }
    this.phase = GAME_PHASES.FINISHED;
    this.emitStateChange('hand_finished');
  }

  /**
   * 超时自动操作
   */
  handleTimeout() {
    const player = this.players.find(p => p.seat === this.currentSeat);
    if (!player) return;

    const toCall = this.currentBet - player.bet;

    // 智能默认操作:
    // 1. 如果不需要跟注 -> 过牌
    // 2. 如果需要跟注但筹码不足 -> 全下
    // 3. 如果需要跟注 -> 跟注
    if (toCall === 0) {
      this.processAction(this.currentSeat, 'check');
    } else if (toCall >= player.chips) {
      this.processAction(this.currentSeat, 'all_in');
    } else {
      this.processAction(this.currentSeat, 'call');
    }
  }

  /**
   * 开始回合计时器
   */
  startTurnTimer() {
    this.clearTimer();
    this.timer = setTimeout(() => {
      this.handleTimeout();
    }, this.thinkTime * 1000);
  }

  clearTimer() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  /**
   * 获取下一个活跃座位
   */
  getNextSeat(currentSeat) {
    const seats = this.players.map(p => p.seat).sort((a, b) => a - b);
    const idx = seats.indexOf(currentSeat);
    return seats[(idx + 1) % seats.length];
  }

  getNextActiveSeat(startSeat = this.currentSeat) {
    const seats = this.players.map(p => p.seat).sort((a, b) => a - b);
    let currentIdx = seats.indexOf(startSeat);
    for (let i = 1; i <= seats.length; i++) {
      const nextIdx = (currentIdx + i) % seats.length;
      const player = this.players.find(p => p.seat === seats[nextIdx] && !p.isFolded && !p.isAllIn);
      if (player) return seats[nextIdx];
    }
    return -1;
  }

  getActivePlayers() {
    return this.players.filter(p => !p.isFolded && !p.isAllIn);
  }

  logAction(seat, action, amount) {
    this.actionHistory.push({ seat, action, amount, timestamp: Date.now() });
  }

  emitStateChange(event, data = {}) {
    if (this.onStateChange) {
      this.onStateChange(event, { ...this.getPublicState(), ...data });
    }
  }

  emitActionRequired(seat) {
    if (this.onActionRequired) {
      const player = this.players.find(p => p.seat === seat);
      const toCall = this.currentBet - (player?.bet || 0);
      this.onActionRequired(seat, { toCall, minRaise: this.minRaise, thinkTime: this.thinkTime });
    }
  }

  /**
   * 获取公开状态 (发送给所有玩家)
   */
  getPublicState() {
    return {
      roomId: this.roomId,
      phase: this.phase,
      handNumber: this.handNumber,
      communityCards: this.communityCards,
      pot: this.pot,
      sidePots: this.sidePots,
      currentBet: this.currentBet,
      currentSeat: this.currentSeat,
      dealerSeat: this.dealerSeat,
      smallBlind: this.smallBlind,
      bigBlind: this.bigBlind,
      players: this.players.map(p => ({
        seat: p.seat,
        userId: p.userId,
        nickname: p.nickname,
        avatar: p.avatar,
        chips: p.chips,
        bet: p.bet,
        totalBet: p.totalBet,
        isFolded: p.isFolded,
        isAllIn: p.isAllIn,
        isDealer: p.seat === this.dealerSeat,
        isSmallBlind: p.seat === this.smallBlindSeat,
        isBigBlind: p.seat === this.bigBlindSeat,
        // 手牌只发给对应玩家 (由socket处理器过滤)
        holeCards: p.holeCards
      })),
      winners: this.winners,
      actionHistory: this.actionHistory
    };
  }

  /**
   * 序列化用于存储
   */
  serialize() {
    return {
      roomId: this.roomId,
      phase: this.phase,
      handNumber: this.handNumber,
      deck: this.deck,
      communityCards: this.communityCards,
      pot: this.pot,
      sidePots: this.sidePots,
      players: this.players,
      currentSeat: this.currentSeat,
      dealerSeat: this.dealerSeat,
      smallBlindSeat: this.smallBlindSeat,
      bigBlindSeat: this.bigBlindSeat,
      lastRaiseSeat: this.lastRaiseSeat,
      currentBet: this.currentBet,
      minRaise: this.minRaise,
      actionHistory: this.actionHistory,
      winners: this.winners
    };
  }

  /**
   * 反序列化恢复
   */
  static deserialize(data) {
    const gs = new GameState(data.roomId);
    Object.assign(gs, data);
    return gs;
  }

  destroy() {
    this.clearTimer();
  }
}

module.exports = { GameState, GAME_PHASES, PLAYER_ACTIONS };
