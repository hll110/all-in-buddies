<template>
  <div id="app-root" class="poker-app">
    <router-view />
  </div>
</template>

<script setup lang="ts">
import { onMounted, onBeforeUnmount } from 'vue';
import { useGameStore } from './composables/useGameStore';

const gameStore = useGameStore();

onMounted(() => {
  // 阻止移动端默认行为
  document.addEventListener('touchmove', preventScroll, { passive: false });
  document.addEventListener('gesturestart', preventZoom);
  document.addEventListener('dblclick', preventDoubleTap);

  // 尝试恢复之前的会话
  gameStore.tryReconnect();
});

onBeforeUnmount(() => {
  document.removeEventListener('touchmove', preventScroll);
  document.removeEventListener('gesturestart', preventZoom);
  document.removeEventListener('dblclick', preventDoubleTap);
});

function preventScroll(e: Event) {
  if ((e.target as HTMLElement).closest('.scrollable')) return;
  e.preventDefault();
}

function preventZoom(e: Event) {
  e.preventDefault();
}

function preventDoubleTap(e: Event) {
  e.preventDefault();
}
</script>

<style>
.poker-app {
  width: 100vw;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  background: #0a0e17;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  -webkit-tap-highlight-color: transparent;
  -webkit-touch-callout: none;
  user-select: none;
}
</style>
