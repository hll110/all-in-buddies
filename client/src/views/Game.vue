<template>
  <div class="game-page">
    <!-- 顶部信息栏 -->
    <div class="game-header">
      <button class="header-btn" @click="showMenu = true">
        <span>\u2630</span>
      </button>
      <div class="header-info">
        <span class="room-code">{{ room?.room_code }}</span>
        <span class="hand-info">第{{ gameState?.handNumber || 0 }}手</span>
      </div>
      <button class="header-btn" @click="showChat = true">
        <span>\u{1F4AC}</span>
        <span v-if="unreadCount" class="chat-badge">{{ unreadCount }}</span>
      </button>
    </div>

    <!-- 牌桌区域 -->
    <div class="table-area">
      <GameTable
        :game-state="gameState"
        :my-seat="mySeat"
        @seat-click="onSeatClick"
      />
    </div>

    <!-- 我的手牌 (底部) -->
    <div class="my-hand-area" v-if="myCards.length > 0">
      <div class="my-cards-label">我的手牌</div>
      <div class="my-cards">
        <PokerCard
          v-for="(card, i) in myCards"
          :key="i"
          :card="card"
          face-up
          size="lg"
          :highlighted="isWinner"
        />
      </div>
      <div v-if="myHandRank" class="hand-rank text-gold">
        {{ myHandRank }}
      </div>
    </div>

    <!-- 操作面板 -->
    <div class="action-area">
      <ActionPanel
        :is-my-turn="isMyTurn"
        :can-check="canCheck"
        :call-amount="callAmount"
        :min-raise="minRaiseAmount"
        :big-blind="gameState?.bigBlind || 20"
        :my-chips="myChips"
        @action="onAction"
      />
    </div>

    <!-- ===== 弹窗 ===== -->

    <!-- 菜单 -->
    <Teleport to="body">
      <div v-if="showMenu" class="modal-overlay" @click.self="showMenu = false">
        <div class="menu-modal">
          <h3>菜单</h3>
          <div class="menu-list">
            <button class="menu-item" @click="showRules = true; showMenu = false">
              <span>\u{1F4D6}</span> 规则说明
            </button>
            <button class="menu-item" @click="showSettings = true; showMenu = false">
              <span>\u2699\uFE0F</span> 设置
            </button>
            <button class="menu-item" @click="shareRoom">
              <span>\u{1F4E4}</span> 分享房间
            </button>
            <button class="menu-item danger" @click="confirmLeave">
              <span>\u{1F6AA}</span> 离开房间
            </button>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- 聊天 -->
    <Teleport to="body">
      <div v-if="showChat" class="modal-overlay" @click.self="showChat = false">
        <div class="chat-modal">
          <div class="chat-header">
            <h3>聊天</h3>
            <button class="close-btn" @click="showChat = false">\u2715</button>
          </div>
          <div class="chat-messages" ref="chatMessages">
            <div
              v-for="(msg, i) in messages"
              :key="i"
              class="chat-message"
              :class="{ 'self': msg.userId === user?.id }"
            >
              <div class="msg-avatar">{{ msg.nickname[0] }}</div>
              <div class="msg-bubble">
                <div class="msg-name">{{ msg.nickname }}</div>
                <div class="msg-text">{{ msg.message }}</div>
              </div>
            </div>
          </div>
          <div class="chat-input-area">
            <input
              v-model="chatInput"
              class="chat-input"
              placeholder="输入消息..."
              @keyup.enter="sendChat"
            />
            <button class="send-btn" @click="sendChat">\u{1F4E8}</button>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- 规则说明 -->
    <Teleport to="body">
      <div v-if="showRules" class="modal-overlay" @click.self="showRules = false">
        <div class="rules-modal">
          <h3>游戏规则</h3>
          <div class="rules-content">
            <p><strong>基本流程：</strong></p>
            <p>1. 每位玩家获得2张手牌（仅自己可见）</p>
            <p>2. 翻牌前（Preflop）：大盲注左侧玩家先行动</p>
            <p>3. 翻牌（Flop）：发出3张公共牌</p>
            <p>4. 转牌（Turn）：发出第4张公共牌</p>
            <p>5. 河牌（River）：发出第5张公共牌</p>
            <p>6. 摊牌（Showdown）：剩余玩家比较牌型</p>
            <p class="mt-2"><strong>牌型大小：</strong></p>
            <p>皇家同花顺 > 同花顺 > 四条 > 葫芦 > 同花 > 顺子 > 三条 > 两对 > 一对 > 高牌</p>
            <p class="mt-2"><strong>操作说明：</strong></p>
            <p>弃牌：放弃当前手牌</p>
            <p>过牌：不下注，将行动权转移</p>
            <p>跟注：投入与当前最高下注相同金额</p>
            <p>加注：提高当前下注额度</p>
            <p>全下：投入所有剩余筹码</p>
          </div>
          <button class="btn btn-primary w-full" @click="showRules = false">知道了</button>
        </div>
      </div>
    </Teleport>

    <!-- 离开确认 -->
    <Teleport to="body">
      <div v-if="showLeaveConfirm" class="modal-overlay">
        <div class="confirm-modal">
          <h3>确认离开</h3>
          <p>离开房间后，您在这局的筹码将保留。</p>
          <p>如果在游戏中离开，将自动弃牌。</p>
          <div class="form-actions">
            <button class="btn btn-secondary" @click="showLeaveConfirm = false">取消</button>
            <button class="btn btn-danger" @click="leaveRoom">确认离开</button>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- Toast -->
    <Teleport to="body">
      <Transition name="toast">
        <div v-if="toast.show" class="toast" :class="toast.type">
          {{ toast.message }}
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch, nextTick } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useGameStore } from '../composables/useGameStore';
import { useSocket } from '../composables/useSocket';
import GameTable from '../components/GameTable.vue';
import ActionPanel from '../components/ActionPanel.vue';
import PokerCard from '../components/PokerCard.vue';
import { formatChips } from '../utils/poker';

