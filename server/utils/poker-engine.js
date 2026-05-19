/**
 * 德州扑克核心引擎
 * 包含: 洗牌、发牌、牌型判断(7选5)、下注逻辑、边池计算
 */

// 牌面值
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];
const SUITS = ['s', 'h', 'd', 'c']; // 黑桃、红桃、方块、梅花

// 牌型等级 (从小到大)
const HAND_RANKS = {
  HIGH_CARD: 1,
  ONE_PAIR: 2,
  TWO_PAIR: 3,
  THREE_KIND: 4,
  STRAIGHT: 5,
  FLUSH: 6,
  FULL_HOUSE: 7,
  FOUR_KIND: 8,
  STRAIGHT_FLUSH: 9,
  ROYAL_FLUSH: 10
};

const HAND_NAMES = {
  [HAND_RANKS.HIGH_CARD]: '高牌',
  [HAND_RANKS.ONE_PAIR]: '一对',
  [HAND_RANKS.TWO_PAIR]: '两对',
  [HAND_RANKS.THREE_KIND]: '三条',
  [HAND_RANKS.STRAIGHT]: '顺子',
  [HAND_RANKS.FLUSH]: '同花',
  [HAND_RANKS.FULL_HOUSE]: '葫芦',
  [HAND_RANKS.FOUR_KIND]: '四条',
  [HAND_RANKS.STRAIGHT_FLUSH]: '同花顺',
  [HAND_RANKS.ROYAL_FLUSH]: '皇家同花顺'
};

