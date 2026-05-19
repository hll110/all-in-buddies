<template>
  <div
    class="poker-card"
    :class="{
      'is-back': !faceUp,
      'is-red': isRed,
      'is-highlighted': highlighted,
      'is-winner': isWinner,
    }"
    :style="cardStyle"
  >
    <template v-if="faceUp">
      <div class="card-corner top-left">
        <span class="card-rank">{{ displayRank }}</span>
        <span class="card-suit">{{ suitSymbol }}</span>
      </div>
      <div class="card-center">
        <span class="card-suit-large">{{ suitSymbol }}</span>
      </div>
      <div class="card-corner bottom-right">
        <span class="card-rank">{{ displayRank }}</span>
        <span class="card-suit">{{ suitSymbol }}</span>
      </div>
    </template>
    <template v-else>
      <div class="card-back">
        <div class="card-back-pattern"></div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{
  card: string;       // 如 "Ah", "Kd"
  faceUp?: boolean;   // 是否正面朝上
  size?: 'sm' | 'md' | 'lg';
  highlighted?: boolean;
  isWinner?: boolean;
  style?: Record<string, string>;
}>();

const faceUp = computed(() => props.faceUp ?? true);

const rankMap: Record<string, string> = {
  'T': '10', 'J': 'J', 'Q': 'Q', 'K': 'K', 'A': 'A'
};

const suitMap: Record<string, string> = {
  's': '\u2660', 'h': '\u2665', 'd': '\u2666', 'c': '\u2663'
};

const isRed = computed(() => {
  if (!faceUp.value) return false;
  const suit = props.card[1];
  return suit === 'h' || suit === 'd';
});

const displayRank = computed(() => {
  return rankMap[props.card[0]] || props.card[0];
});

const suitSymbol = computed(() => {
  return suitMap[props.card[1]] || props.card[1];
});

const sizeMap = {
  sm: { width: '0.6rem', height: '0.84rem', fontSize: '0.24rem' },
  md: { width: '0.8rem', height: '1.12rem', fontSize: '0.32rem' },
  lg: { width: '1rem', height: '1.4rem', fontSize: '0.4rem' },
};

const cardStyle = computed(() => {
  const s = sizeMap[props.size || 'md'];
  return {
    width: s.width,
    height: s.height,
    fontSize: s.fontSize,
    ...props.style,
  };
});
</script>

<style scoped>
.poker-card {
  position: relative;
  border-radius: 0.08rem;
  background: linear-gradient(135deg, #fff 0%, #f0f0f0 100%);
  box-shadow: 0 0.02rem 0.06rem rgba(0, 0, 0, 0.4), inset 0 0.01rem 0 rgba(255, 255, 255, 0.8);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  transition: all 0.3s ease;
  flex-shrink: 0;
}

.poker-card.is-red {
  color: #e53935;
}

.poker-card:not(.is-red) {
  color: #1a1a1a;
}

.card-corner {
  position: absolute;
  display: flex;
  flex-direction: column;
  align-items: center;
  line-height: 1;
}

.card-corner.top-left {
  top: 0.06rem;
  left: 0.06rem;
}

.card-corner.bottom-right {
  bottom: 0.06rem;
  right: 0.06rem;
  transform: rotate(180deg);
}

.card-rank {
  font-weight: 700;
  font-size: 0.75em;
}

.card-suit {
  font-size: 0.6em;
}

.card-center {
  display: flex;
  align-items: center;
  justify-content: center;
}

.card-suit-large {
  font-size: 1.6em;
  opacity: 0.9;
}

.card-back {
  width: 100%;
  height: 100%;
  border-radius: 0.08rem;
  background: linear-gradient(135deg, #1a56c4 0%, #0d2b7a 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  border: 0.03rem solid #fff;
}

.card-back-pattern {
  width: 80%;
  height: 80%;
  border-radius: 0.04rem;
  background: repeating-linear-gradient(
    45deg,
    transparent,
    transparent 0.04rem,
    rgba(255, 255, 255, 0.1) 0.04rem,
    rgba(255, 255, 255, 0.1) 0.08rem
  );
}

.is-highlighted {
  box-shadow: 0 0 0.12rem rgba(255, 215, 0, 0.8), 0 0.04rem 0.08rem rgba(0, 0, 0, 0.3);
  transform: translateY(-0.04rem);
}

.is-winner {
  box-shadow: 0 0 0.16rem rgba(76, 175, 80, 0.8);
  animation: pulse-glow 1.5s ease-in-out infinite;
}

@keyframes pulse-glow {
  0%, 100% { box-shadow: 0 0 0.1rem rgba(76, 175, 80, 0.4); }
  50% { box-shadow: 0 0 0.2rem rgba(76, 175, 80, 0.8); }
}
</style>