const route = useRoute();
const router = useRouter();
const gameStore = useGameStore();
const socket = useSocket();

const roomId = computed(() => parseInt(route.params.roomId as string));
const user = computed(() => gameStore.user);
const room = computed(() => gameStore.currentRoom);
const gameState = computed(() => gameStore.gameState);
const mySeat = computed(() => gameStore.mySeat);
const myCards = computed(() => gameStore.myCards);
const isMyTurn = computed(() => gameStore.isMyTurn);
const canCheck = computed(() => gameStore.canCheck);
const callAmount = computed(() => gameStore.callAmount);
const minRaiseAmount = computed(() => gameStore.minRaiseAmount);
const toast = computed(() => gameStore.toast);

const myChips = computed(() => {
  const me = gameState.value?.players.find(p => p.seat === mySeat.value);
  return me?.chips || 0;
});

const myHandRank = computed(() => {
  // 简化显示，实际应由服务器返回
  return null;
});

const isWinner = computed(() => {
  return gameState.value?.winners?.some(w => w.seat === mySeat.value) || false;
});

const showMenu = ref(false);
const showChat = ref(false);
const showRules = ref(false);
const showSettings = ref(false);
const showLeaveConfirm = ref(false);
const chatInput = ref('');
const messages = ref<any[]>([]);
const unreadCount = ref(0);
const chatMessages = ref<HTMLDivElement | null>(null);

onMounted(() => {
  // 尝试加入房间
  const roomCode = route.query.code as string;
  if (roomCode) {
    socket.joinRoom(roomCode);
  }

  // 监听聊天
  if (socket.socket.value) {
    socket.socket.value.on('chat:new_message', (msg) => {
      messages.value.push(msg);
      if (!showChat.value) unreadCount.value++;
      nextTick(() => {
        chatMessages.value?.scrollTo({ top: chatMessages.value.scrollHeight, behavior: 'smooth' });
      });
    });
  }
});

function onAction(action: string, amount?: number) {
  socket.sendAction(action, amount);
}

function onSeatClick(seat: number) {
  // 可扩展: 查看玩家信息
}

function sendChat() {
  if (!chatInput.value.trim()) return;
  socket.sendChat(chatInput.value.trim());
  chatInput.value = '';
}

function confirmLeave() {
  showMenu.value = false;
  showLeaveConfirm.value = true;
}

function leaveRoom() {
  socket.leaveRoom();
  showLeaveConfirm.value = false;
  router.push('/');
}

function shareRoom() {
  const roomCode = room.value?.room_code;
  if (!roomCode) return;

  const url = `${window.location.origin}/room/${roomCode}`;
  const shareData = {
    title: `德州扑克房间: ${roomCode}`,
    desc: '来一局德州扑克吧！',
    link: url,
  };

  // 微信分享
  if ((window as any).wx) {
    (window as any).wx.ready(() => {
      (window as any).wx.updateAppMessageShareData({
        title: shareData.title,
        desc: shareData.desc,
        link: shareData.link,
        success: () => gameStore.showToast('分享成功', 'success'),
      });
    });
  }

  // 复制链接
  navigator.clipboard?.writeText(url).then(() => {
    gameStore.showToast('房间链接已复制', 'success');
  });

  showMenu.value = false;
}
</script>

<style scoped>
.game-page {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--color-bg-primary);
  overflow: hidden;
}

.game-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.1rem 0.2rem;
  background: linear-gradient(to bottom, rgba(0, 0, 0, 0.8), transparent);
  z-index: 10;
}

.header-btn {
  position: relative;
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
  transition: all 0.2s;
}

.header-btn:active {
  background: rgba(255, 255, 255, 0.1);
}

.header-info {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.02rem;
}

.room-code {
  font-size: var(--font-size-lg);
  font-weight: 700;
  color: var(--color-accent-gold);
  letter-spacing: 0.05rem;
}

