<template>
  <div class="action-panel" :class="{ 'is-active': isMyTurn }">
    <!-- 快捷下注 -->
    <div v-if="isMyTurn" class="quick-bets">
      <button
        v-for="mult in quickBetOptions"
        :key="mult"
        class="quick-bet-btn"
        :class="{ active: selectedBet === mult }"
        @click="selectQuickBet(mult)"
      >
        {{ mult === 'all' ? '全下' : mult + 'x' }}
      </button>
    </div>

    <!-- 滑块下注 -->
    <div v-if="isMyTurn && showSlider" class="bet-slider">
      <div class="slider-track">
        <input
          type="range"
          class="slider-input"
          :min="minRaise"
          :max="maxBet"
          :step="bigBlind"
          v-model.number="betAmount"
        />
        <div class="slider-progress" :style="{ width: sliderPercent + '%' }"></div>
      </div>
      <div class="slider-labels">
        <span>{{ formatChips(minRaise) }}</span>
        <span class="slider-value text-gold font-bold">{{ formatChips(betAmount) }}</span>
        <span>{{ formatChips(maxBet) }}</span>
      </div>
    </div>

    <!-- 操作按钮 -->
    <div class="action-buttons">
      <button
        class="action-btn fold-btn"
        :disabled="!canAct"
        @click="doAction('fold')"
      >
        <span class="btn-icon">\u274C</span>
        <span>弃牌</span>
      </button>

      <button
        v-if="canCheck"
        class="action-btn check-btn"
        :disabled="!canAct"
        @click="doAction('check')"
      >
        <span class="btn-icon">\u2705</span>
        <span>过牌</span>
      </button>

      <button
        v-else
        class="action-btn call-btn"
        :disabled="!canAct || callAmt <= 0"
        @click="doAction('call')"
      >
        <span class="btn-icon">\u{1F4B0}</span>
        <span>跟注 {{ formatChips(callAmt) }}</span>
      </button>

      <button
        class="action-btn raise-btn"
        :disabled="!canAct || !canRaise"
        @click="doRaise"
      >
        <span class="btn-icon">\u{1F4C8}</span>
        <span>{{ showSlider ? '确认' : '加注' }}</span>
      </button>

      <button
        class="action-btn allin-btn"
        :disabled="!canAct || myChips <= 0"
        @click="doAction('all_in')"
      >
        <span class="btn-icon">\u{1F525}</span>
        <span>全下</span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { formatChips } from '../utils/poker';

const props = defineProps<{
  isMyTurn: boolean;
  canCheck: boolean;
  callAmount: number;
  minRaise: number;
  bigBlind: number;
  myChips: number;
}>();

const emit = defineEmits<{
  action: [action: string, amount?: number];
}>();

const showSlider = ref(false);
const betAmount = ref(0);
const selectedBet = ref<string | number>('');

const canAct = computed(() => props.isMyTurn);
const callAmt = computed(() => Math.min(props.callAmount, props.myChips));
const minRaise = computed(() => props.minRaise);
const maxBet = computed(() => props.myChips);
const canRaise = computed(() => props.myChips > props.callAmount);
const sliderPercent = computed(() => {
  if (maxBet.value <= minRaise.value) return 100;
  return ((betAmount.value - minRaise.value) / (maxBet.value - minRaise.value)) * 100;
});

const quickBetOptions = computed(() => {
  const opts: (string | number)[] = [1, 2, 3];
  if (props.myChips > props.callAmount * 5) opts.push(5);
  if (props.myChips > props.callAmount * 10) opts.push(10);
  opts.push('all');
  return opts;
});

watch(() => props.isMyTurn, (val) => {
  if (!val) {
    showSlider.value = false;
    betAmount.value = props.minRaise;
    selectedBet.value = '';
  } else {
    betAmount.value = props.minRaise;
  }
});

function selectQuickBet(mult: string | number) {
  selectedBet.value = mult;
  if (mult === 'all') {
    betAmount.value = props.myChips;
  } else {
    betAmount.value = Math.min(props.bigBlind * (mult as number), props.myChips);
  }
  showSlider.value = false;
}