class PokerEngine {
  /**
   * 创建一副新牌并洗牌 (Fisher-Yates洗牌算法)
   */
  static createDeck() {
    const deck = [];
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        deck.push(rank + suit);
      }
    }
    // Fisher-Yates 洗牌
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }

  /**
   * 解析牌 (获取牌面值和花色)
   */
  static parseCard(card) {
    const rank = card[0];
    const suit = card[1];
    return {
      rank,
      suit,
      rankValue: RANKS.indexOf(rank), // 0-12
      suitValue: SUITS.indexOf(suit)  // 0-3
    };
  }

  /**
   * 从7张牌中选5张，找出最大牌型
   * @param {string[]} holeCards - 2张手牌
   * @param {string[]} communityCards - 3-5张公共牌
   * @returns {object} - { rank, name, cards, kickers }
   */
  static evaluate7Cards(holeCards, communityCards) {
    if (!holeCards || holeCards.length !== 2) {
      throw new Error('必须提供2张手牌');
    }
    if (!communityCards || communityCards.length < 3) {
      throw new Error('必须至少提供3张公共牌');
    }

    const allCards = [...holeCards, ...communityCards];
    let bestHand = null;
    let bestRank = -1;

    // 从7张中选5张的所有组合 (C(7,5) = 21种)
    const combinations = this.getCombinations(allCards, 5);

    for (const fiveCards of combinations) {
      const result = this.evaluate5Cards(fiveCards);
      if (result.rank > bestRank) {
        bestRank = result.rank;
        bestHand = result;
      } else if (result.rank === bestRank) {
        // 同等级比较踢脚
        const compare = this.compareKickers(result.kickers, bestHand.kickers);
        if (compare > 0) {
          bestHand = result;
        }
      }
    }

    return bestHand;
  }

  /**
   * 评估5张牌的牌型
   */
  static evaluate5Cards(cards) {
    const parsed = cards.map(c => this.parseCard(c));
    const ranks = parsed.map(p => p.rankValue).sort((a, b) => b - a);
    const suits = parsed.map(p => p.suitValue);

    // 统计
    const rankCounts = {};
    const suitCounts = {};
    for (const p of parsed) {
      rankCounts[p.rankValue] = (rankCounts[p.rankValue] || 0) + 1;
      suitCounts[p.suitValue] = (suitCounts[p.suitValue] || 0) + 1;
    }

    const isFlush = Object.values(suitCounts).some(c => c >= 5);
    const isStraight = this.isStraight(ranks);

    // 皇家同花顺 / 同花顺
    if (isFlush && isStraight) {
      const straightRanks = this.getStraightRanks(ranks);
      if (straightRanks[0] === 12) { // A开头
        return { rank: HAND_RANKS.ROYAL_FLUSH, name: HAND_NAMES[HAND_RANKS.ROYAL_FLUSH], cards, kickers: straightRanks };
      }
      return { rank: HAND_RANKS.STRAIGHT_FLUSH, name: HAND_NAMES[HAND_RANKS.STRAIGHT_FLUSH], cards, kickers: straightRanks };
    }

    // 四条
    const fourKind = Object.entries(rankCounts).find(([k, v]) => v === 4);
    if (fourKind) {
      const fourRank = parseInt(fourKind[0]);
      const kicker = ranks.find(r => r !== fourRank);
      return { rank: HAND_RANKS.FOUR_KIND, name: HAND_NAMES[HAND_RANKS.FOUR_KIND], cards, kickers: [fourRank, fourRank, fourRank, fourRank, kicker] };
    }

    // 葫芦
    const threeKind = Object.entries(rankCounts).find(([k, v]) => v === 3);
    const pairs = Object.entries(rankCounts).filter(([k, v]) => v === 2);
    if (threeKind && pairs.length >= 1) {
      const threeRank = parseInt(threeKind[0]);
      // 找最大的对子
      const pairRanks = pairs.map(([k]) => parseInt(k)).sort((a, b) => b - a);
      return { rank: HAND_RANKS.FULL_HOUSE, name: HAND_NAMES[HAND_RANKS.FULL_HOUSE], cards, kickers: [threeRank, threeRank, threeRank, pairRanks[0], pairRanks[0]] };
    }

    // 同花
    if (isFlush) {
      const flushCards = parsed.filter(p => {
        const flushSuit = parseInt(Object.entries(suitCounts).find(([k, v]) => v >= 5)[0]);
        return p.suitValue === flushSuit;
      });
      const flushRanks = flushCards.map(p => p.rankValue).sort((a, b) => b - a);
      return { rank: HAND_RANKS.FLUSH, name: HAND_NAMES[HAND_RANKS.FLUSH], cards, kickers: flushRanks.slice(0, 5) };
    }

    // 顺子
    if (isStraight) {
      const straightRanks = this.getStraightRanks(ranks);
      return { rank: HAND_RANKS.STRAIGHT, name: HAND_NAMES[HAND_RANKS.STRAIGHT], cards, kickers: straightRanks };
    }

    // 三条
    if (threeKind) {
      const threeRank = parseInt(threeKind[0]);
      const kickers = ranks.filter(r => r !== threeRank).slice(0, 2);
      return { rank: HAND_RANKS.THREE_KIND, name: HAND_NAMES[HAND_RANKS.THREE_KIND], cards, kickers: [threeRank, threeRank, threeRank, ...kickers] };
    }

    // 两对
    if (pairs.length >= 2) {
      const pairRanks = pairs.map(([k]) => parseInt(k)).sort((a, b) => b - a);
      const kicker = ranks.find(r => r !== pairRanks[0] && r !== pairRanks[1]);
      return { rank: HAND_RANKS.TWO_PAIR, name: HAND_NAMES[HAND_RANKS.TWO_PAIR], cards, kickers: [pairRanks[0], pairRanks[0], pairRanks[1], pairRanks[1], kicker] };
    }

    // 一对
    if (pairs.length === 1) {
      const pairRank = parseInt(pairs[0][0]);
      const kickers = ranks.filter(r => r !== pairRank).slice(0, 3);
      return { rank: HAND_RANKS.ONE_PAIR, name: HAND_NAMES[HAND_RANKS.ONE_PAIR], cards, kickers: [pairRank, pairRank, ...kickers] };
    }

    // 高牌
    return { rank: HAND_RANKS.HIGH_CARD, name: HAND_NAMES[HAND_RANKS.HIGH_CARD], cards, kickers: ranks.slice(0, 5) };
  }

  /**
   * 判断是否为顺子
   */
  static isStraight(sortedRanks) {
    const unique = [...new Set(sortedRanks)].sort((a, b) => b - a);
    if (unique.length < 5) return false;
    // A-5 特殊顺子 (A作为1)
    if (unique.includes(12) && unique.includes(0) && unique.includes(1) && unique.includes(2) && unique.includes(3)) {
      return true;
    }
    for (let i = 0; i <= unique.length - 5; i++) {
      if (unique[i] - unique[i + 4] === 4) return true;
    }
    return false;
  }

  /**
   * 获取顺子的牌面值 (用于比较)
   */
  static getStraightRanks(sortedRanks) {
    const unique = [...new Set(sortedRanks)].sort((a, b) => b - a);
    // A-5 特殊顺子
    if (unique.includes(12) && unique.includes(0) && unique.includes(1) && unique.includes(2) && unique.includes(3)) {
      if (unique.indexOf(4) === -1 || unique[0] !== 12) {
        return [3, 2, 1, 0, -1]; // 5高顺子 (A=1)
      }
    }
    for (let i = 0; i <= unique.length - 5; i++) {
      if (unique[i] - unique[i + 4] === 4) {
        return [unique[i], unique[i + 1], unique[i + 2], unique[i + 3], unique[i + 4]];
      }
    }
    return unique.slice(0, 5);
  }

  /**
   * 获取组合 (从数组中选n个)
   */
  static getCombinations(arr, n) {
    const result = [];
    const combine = (start, path) => {
      if (path.length === n) {
        result.push([...path]);
        return;
      }
      for (let i = start; i < arr.length; i++) {
        path.push(arr[i]);
        combine(i + 1, path);
        path.pop();
      }
    };
    combine(0, []);
    return result;
  }

  /**
   * 比较踢脚
   * @returns 1: a>b, -1: a<b, 0: equal
   */
  static compareKickers(a, b) {
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      if (a[i] !== b[i]) return a[i] - b[i];
    }
    return 0;
  }

  /**
   * 比较两手牌的大小
   * @returns 1: handA赢, -1: handB赢, 0: 平局
   */
  static compareHands(handA, handB) {
    if (handA.rank !== handB.rank) {
      return handA.rank - handB.rank;
    }
    return this.compareKickers(handA.kickers, handB.kickers);
  }

  /**
   * 计算边池
   * @param {Array} players - [{seat, bet, isAllIn, isFolded, holeCards}]
   * @returns {Array} - [{amount, eligibleSeats}]
   */
  static calculateSidePots(players) {
    // 按下注金额排序 (从小到大)
    const sortedPlayers = [...players]
      .filter(p => !p.isFolded && p.bet > 0)
      .sort((a, b) => a.bet - b.bet);

    if (sortedPlayers.length === 0) return [];

    const sidePots = [];
    let processedBet = 0;

    for (let i = 0; i < sortedPlayers.length; i++) {
      const player = sortedPlayers[i];
      const currentBet = player.bet;
      const diff = currentBet - processedBet;

      if (diff > 0) {
        // 所有下注 >= currentBet 的玩家都有资格
        const eligibleSeats = sortedPlayers
          .filter(p => p.bet >= currentBet)
          .map(p => p.seat);

        const potAmount = diff * (sortedPlayers.length - i);
        sidePots.push({
          amount: potAmount,
          eligibleSeats,
          processedBet: currentBet
        });
        processedBet = currentBet;
      }
    }

    return sidePots;
  }

  /**
   * 确定赢家
   * @param {Array} players - [{seat, holeCards, isFolded}]
   * @param {Array} communityCards - 公共牌
   * @param {Array} sidePots - 边池
   * @returns {Array} - [{seat, winAmount, hand}]
   */
  static determineWinners(players, communityCards, sidePots) {
    // 未弃牌的玩家
    const activePlayers = players.filter(p => !p.isFolded && p.holeCards);

    // 评估每个玩家的牌
    const evaluatedPlayers = activePlayers.map(p => {
      const hand = this.evaluate7Cards(p.holeCards, communityCards);
      return { ...p, hand };
    });

    // 按牌型排序
    evaluatedPlayers.sort((a, b) => this.compareHands(b.hand, a.hand));

    // 分配奖金
    const winners = [];
    let winnerIndex = 0;

    for (const pot of sidePots) {
      // 在这个边池中有资格的玩家
      const eligibleWinners = evaluatedPlayers.filter(p => pot.eligibleSeats.includes(p.seat));
      if (eligibleWinners.length === 0) continue;

      const bestHand = eligibleWinners[0].hand;
      const potWinners = eligibleWinners.filter(p => this.compareHands(p.hand, bestHand) === 0);
      const share = Math.floor(pot.amount / potWinners.length);

      for (const pw of potWinners) {
        const existing = winners.find(w => w.seat === pw.seat);
        if (existing) {
          existing.winAmount += share;
        } else {
          winners.push({
            seat: pw.seat,
            winAmount: share,
            hand: pw.hand,
            holeCards: pw.holeCards
          });
        }
      }
    }

    return winners;
  }

  /**
   * 获取牌型名称
   */
  static getHandName(rank) {
    return HAND_NAMES[rank] || '未知';
  }

  /**
   * 生成6位房间号
   */
  static generateRoomCode() {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
  }

  /**
   * 获取下一个说话位置
   */
  static getNextActiveSeat(currentSeat, seats, players) {
    const numSeats = seats.length;
    for (let i = 1; i <= numSeats; i++) {
      const next = (currentSeat + i) % numSeats;
      const player = players.find(p => p.seat === seats[next] && !p.isFolded && !p.isAllIn);
      if (player) return seats[next];
    }
    return -1; // 没有活跃玩家
  }
}

module.exports = { PokerEngine, HAND_RANKS, HAND_NAMES, RANKS, SUITS };
