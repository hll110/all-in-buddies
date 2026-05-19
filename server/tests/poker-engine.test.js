/**
 * 扑克引擎测试
 * 验证: 牌型判断、7选5、同花顺/皇家同花顺/四条等
 */

const { PokerEngine, HAND_RANKS } = require('../utils/poker-engine');

describe('PokerEngine', () => {
  describe('牌型判断', () => {
    test('皇家同花顺', () => {
      const hand = PokerEngine.evaluate5Cards(['As', 'Ks', 'Qs', 'Js', 'Ts']);
      expect(hand.rank).toBe(HAND_RANKS.ROYAL_FLUSH);
    });

    test('同花顺', () => {
      const hand = PokerEngine.evaluate5Cards(['9s', '8s', '7s', '6s', '5s']);
      expect(hand.rank).toBe(HAND_RANKS.STRAIGHT_FLUSH);
    });

    test('四条', () => {
      const hand = PokerEngine.evaluate5Cards(['Ah', 'Ad', 'Ac', 'As', 'Kh']);
      expect(hand.rank).toBe(HAND_RANKS.FOUR_KIND);
    });

    test('葫芦', () => {
      const hand = PokerEngine.evaluate5Cards(['Ah', 'Ad', 'Ac', 'Kh', 'Kd']);
      expect(hand.rank).toBe(HAND_RANKS.FULL_HOUSE);
    });

    test('同花', () => {
      const hand = PokerEngine.evaluate5Cards(['Ah', 'Kh', 'Qh', 'Jh', '9h']);
      expect(hand.rank).toBe(HAND_RANKS.FLUSH);
    });

    test('顺子', () => {
      const hand = PokerEngine.evaluate5Cards(['9s', '8d', '7c', '6h', '5s']);
      expect(hand.rank).toBe(HAND_RANKS.STRAIGHT);
    });

    test('A-5 特殊顺子 (最小顺子)', () => {
      const hand = PokerEngine.evaluate5Cards(['As', '2d', '3c', '4h', '5s']);
      expect(hand.rank).toBe(HAND_RANKS.STRAIGHT);
    });

    test('三条', () => {
      const hand = PokerEngine.evaluate5Cards(['Ah', 'Ad', 'Ac', 'Ks', 'Qh']);
      expect(hand.rank).toBe(HAND_RANKS.THREE_KIND);
    });

    test('两对', () => {
      const hand = PokerEngine.evaluate5Cards(['Ah', 'Ad', 'Ks', 'Kh', 'Qc']);
      expect(hand.rank).toBe(HAND_RANKS.TWO_PAIR);
    });

    test('一对', () => {
      const hand = PokerEngine.evaluate5Cards(['Ah', 'Ad', 'Ks', 'Qh', 'Jc']);
      expect(hand.rank).toBe(HAND_RANKS.ONE_PAIR);
    });

    test('高牌', () => {
      const hand = PokerEngine.evaluate5Cards(['Ah', 'Kd', 'Qc', 'Js', '9h']);
      expect(hand.rank).toBe(HAND_RANKS.HIGH_CARD);
    });
  });

  describe('7选5牌型判断', () => {
    test('从7张牌中选出皇家同花顺', () => {
      const result = PokerEngine.evaluate7Cards(
        ['As', 'Ks'],                           // 手牌
        ['Qs', 'Js', 'Ts', '2d', '3c']        // 公共牌
      );
      expect(result.rank).toBe(HAND_RANKS.ROYAL_FLUSH);
    });

    test('7张牌中有四条', () => {
      const result = PokerEngine.evaluate7Cards(
        ['Ah', 'Ad'],
        ['Ac', 'As', 'Kh', 'Qd', 'Js']
      );
      expect(result.rank).toBe(HAND_RANKS.FOUR_KIND);
    });

    test('公共牌组成葫芦，手牌弱', () => {
      const result = PokerEngine.evaluate7Cards(
        ['2d', '3c'],
        ['Ah', 'Ad', 'Ac', 'Kh', 'Kd']
      );
      expect(result.rank).toBe(HAND_RANKS.FULL_HOUSE);
    });

    test('同花 - 5张公共牌同色', () => {
      const result = PokerEngine.evaluate7Cards(
        ['2d', '3c'],
        ['Ah', 'Kh', 'Qh', 'Jh', '9h']
      );
      expect(result.rank).toBe(HAND_RANKS.FLUSH);
    });
  });

  describe('牌型比较', () => {
    test('皇家同花顺 > 同花顺', () => {
      const rf = PokerEngine.evaluate5Cards(['As', 'Ks', 'Qs', 'Js', 'Ts']);
      const sf = PokerEngine.evaluate5Cards(['9s', '8s', '7s', '6s', '5s']);
      expect(PokerEngine.compareHands(rf, sf)).toBeGreaterThan(0);
    });

    test('同花顺 > 四条', () => {
      const sf = PokerEngine.evaluate5Cards(['9s', '8s', '7s', '6s', '5s']);
      const fk = PokerEngine.evaluate5Cards(['Ah', 'Ad', 'Ac', 'As', 'Kh']);
      expect(PokerEngine.compareHands(sf, fk)).toBeGreaterThan(0);
    });

    test('四条A > 四条K', () => {
      const fa = PokerEngine.evaluate5Cards(['Ah', 'Ad', 'Ac', 'As', 'Kh']);
      const fk = PokerEngine.evaluate5Cards(['Kh', 'Kd', 'Kc', 'Ks', 'Ah']);
      expect(PokerEngine.compareHands(fa, fk)).toBeGreaterThan(0);
    });

    test('同花顺9高 > 同花顺8高', () => {
      const s9 = PokerEngine.evaluate5Cards(['9s', '8s', '7s', '6s', '5s']);
      const s8 = PokerEngine.evaluate5Cards(['8s', '7s', '6s', '5s', '4s']);
      expect(PokerEngine.compareHands(s9, s8)).toBeGreaterThan(0);
    });
  });

  describe('洗牌', () => {
    test('创建52张牌', () => {
      const deck = PokerEngine.createDeck();
      expect(deck.length).toBe(52);
    });

    test('牌不重复', () => {
      const deck = PokerEngine.createDeck();
      const unique = new Set(deck);
      expect(unique.size).toBe(52);
    });

    test('洗牌结果随机', () => {
      const d1 = PokerEngine.createDeck();
      const d2 = PokerEngine.createDeck();
      // 极大概率不同
      const same = d1.every((c, i) => c === d2[i]);
      expect(same).toBe(false);
    });
  });

  describe('边池计算', () => {
    test('全下玩家创建边池', () => {
      const players = [
        { seat: 0, bet: 1000, isAllIn: true, isFolded: false },
        { seat: 1, bet: 2000, isAllIn: false, isFolded: false },
        { seat: 2, bet: 2000, isAllIn: false, isFolded: false },
      ];
      const pots = PokerEngine.calculateSidePots(players);
      expect(pots.length).toBe(2);
      expect(pots[0].amount).toBe(3000); // 3人各1000
      expect(pots[1].amount).toBe(2000); // 2人各1000
    });

    test('弃牌玩家不参与边池', () => {
      const players = [
        { seat: 0, bet: 1000, isAllIn: true, isFolded: false },
        { seat: 1, bet: 2000, isAllIn: false, isFolded: true },
        { seat: 2, bet: 2000, isAllIn: false, isFolded: false },
      ];
      const pots = PokerEngine.calculateSidePots(players);
      // 弃牌玩家的下注进入主池
      expect(pots.length).toBeGreaterThan(0);
    });
  });
});
