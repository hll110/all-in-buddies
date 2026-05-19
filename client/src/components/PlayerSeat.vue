<template>
  <div
    class="player-seat"
    :class="{
      'is-active': isActive,
      'is-dealer': isDealer,
      'is-folded': isFolded,
      'is-all-in': isAllIn,
      'is-winner': isWinner,
      'is-my-turn': isMyTurn,
      'is-disconnected': isDisconnected,
    }"
    :style="seatStyle"
  >
    <!-- 头像区域 -->
    <div class="seat-avatar-wrapper">
      <div class="seat-avatar">
        <img v-if="avatar" :src="avatar" :alt="nickname" />
        <div v-else class="avatar-default">{{ nickname?.[0] || '?' }}</div>
      </div>
      <!-- 状态标记 -->
      <div v-if="isDealer" class="seat-badge dealer-badge">D</div>
      <div v-if="isSmallBlind" class="seat-badge sb-badge">SB</div>
      <div v-if="isBigBlind" class="seat-badge bb-badge">BB</div>
      <div v-if="isDisconnected" class="seat-badge disconnect-badge">
        <span class="disconnect-icon">!</span>
      </div>
    </div>

    <!-- 信息 -->
    <div class="seat-info">
      <div class="seat-name truncate">{{ nickname }}</div>
      <div class="seat-chips" :class="{ 'text-gold': chips > 0 }">
        {{ formatChips(chips) }}
      </div>
    </div>

    <!-- 下注筹码 -->
    <div v-if="bet > 0" class="seat-bet" :class="{ 'all-in': isAllIn }">
      <div class="bet-chip"></div>
      <span class="bet-amount">{{ formatChips(bet) }}</span>
    </div>

    <!-- 倒计时 -->
    <div v-if="isMyTurn && timeLeft > 0" class="countdown-ring">
      <svg class="countdown-svg" viewBox="0 0 36 36">
        <circle
          class="countdown-bg"
          cx="18" cy="18" r="16"
          fill="none" stroke="rgba(255,255,255,0.1)" stroke-width="2"
        />
        <circle
          class="countdown-progress"
          cx="18" cy="18" r="16"
          fill="none"
          stroke="#ffd700"
          stroke-width="2"
          stroke-linecap="round"
          :stroke-dasharray="`${timeProgress} ${100 - timeProgress}`"
          transform="rotate(-90 18 18)"
        />
      </svg>
      <span class="countdown-text">{{ timeLeft }}</span>
    </div>

    <!-- 赢家标记 -->
    <div v-if="isWinner" class="winner-badge">
      <span class="winner-icon">\u{1F3C6}</span>
      <span v-if="winAmount" class="win-amount">+{{ formatChips(winAmount) }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch, onUnmounted } from 'vue';
import { formatChips } from '../utils/poker';

const props = defineProps<{
  seat: number;
  nickname: string;
  avatar?: string;
  chips: number;
  bet: number;
  isDealer?: boolean;
  isSmallBlind?: boolean;
  isBigBlind?: boolean;
  isFolded?: boolean;
  isAllIn?: boolean;
  isWinner?: boolean;
  isMyTurn?: boolean;
  isDisconnected?: boolean;
  isActive?: boolean;
  winAmount?: number;
  thinkTime?: number;
  x?: number;
  y?: number;
}>();

const timeLeft = ref(0);
const timeProgress = ref(100);
let timer: ReturnType<typeof setInterval> | null = null;

const isActive = computed(() => props.isActive ?? true);

const seatStyle = computed(() => ({
  left: props.x !== undefined ? `${props.x}%` : undefined,
  top: props.y !== undefined ? `${props.y}%` : undefined,
  transform: props.x !== undefined ? 'translate(-50%, -50%)' : undefined,
  position: props.x !== undefined ? 'absolute' : 'relative',
}));

watch(() => props.isMyTurn, (val) => {
  if (val) {
    startCountdown();
  } else {
    stopCountdown();
  }
});

function startCountdown() {
  stopCountdown();
  timeLeft.value = props.thinkTime || 30;
  const total = timeLeft.value;
  timer = setInterval(() => {
    timeLeft.value--;
    timeProgress.value = (timeLeft.value / total) * 100;
    if (timeLeft.value <= 0) {
      stopCountdown();
    }
  }, 1000);
}

