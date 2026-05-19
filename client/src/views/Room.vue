<template>
  <div class="room-page">
    <div class="room-header">
      <button class="back-btn" @click="router.back()">
        <span>\u2190</span>
      </button>
      <div class="room-title">
        <h2>房间 {{ room?.room_code }}</h2>
        <span class="room-status" :class="room?.status">{{ statusText }}</span>
      </div>
      <button class="share-btn" @click="shareRoom">
        <span>\u{1F4E4}</span>
      </button>
    </div>

    <!-- 座位布局 -->
    <div class="seats-layout">
      <div
        v-for="seat in 9"
        :key="seat - 1"
        class="seat-slot"
        :class="{
          'occupied': isOccupied(seat - 1),
          'is-me': mySeat === seat - 1,
          'is-host': isHost(seat - 1),
        }"
        @click="onSeatClick(seat - 1)"
      >
        <div v-if="getPlayer(seat - 1)" class="seat-player">
          <div class="seat-avatar">{{ getPlayer(seat - 1)?.nickname[0] }}</div>
          <div class="seat-player-name truncate">{{ getPlayer(seat - 1)?.nickname }}</div>
          <div class="seat-player-status" :class="getPlayer(seat - 1)?.status">
            {{ statusLabel(getPlayer(seat - 1)?.status) }}
          </div>
        </div>
        <div v-else class="seat-empty">
          <span class="empty-icon">+</span>
          <span class="empty-label">空位</span>
        </div>
      </div>
    </div>

    <!-- 底部操作 -->
    <div class="room-actions">
      <div class="room-info-bar">
        <span>盲注: {{ room?.small_blind }}/{{ room?.big_blind }}</span>
        <span>人数: {{ players.length }}/{{ room?.max_players }}</span>
      </div>

      <div class="action-buttons">
        <button
          v-if="isHost"
          class="btn btn-primary w-full"
          :disabled="players.length < 2 || room?.status !== 'waiting'"
          @click="startGame"
        >
          {{ room?.status === 'waiting' ? '开始游戏' : '游戏中...' }}
        </button>
        <button v-else class="btn btn-secondary w-full" @click="toggleReady">
          {{ isReady ? '取消准备' : '准备' }}
        </button>
      </div>

      <button class="leave-btn" @click="confirmLeave">
        离开房间
      </button>
    </div>

    <!-- 分享弹窗 -->
    <Teleport to="body">
      <div v-if="showShare" class="modal-overlay" @click.self="showShare = false">
        <div class="share-modal">
          <h3>邀请好友</h3>
          <div class="share-code">
            <span class="code-label">房间号</span>
            <span class="code-value">{{ room?.room_code }}</span>
          </div>
          <div class="share-qrcode">
            <!-- 二维码 -->
            <div class="qrcode-placeholder">
              <QRCodeVue :value="shareUrl" :size="180" level="M" />
            </div>
            <p class="qrcode-tip">微信扫码加入</p>
          </div>
          <div class="share-link">
            <input :value="shareUrl" readonly class="input" />
            <button class="btn btn-primary" @click="copyLink">复制</button>
          </div>
          <button class="btn btn-secondary w-full" @click="showShare = false">关闭</button>
        </div>
      </div>
    </Teleport>

    <!-- 离开确认 -->
    <Teleport to="body">
      <div v-if="showLeave" class="modal-overlay">
        <div class="confirm-modal">
          <h3>确认离开?</h3>
          <p>离开后将释放座位。</p>
          <div class="form-actions">
            <button class="btn btn-secondary" @click="showLeave = false">取消</button>
            <button class="btn btn-danger" @click="leave">确认离开</button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useGameStore } from '../composables/useGameStore';
import { useSocket } from '../composables/useSocket';
import QRCodeVue from 'qrcode.vue';

const route = useRoute();
const router = useRouter();
const gameStore = useGameStore();
const socket = useSocket();

const room = computed(() => gameStore.currentRoom);
const players = computed(() => gameStore.players);
const mySeat = computed(() => gameStore.mySeat);
const user = computed(() => gameStore.user);
const isHost = computed(() => gameStore.isHost);

const showShare = ref(false);
const showLeave = ref(false);
const isReady = ref(false);

const roomCode = computed(() => route.params.roomCode as string);
const shareUrl = computed(() => `${window.location.origin}/room/${roomCode.value}`);

const statusText = computed(() => {
  const map: Record<string, string> = {
    waiting: '等待中',
    playing: '游戏中',
    paused: '暂停',
    finished: '已结束',
    disbanded: '已解散'
  };
  return map[room.value?.status || ''] || room.value?.status || '未知';
});

onMounted(() => {
  // 如果没有房间信息，通过code加入
  if (!room.value && roomCode.value) {
    socket.joinRoom(roomCode.value);
  }
});

function getPlayer(seat: number) {
  return players.value.find(p => p.seat === seat);
}

function isOccupied(seat: number) {
  return !!getPlayer(seat);
}

function isHostSeat(seat: number) {
  const p = getPlayer(seat);
  return p?.isHost || false;
}

function onSeatClick(seat: number) {
  if (isOccupied(seat)) return;
  // 可以请求换座位
}

function statusLabel(status?: string) {
  const map: Record<string, string> = {
    waiting: '等待中',
    playing: '游戏中',
    folded: '已弃牌',
    all_in: '全下',
    left: '已离开',
    disconnected: '断线'
  };
  return map[status || ''] || status || '';
}