function doAction(action: string, amount?: number) {
  if (!canAct.value) return;
  emit('action', action, amount);
}

function doRaise() {
  if (!canAct.value) return;
  if (showSlider.value) {
    // 确认下注
    const amount = Math.min(betAmount.value, props.myChips);
    if (amount >= props.myChips) {
      emit('action', 'all_in');
    } else {
      emit('action', 'raise', amount);
    }
    showSlider.value = false;
  } else {
    if (canRaise.value) {
      showSlider.value = true;
      betAmount.value = props.minRaise;
    }
  }
}
</script>

<style scoped>
.action-panel {
  width: 100%;
  padding: 0.12rem 0.2rem;
  background: linear-gradient(to top, rgba(0, 0, 0, 0.95), rgba(0, 0, 0, 0.7));
  border-top: 0.01rem solid rgba(255, 255, 255, 0.08);
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
  transition: all 0.3s ease;
}

.is-active {
  background: linear-gradient(to top, rgba(10, 14, 23, 0.98), rgba(20, 30, 50, 0.85));
  border-top-color: rgba(255, 215, 0, 0.3);
}

.quick-bets {
  display: flex;
  gap: 0.08rem;
  justify-content: center;
}

.quick-bet-btn {
  padding: 0.08rem 0.16rem;
  background: rgba(255, 255, 255, 0.06);
  border: 0.01rem solid rgba(255, 255, 255, 0.1);
  border-radius: var(--radius-sm);
  color: var(--color-text-secondary);
  font-size: var(--font-size-xs);
  cursor: pointer;
  transition: all 0.2s;
}

.quick-bet-btn.active,
.quick-bet-btn:active {
  background: rgba(255, 215, 0, 0.2);
  border-color: var(--color-accent-gold);
  color: var(--color-accent-gold);
}

.bet-slider {
  padding: 0.06rem 0;
}

.slider-track {
  position: relative;
  height: 0.06rem;
  background: rgba(255, 255, 255, 0.1);
  border-radius: var(--radius-full);
  margin: 0.1rem 0;
}

.slider-input {
  position: absolute;
  top: 50%;
  left: 0;
  transform: translateY(-50%);
  width: 100%;
  -webkit-appearance: none;
  appearance: none;
  height: 0.3rem;
  background: transparent;
  cursor: pointer;
  z-index: 2;
}

.slider-input::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 0.28rem;
  height: 0.28rem;
  border-radius: 50%;
  background: linear-gradient(135deg, #ffd700, #ff8f00);
  box-shadow: 0 0.02rem 0.06rem rgba(255, 215, 0, 0.5);
  border: 0.02rem solid #fff;
}

.slider-progress {
  position: absolute;
  top: 0;
  left: 0;
  height: 100%;
  background: linear-gradient(90deg, #ffd700, #ff8f00);
  border-radius: var(--radius-full);
  transition: width 0.1s;
  z-index: 1;
}

.slider-labels {
  display: flex;
  justify-content: space-between;
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

.slider-value {
  font-size: var(--font-size-base);
}

.action-buttons {
  display: flex;
  gap: 0.08rem;
  justify-content: center;
}

.action-btn {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.02rem;
  padding: 0.1rem 0.06rem;
  border: none;
  border-radius: var(--radius-md);
  font-size: var(--font-size-xs);
  font-weight: 600;
  color: #fff;
  cursor: pointer;
  transition: all 0.2s;
  -webkit-tap-highlight-color: transparent;
}

.action-btn:active {
  transform: scale(0.95);
}

.action-btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.btn-icon {
  font-size: 0.24rem;
}

.fold-btn {
  background: linear-gradient(135deg, #ef5350, #c62828);
}

.check-btn {
  background: linear-gradient(135deg, #42a5f5, #1565c0);
}

.call-btn {
  background: linear-gradient(135deg, #66bb6a, #2e7d32);
}

.raise-btn {
  background: linear-gradient(135deg, #ab47bc, #6a1b9a);
}

.allin-btn {
  background: linear-gradient(135deg, #ffd54f, #ff8f00);
  color: #1a1a1a;
}
</style>
