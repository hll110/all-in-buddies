<template>
  <div class="game-table">
    <!-- 牌桌背景 -->
    <div class="table-surface">
      <!-- 中央区域 -->
      <div class="table-center">
        <!-- 底池 -->
        <div class="pot-display">
          <div class="pot-amount text-gold font-bold">
            \u{1F4B0} {{ formatChips(gameState?.pot || 0) }}
          </div>
          <!-- 边池 -->
          <div v-if="gameState?.sidePots?.length" class="side-pots">
            <span v-for="(sp, i) in gameState.sidePots" :key="i" class="side-pot">
              边池{{ i + 1 }}: {{ formatChips(sp.amount) }}
            </span>
          </div>
        </div>

        <!-- 公共牌 -->
        <div class="community-cards" :class="{ 'dealing': isDealing }">
          <PokerCard
            v-for="(card, i) in displayedCommunityCards"
            :key="i"
            :card="card"
            face-up
            size="lg"
            :highlighted="isWinnerCard(card)"
            :is-winner="!!gameState?.winners?.length"
            :style="{ animationDelay: `${i * 0.2}s` }"
            class="animate-deal"
          />
          <!-- 空位 -->
          <div
            v-for="i in (5 - displayedCommunityCards.length)"
            :key="`empty-${i}`"
            class="card-placeholder"
          />
        </div>

        <!-- 阶段信息 -->
        <div class="phase-info">
          <span class="phase-name">{{ getPhaseName(gameState?.phase || 'waiting') }}</span>
          <span v-if="gameState?.handNumber" class="hand-number">第{{ gameState.handNumber }}手</span>
        </div>
      </div>

      <!-- 玩家座位 (环形布局) -->
      <PlayerSeat
        v-for="player in positionedPlayers"
        :key="player.seat"
        v-bind="player"
        :is-my-turn="gameState?.currentSeat === player.seat"
        :think-time="gameState?.thinkTime || 30"
        @click="onSeatClick(player.seat)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { formatChips, getPhaseName } from '../utils/poker';
import type { GameState, GamePlayer } from '../utils/types';

const props = defineProps<{
  gameState: GameState | null;
  mySeat: number;
}>();

const emit = defineEmits<{
  seatClick: [seat: number];
}>();

const isDealing = computed(() => {
  return ['flop', 'turn', 'river'].includes(props.gameState?.phase || '');
});

const displayedCommunityCards = computed(() => {
  return props.gameState?.communityCards || [];
});

const positionedPlayers = computed(() => {
  if (!props.gameState) return [];
  const players = props.gameState.players;
  const totalSeats = 9;

  return players.map((p, i) => {
    // 计算环形位置
    const adjustedSeat = (p.seat - props.mySeat + totalSeats) % totalSeats;
    let x: number, y: number;

    // 座位布局: 底部(0度)开始，顺时针排列
    switch (adjustedSeat) {
      case 0: x = 50; y = 88; break; // 底部中央 (我)
      case 1: x = 75; y = 78; break;
      case 2: x = 90; y = 55; break;
      case 3: x = 90; y = 30; break;
      case 4: x = 75; y = 12; break;
      case 5: x = 50; y = 8; break; // 顶部中央
      case 6: x = 25; y = 12; break;
      case 7: x = 10; y = 30; break;
      case 8: x = 10; y = 55; break;
      default: x = 50; y = 88;
    }

    return {
      seat: p.seat,
      nickname: p.nickname,
      avatar: p.avatar,
      chips: p.chips,
      bet: p.bet,
      isDealer: p.isDealer,
      isSmallBlind: p.isSmallBlind,
      isBigBlind: p.isBigBlind,
      isFolded: p.isFolded,
      isAllIn: p.isAllIn,
      isWinner: props.gameState?.winners?.some(w => w.seat === p.seat) || false,
      winAmount: props.gameState?.winners?.find(w => w.seat === p.seat)?.winAmount,
      isActive: !p.isFolded && p.chips > 0,
      x,
      y,
    };
  });
});

function isWinnerCard(card: string): boolean {
  // 简化: 摊牌阶段高亮
  return props.gameState?.phase === 'showdown' || props.gameState?.phase === 'finished';
}

function onSeatClick(seat: number) {
  emit('seatClick', seat);
}
</script>

<style scoped>
.game-table {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.table-surface {
  position: relative;
  width: 96%;
  height: 80%;
  border-radius: 50%;
  background: radial-gradient(ellipse at center, #2e7d32 0%, #1b5e20 40%, #0d3b10 80%, #0a2810 100%);
  border: 0.06rem solid rgba(255, 215, 0, 0.3);
  box-shadow:
    inset 0 0 0.8rem rgba(0, 0, 0, 0.6),
    inset 0 0 0.2rem rgba(255, 215, 0, 0.1),
    0 0 0.4rem rgba(0, 0, 0, 0.8),
    0 0 0.1rem rgba(255, 215, 0, 0.2);
  display: flex;
  align-items: center;
  justify-content: center;
}

.table-center {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.2rem;
  z-index: 2;
}

.pot-display {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.04rem;
}

.pot-amount {
  font-size: var(--font-size-lg);
  text-shadow: 0 0.02rem 0.04rem rgba(0, 0, 0, 0.5);
}

.side-pots {
  display: flex;
  gap: 0.1rem;
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
}

.community-cards {
  display: flex;
  gap: 0.06rem;
  align-items: center;
}

.card-placeholder {
  width: 1rem;
  height: 1.4rem;
  border-radius: 0.08rem;
  background: rgba(0, 0, 0, 0.3);
  border: 0.02rem dashed rgba(255, 255, 255, 0.15);
}

.phase-info {
  display: flex;
  gap: 0.15rem;
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.phase-name {
  font-weight: 600;
}

.hand-number {
  color: var(--color-text-muted);
}
</style>