function stopCountdown() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
  timeLeft.value = 0;
  timeProgress.value = 100;
}

onUnmounted(() => {
  stopCountdown();
});
</script>

<style scoped>
.player-seat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.06rem;
  padding: 0.06rem;
  transition: all 0.3s ease;
  min-width: 1rem;
}

.seat-avatar-wrapper {
  position: relative;
  width: 0.8rem;
  height: 0.8rem;
}

.seat-avatar {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  overflow: hidden;
  border: 0.03rem solid rgba(255, 255, 255, 0.2);
  background: linear-gradient(135deg, #374151, #1f2937);
  display: flex;
  align-items: center;
  justify-content: center;
}

.seat-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.avatar-default {
  font-size: 0.32rem;
  color: var(--color-text-secondary);
  font-weight: 700;
}

.is-active .seat-avatar {
  border-color: rgba(255, 215, 0, 0.5);
}

.is-my-turn .seat-avatar {
  border-color: #ffd700;
  box-shadow: 0 0 0.1rem rgba(255, 215, 0, 0.6);
  animation: pulse-glow 1.5s ease-in-out infinite;
}

.seat-badge {
  position: absolute;
  width: 0.28rem;
  height: 0.28rem;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.14rem;
  font-weight: 700;
  color: #fff;
  top: -0.04rem;
  right: -0.04rem;
}

.dealer-badge { background: #2196f3; }
.sb-badge { background: #ff9800; font-size: 0.1rem; }
.bb-badge { background: #f44336; font-size: 0.1rem; }
.disconnect-badge { background: #9e9e9e; }

.seat-info {
  text-align: center;
  min-width: 0;
}

.seat-name {
  font-size: var(--font-size-xs);
  color: var(--color-text-primary);
  font-weight: 600;
  max-width: 1.2rem;
}

.seat-chips {
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
  font-weight: 500;
}

.is-folded {
  opacity: 0.4;
}

.is-folded .seat-avatar {
  filter: grayscale(1);
}

.is-all-in .seat-chips {
  color: #ff6b6b;
  font-weight: 700;
}

.seat-bet {
  position: absolute;
  display: flex;
  align-items: center;
  gap: 0.04rem;
  padding: 0.04rem 0.1rem;
  background: rgba(0, 0, 0, 0.8);
  border-radius: var(--radius-sm);
  font-size: var(--font-size-xs);
  color: #ffd700;
}

.seat-bet .bet-chip {
  width: 0.16rem;
  height: 0.16rem;
  border-radius: 50%;
  background: linear-gradient(145deg, #ffd700, #ff8f00);
}

.seat-bet.all-in {
  color: #ff6b6b;
  font-weight: 700;
}

.countdown-ring {
  position: absolute;
  top: -0.1rem;
  left: -0.1rem;
  width: 1rem;
  height: 1rem;
  pointer-events: none;
}

.countdown-svg {
  width: 100%;
  height: 100%;
}

.countdown-progress {
  transition: stroke-dasharray 1s linear;
}

.countdown-text {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  font-size: 0.2rem;
  font-weight: 700;
  color: #ffd700;
}

.winner-badge {
  position: absolute;
  top: -0.2rem;
  display: flex;
  align-items: center;
  gap: 0.04rem;
  padding: 0.04rem 0.12rem;
  background: linear-gradient(135deg, #ffd700, #ff8f00);
  border-radius: var(--radius-full);
  animation: float-up 2s ease-out forwards;
}

.winner-icon {
  font-size: 0.24rem;
}

.win-amount {
  font-size: 0.18rem;
  font-weight: 700;
  color: #1a1a1a;
}

@keyframes pulse-glow {
  0%, 100% { box-shadow: 0 0 0.1rem rgba(255, 215, 0, 0.4); }
  50% { box-shadow: 0 0 0.2rem rgba(255, 215, 0, 0.8); }
}

@keyframes float-up {
  0% { transform: translateY(0); opacity: 1; }
  100% { transform: translateY(-0.6rem); opacity: 0; }
}
</style>