function startGame() {
  socket.startGame();
  // 跳转到游戏页面
  if (room.value?.id) {
    router.push(`/game/${room.value.id}?code=${room.value.room_code}`);
  }
}

function toggleReady() {
  isReady.value = !isReady.value;
  socket.setReady(isReady.value);
}

function shareRoom() {
  showShare.value = true;
}

function copyLink() {
  navigator.clipboard?.writeText(shareUrl.value).then(() => {
    gameStore.showToast('链接已复制', 'success');
  });
}

function confirmLeave() {
  showLeave.value = true;
}

function leave() {
  socket.leaveRoom();
  showLeave.value = false;
  router.push('/');
}
</script>

<style scoped>
.room-page {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: linear-gradient(180deg, #0a0e17 0%, #111827 50%, #0a0e17 100%);
}

.room-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.2rem;
  background: rgba(0, 0, 0, 0.6);
  backdrop-filter: blur(0.1rem);
}

.back-btn,
.share-btn {
  width: 0.6rem;
  height: 0.6rem;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.05);
  border: 0.01rem solid rgba(255, 255, 255, 0.1);
  border-radius: 50%;
  color: var(--color-text-primary);
  font-size: 0.28rem;
  cursor: pointer;
}

.room-title {
  text-align: center;
}

.room-title h2 {
  font-size: var(--font-size-lg);
  font-weight: 700;
  color: var(--color-accent-gold);
  letter-spacing: 0.05rem;
}

.room-status {
  font-size: var(--font-size-xs);
  padding: 0.02rem 0.1rem;
  border-radius: var(--radius-sm);
  background: rgba(255, 255, 255, 0.1);
  color: var(--color-text-secondary);
}

.room-status.playing {
  background: rgba(76, 175, 80, 0.2);
  color: #66bb6a;
}

.seats-layout {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.12rem;
  padding: 0.3rem;
  align-content: center;
}

.seat-slot {
  aspect-ratio: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.02);
  border: 0.02rem solid rgba(255, 255, 255, 0.06);
  border-radius: var(--radius-lg);
  cursor: pointer;
  transition: all 0.2s;
}

.seat-slot.occupied {
  background: rgba(255, 255, 255, 0.05);
  border-color: rgba(255, 255, 255, 0.12);
}

.seat-slot.is-me {
  border-color: rgba(255, 215, 0, 0.4);
  box-shadow: 0 0 0.1rem rgba(255, 215, 0, 0.2);
}

.seat-slot.is-host {
  border-color: rgba(33, 150, 243, 0.4);
}

.seat-player {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.04rem;
  padding: 0.06rem;
}

.seat-avatar {
  width: 0.6rem;
  height: 0.6rem;
  border-radius: 50%;
  background: linear-gradient(135deg, #374151, #1f2937);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.28rem;
  font-weight: 700;
}

.seat-player-name {
  font-size: var(--font-size-xs);
  font-weight: 600;
  max-width: 100%;
}

.seat-player-status {
  font-size: 0.18rem;
  padding: 0.02rem 0.08rem;
  border-radius: var(--radius-sm);
  background: rgba(255, 255, 255, 0.06);
  color: var(--color-text-muted);
}

.seat-player-status.playing,
.seat-player-status.waiting {
  color: #66bb6a;
}

.seat-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.04rem;
  color: var(--color-text-muted);
}

.empty-icon {
  font-size: 0.4rem;
  font-weight: 300;
}

.empty-label {
  font-size: var(--font-size-xs);
}

.room-actions {
  padding: 0.2rem;
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
  background: linear-gradient(to top, rgba(0, 0, 0, 0.9), transparent);
}

.room-info-bar {
  display: flex;
  justify-content: space-between;
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
  padding: 0 0.06rem;
}

.leave-btn {
  padding: 0.1rem;
  background: transparent;
  border: none;
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
  cursor: pointer;
}

/* Modal */
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.85);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
  padding: 0.4rem;
}

.share-modal,
.confirm-modal {
  width: 100%;
  max-width: 5.5rem;
  padding: 0.3rem;
  background: var(--color-bg-card);
  border-radius: var(--radius-lg);
  border: 0.01rem solid rgba(255, 255, 255, 0.1);
  display: flex;
  flex-direction: column;
  gap: 0.16rem;
}

.share-modal h3,
.confirm-modal h3 {
  font-size: var(--font-size-lg);
  font-weight: 700;
  text-align: center;
}

.share-code {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.04rem;
  padding: 0.16rem;
  background: rgba(255, 215, 0, 0.05);
  border-radius: var(--radius-md);
  border: 0.01rem solid rgba(255, 215, 0, 0.2);
}

.code-label {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.code-value {
  font-size: var(--font-size-2xl);
  font-weight: 800;
  color: var(--color-accent-gold);
  letter-spacing: 0.1rem;
}

.share-qrcode {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.06rem;
}

.qrcode-placeholder {
  padding: 0.1rem;
  background: #fff;
  border-radius: var(--radius-md);
}

.qrcode-tip {
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

.share-link {
  display: flex;
  gap: 0.08rem;
}

.share-link .input {
  flex: 1;
  font-size: var(--font-size-xs);
}

.confirm-modal p {
  text-align: center;
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.form-actions {
  display: flex;
  gap: 0.1rem;
}

.form-actions .btn {
  flex: 1;
}
</style>