.hand-info {
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

.chat-badge {
  position: absolute;
  top: -0.04rem;
  right: -0.04rem;
  width: 0.24rem;
  height: 0.24rem;
  background: #e53935;
  border-radius: 50%;
  font-size: 0.12rem;
  display: flex;
  align-items: center;
  justify-content: center;
}

.table-area {
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0.1rem;
}

.my-hand-area {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.06rem;
  padding: 0.1rem 0;
}

.my-cards-label {
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

.my-cards {
  display: flex;
  gap: 0.08rem;
}

.hand-rank {
  font-size: var(--font-size-sm);
  font-weight: 700;
}

.action-area {
  flex-shrink: 0;
}

/* Modal styles */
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

.menu-modal,
.rules-modal,
.confirm-modal,
.chat-modal {
  width: 100%;
  max-width: 6rem;
  padding: 0.3rem;
  background: var(--color-bg-card);
  border-radius: var(--radius-lg);
  border: 0.01rem solid rgba(255, 255, 255, 0.1);
  display: flex;
  flex-direction: column;
}

.menu-modal h3,
.rules-modal h3,
.confirm-modal h3 {
  font-size: var(--font-size-lg);
  font-weight: 700;
  margin-bottom: 0.16rem;
  text-align: center;
}

.menu-list {
  display: flex;
  flex-direction: column;
  gap: 0.06rem;
}

.menu-item {
  display: flex;
  align-items: center;
  gap: 0.12rem;
  padding: 0.14rem 0.16rem;
  background: rgba(255, 255, 255, 0.03);
  border: none;
  border-radius: var(--radius-md);
  color: var(--color-text-primary);
  font-size: var(--font-size-base);
  cursor: pointer;
  transition: all 0.2s;
}

.menu-item:active {
  background: rgba(255, 255, 255, 0.1);
}

.menu-item.danger {
  color: #ef5350;
}

.chat-modal {
  height: 70vh;
  max-height: 8rem;
}

.chat-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.1rem;
}

.close-btn {
  background: none;
  border: none;
  color: var(--color-text-secondary);
  font-size: 0.28rem;
  cursor: pointer;
}

.chat-messages {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 0.08rem;
  padding: 0.06rem;
}

.chat-message {
  display: flex;
  gap: 0.08rem;
  align-items: flex-start;
}

.chat-message.self {
  flex-direction: row-reverse;
}

.msg-avatar {
  width: 0.4rem;
  height: 0.4rem;
  border-radius: 50%;
  background: linear-gradient(135deg, #374151, #1f2937);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.2rem;
  flex-shrink: 0;
}

.msg-bubble {
  max-width: 70%;
  padding: 0.08rem 0.12rem;
  background: rgba(255, 255, 255, 0.06);
  border-radius: var(--radius-md);
}

.chat-message.self .msg-bubble {
  background: rgba(33, 150, 243, 0.2);
}

.msg-name {
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
  margin-bottom: 0.02rem;
}

.msg-text {
  font-size: var(--font-size-sm);
  word-break: break-word;
}

.chat-input-area {
  display: flex;
  gap: 0.08rem;
  margin-top: 0.1rem;
}

.chat-input {
  flex: 1;
  padding: 0.1rem 0.16rem;
  background: rgba(255, 255, 255, 0.05);
  border: 0.01rem solid rgba(255, 255, 255, 0.1);
  border-radius: var(--radius-full);
  color: var(--color-text-primary);
  font-size: var(--font-size-sm);
  outline: none;
}

.chat-input::placeholder {
  color: var(--color-text-muted);
}

.send-btn {
  width: 0.6rem;
  height: 0.6rem;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #ffd700, #ff8f00);
  border: none;
  border-radius: 50%;
  font-size: 0.24rem;
  cursor: pointer;
  flex-shrink: 0;
}

.rules-content {
  max-height: 5rem;
  overflow-y: auto;
  font-size: var(--font-size-sm);
  line-height: 1.6;
  color: var(--color-text-secondary);
  margin-bottom: 0.16rem;
}

.rules-content p {
  margin-bottom: 0.04rem;
}

.mt-2 {
  margin-top: 0.1rem;
}

.confirm-modal p {
  text-align: center;
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
  margin-bottom: 0.06rem;
}

.form-actions {
  display: flex;
  gap: 0.1rem;
  margin-top: 0.16rem;
}

.form-actions .btn {
  flex: 1;
}

/* Toast */
.toast {
  position: fixed;
  top: 0.8rem;
  left: 50%;
  transform: translateX(-50%);
  padding: 0.12rem 0.3rem;
  border-radius: var(--radius-full);
  font-size: var(--font-size-sm);
  font-weight: 600;
  z-index: 200;
}

.toast.success { background: rgba(76, 175, 80, 0.9); color: #fff; }
.toast.error { background: rgba(239, 83, 80, 0.9); color: #fff; }
.toast.warning { background: rgba(255, 152, 0, 0.9); color: #fff; }
.toast.info { background: rgba(33, 150, 243, 0.9); color: #fff; }

.toast-enter-active, .toast-leave-active { transition: all 0.3s ease; }
.toast-enter-from, .toast-leave-to { opacity: 0; transform: translateX(-50%) translateY(-0.2rem); }
</style>
