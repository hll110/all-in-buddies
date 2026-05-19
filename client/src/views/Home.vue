<template>
  <div class="home-page">
    <!-- 顶部标题 -->
    <div class="home-header">
      <div class="logo-section">
        <div class="logo-icon">\u{1F0A1}</div>
        <h1 class="logo-title">德州扑克</h1>
        <p class="logo-subtitle">实时多人对战</p>
      </div>

      <!-- 用户信息 -->
      <div v-if="user" class="user-badge" @click="showProfile = true">
        <div class="user-avatar">{{ user.nickname[0] }}</div>
        <div class="user-info">
          <span class="user-name truncate">{{ user.nickname }}</span>
          <span class="user-chips text-gold">{{ formatChips(user.chips) }}</span>
        </div>
      </div>
    </div>

    <!-- 主要内容 -->
    <div class="home-content">
      <!-- 快速开始 -->
      <div class="quick-start-section">
        <h2 class="section-title">\u26A1 快速开始</h2>
        <div class="action-cards">
          <button class="action-card create-card" @click="showCreateModal = true">
            <div class="card-icon">\u{1F3B2}</div>
            <div class="card-title">创建房间</div>
            <div class="card-desc">自定义规则，邀请好友</div>
          </button>

          <button class="action-card join-card" @click="showJoinModal = true">
            <div class="card-icon">\u{1F4E9}</div>
            <div class="card-title">加入房间</div>
            <div class="card-desc">输入房间号加入</div>
          </button>

          <button class="action-card quick-card" @click="quickJoin">
            <div class="card-icon">\u{1F3AE}</div>
            <div class="card-title">快速匹配</div>
            <div class="card-desc">随机加入可用房间</div>
          </button>
        </div>
      </div>

      <!-- 扫码加入 -->
      <div class="scan-section">
        <button class="scan-btn" @click="showScan = true">
          <span class="scan-icon">\u{1F4F7}</span>
          <span>扫码加入房间</span>
        </button>
      </div>

      <!-- 房间列表 -->
      <div class="rooms-section">
        <div class="section-header">
          <h2 class="section-title">\u{1F3EA} 可用房间</h2>
          <button class="refresh-btn" @click="loadRooms" :disabled="loading">
            <span :class="{ 'spin': loading }">\u{1F504}</span>
          </button>
        </div>

        <div v-if="loading" class="loading-state">
          <div class="spinner"></div>
          <p>加载中...</p>
        </div>

        <div v-else-if="rooms.length === 0" class="empty-state">
          <p>暂无可用房间</p>
          <p class="empty-hint">创建一个房间开始游戏吧!</p>
        </div>

        <div v-else class="room-list">
          <div
            v-for="room in rooms"
            :key="room.id"
            class="room-item"
            @click="joinRoom(room.room_code)"
          >
            <div class="room-info">
              <div class="room-code">{{ room.room_code }}</div>
              <div class="room-meta">
                <span class="meta-item">
                  \u{1F464} {{ room.player_count || 0 }}/{{ room.max_players }}
                </span>
                <span class="meta-item">
                  \u{1F4B0} {{ room.small_blind }}/{{ room.big_blind }}
                </span>
                <span v-if="room.is_password_protected" class="meta-item lock">
                  \u{1F512} 密码
                </span>
              </div>
            </div>
            <div class="room-host">房主: {{ room.host_name }}</div>
          </div>
        </div>
      </div>

      <!-- 排行榜 -->
      <div class="leaderboard-section">
        <h2 class="section-title">\u{1F3C6} 排行榜</h2>
        <div class="leaderboard-list">
          <div
            v-for="(u, i) in leaderboard"
            :key="u.id"
            class="leader-item"
            :class="{ 'top-3': i < 3 }"
          >
            <div class="leader-rank">{{ i + 1 }}</div>
            <div class="leader-avatar">{{ u.nickname[0] }}</div>
            <div class="leader-name">{{ u.nickname }}</div>
            <div class="leader-chips text-gold">{{ formatChips(u.chips) }}</div>
          </div>
        </div>
      </div>
    </div>

    <!-- 底部导航 -->
    <div class="home-footer">
      <router-link to="/" class="nav-item active">
        <span class="nav-icon">\u{1F3E0}</span>
        <span>首页</span>
      </router-link>
      <router-link to="/admin" class="nav-item">
        <span class="nav-icon">\u{1F510}</span>
        <span>管理</span>
      </router-link>
    </div>

    <!-- ===== 弹窗 ===== -->

    <!-- 昵称设置 -->
    <Teleport to="body">
      <div v-if="!user && showNicknameModal" class="modal-overlay" @click.self="showNicknameModal = false">
        <div class="modal-content">
          <h3>设置昵称</h3>
          <input
            v-model="nickname"
            class="input"
            placeholder="输入你的昵称"
            maxlength="16"
            @keyup.enter="setNickname"
          />
          <button class="btn btn-primary w-full" @click="setNickname" :disabled="!nickname.trim()">
            确定
          </button>
        </div>
      </div>
    </Teleport>

    <!-- 创建房间 -->
    <Teleport to="body">
      <div v-if="showCreateModal" class="modal-overlay" @click.self="showCreateModal = false">
        <div class="modal-content">
          <h3>创建房间</h3>
          <div class="form-group">
            <label>小盲/大盲</label>
            <div class="blind-selector">
              <button
                v-for="opt in blindOptions"
                :key="opt.value"
                class="blind-option"
                :class="{ active: blindIndex === opt.value }"
                @click="blindIndex = opt.value"
              >
                {{ opt.label }}
              </button>
            </div>
          </div>
          <div class="form-group">
            <label>房间密码 (可选)</label>
            <input v-model="roomPassword" class="input" placeholder="留空为公开房间" maxlength="16" />
          </div>
          <div class="form-group">
            <label>最大人数: {{ maxPlayers }}</label>
            <input type="range" v-model.number="maxPlayers" min="2" max="9" class="slider-input" />
          </div>
          <div class="form-group">
            <label>思考时间: {{ thinkTime }}秒</label>
            <input type="range" v-model.number="thinkTime" min="10" max="120" step="5" class="slider-input" />
          </div>
          <div class="form-actions">
            <button class="btn btn-secondary" @click="showCreateModal = false">取消</button>
            <button class="btn btn-primary" @click="createRoom" :disabled="creating">
              {{ creating ? '创建中...' : '创建' }}
            </button>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- 加入房间 -->
    <Teleport to="body">
      <div v-if="showJoinModal" class="modal-overlay" @click.self="showJoinModal = false">
        <div class="modal-content">
          <h3>加入房间</h3>
          <input
            v-model="joinCode"
            class="input"
            placeholder="输入6位房间号"
            maxlength="6"
            style="text-transform: uppercase; font-size: 0.4rem; letter-spacing: 0.1rem; text-align: center;"
          />
          <input
            v-model="joinPassword"
            class="input"
            placeholder="房间密码 (如需要)"
            maxlength="16"
          />
          <button class="btn btn-primary w-full" @click="joinByCode" :disabled="joinCode.length !== 6">
            加入
          </button>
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
import { ref, onMounted, computed } from 'vue';
import { useRouter } from 'vue-router';
import { useGameStore } from '../composables/useGameStore';
import { useSocket } from '../composables/useSocket';
import { formatChips } from '../utils/poker';

const router = useRouter();
const gameStore = useGameStore();
const socket = useSocket();

const user = computed(() => gameStore.user);
const toast = computed(() => gameStore.toast);

const showNicknameModal = ref(false);
const showCreateModal = ref(false);
const showJoinModal = ref(false);
const showProfile = ref(false);
const showScan = ref(false);

const nickname = ref('');
const roomPassword = ref('');
const joinCode = ref('');
const joinPassword = ref('');
const blindIndex = ref(1);
const maxPlayers = ref(9);
const thinkTime = ref(30);
const creating = ref(false);
const loading = ref(false);

const rooms = ref<any[]>([]);
const leaderboard = ref<any[]>([]);

const blindOptions = [
  { value: 0, label: '5/10', sb: 5, bb: 10 },
  { value: 1, label: '10/20', sb: 10, bb: 20 },
  { value: 2, label: '25/50', sb: 25, bb: 50 },
  { value: 3, label: '50/100', sb: 50, bb: 100 },
  { value: 4, label: '100/200', sb: 100, bb: 200 },
];

onMounted(() => {
  if (!user.value) {
    showNicknameModal.value = true;
  }
  loadRooms();
  loadLeaderboard();
});

function setNickname() {
  if (!nickname.value.trim()) return;
  socket.joinAsGuest(nickname.value.trim());
  showNicknameModal.value = false;
}

async function createRoom() {
  creating.value = true;
  const blind = blindOptions[blindIndex.value];
  const config = {
    maxPlayers: maxPlayers.value,
    smallBlind: blind.sb,
    bigBlind: blind.bb,
    ante: 0,
    buyInMin: blind.bb * 50,
    buyInMax: blind.bb * 500,
    thinkTime: thinkTime.value,
  };
  socket.createRoom(config, roomPassword.value || undefined);
  showCreateModal.value = false;
  creating.value = false;
}

function joinByCode() {
  if (joinCode.value.length !== 6) return;
  socket.joinRoom(joinCode.value.toUpperCase(), joinPassword.value || undefined);
  showJoinModal.value = false;
}

function joinRoom(code: string) {
  socket.joinRoom(code);
}

async function quickJoin() {
  try {
    const res = await fetch('/api/rooms/quick-join', { method: 'POST' });
    const data = await res.json();
    if (data.success) {
      socket.joinRoom(data.data.roomCode);
    } else {
      gameStore.showToast(data.error || '没有可用房间', 'error');
    }
  } catch (err) {
    gameStore.showToast('请求失败', 'error');
  }
}

async function loadRooms() {
  loading.value = true;
  try {
    const res = await fetch('/api/rooms?status=waiting');
    const data = await res.json();
    rooms.value = data.data || [];
  } catch (err) {
    console.error('加载房间失败:', err);
  }
  loading.value = false;
}

async function loadLeaderboard() {
  try {
    const res = await fetch('/api/system/leaderboard?type=chips&limit=5');
    const data = await res.json();
    leaderboard.value = data.data || [];
  } catch (err) {
    console.error('加载排行榜失败:', err);
  }
}
</script>

<style scoped>
.home-page {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: linear-gradient(180deg, #0a0e17 0%, #111827 50%, #0a0e17 100%);
  overflow: hidden;
}

.home-header {
  padding: 0.3rem 0.3rem 0.2rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.logo-section {
  display: flex;
  flex-direction: column;
  gap: 0.02rem;
}

.logo-icon {
  font-size: 0.6rem;
  line-height: 1;
}

.logo-title {
  font-size: var(--font-size-xl);
  font-weight: 800;
  background: linear-gradient(135deg, #ffd700, #ff8f00);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.logo-subtitle {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.user-badge {
  display: flex;
  align-items: center;
  gap: 0.1rem;
  padding: 0.08rem 0.16rem;
  background: rgba(255, 255, 255, 0.05);
  border-radius: var(--radius-full);
  border: 0.01rem solid rgba(255, 255, 255, 0.1);
}

.user-avatar {
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 50%;
  background: linear-gradient(135deg, #374151, #1f2937);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.24rem;
  font-weight: 700;
}

.user-info {
  display: flex;
  flex-direction: column;
}

.user-name {
  font-size: var(--font-size-sm);
  font-weight: 600;
  max-width: 1.5rem;
}

.user-chips {
  font-size: var(--font-size-xs);
}

.home-content {
  flex: 1;
  overflow-y: auto;
  padding: 0 0.3rem 0.3rem;
  display: flex;
  flex-direction: column;
  gap: 0.24rem;
}

.section-title {
  font-size: var(--font-size-lg);
  font-weight: 700;
  margin-bottom: 0.12rem;
  display: flex;
  align-items: center;
  gap: 0.06rem;
}

.action-cards {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.1rem;
}

.action-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.06rem;
  padding: 0.2rem 0.1rem;
  background: rgba(255, 255, 255, 0.03);
  border: 0.01rem solid rgba(255, 255, 255, 0.06);
  border-radius: var(--radius-lg);
  cursor: pointer;
  transition: all 0.2s;
}

.action-card:active {
  transform: scale(0.95);
  background: rgba(255, 255, 255, 0.08);
}

.card-icon {
  font-size: 0.44rem;
}

.card-title {
  font-size: var(--font-size-sm);
  font-weight: 600;
}

.card-desc {
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

.create-card { border-color: rgba(255, 215, 0, 0.15); }
.join-card { border-color: rgba(33, 150, 243, 0.15); }
.quick-card { border-color: rgba(76, 175, 80, 0.15); }

.scan-section {
  display: flex;
  justify-content: center;
}

.scan-btn {
  display: flex;
  align-items: center;
  gap: 0.1rem;
  padding: 0.14rem 0.4rem;
  background: linear-gradient(135deg, rgba(255, 215, 0, 0.1), rgba(255, 215, 0, 0.05));
  border: 0.01rem solid rgba(255, 215, 0, 0.3);
  border-radius: var(--radius-full);
  color: var(--color-accent-gold);
  font-size: var(--font-size-base);
  cursor: pointer;
  transition: all 0.2s;
}

.scan-btn:active {
  transform: scale(0.95);
}

.rooms-section {
  flex: 1;
}

.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.refresh-btn {
  padding: 0.06rem;
  background: transparent;
  border: none;
  font-size: 0.28rem;
  cursor: pointer;
  color: var(--color-text-secondary);
}

.spin {
  display: inline-block;
  animation: spin 1s linear infinite;
}

@keyframes spin { to { transform: rotate(360deg); } }

.loading-state, .empty-state {
  text-align: center;
  padding: 0.4rem;
  color: var(--color-text-muted);
}

.spinner {
  width: 0.4rem;
  height: 0.4rem;
  border: 0.03rem solid rgba(255, 255, 255, 0.1);
  border-top-color: var(--color-accent-gold);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
  margin: 0 auto 0.1rem;
}

.empty-hint {
  font-size: var(--font-size-sm);
  margin-top: 0.06rem;
}

.room-list {
  display: flex;
  flex-direction: column;
  gap: 0.08rem;
  max-height: 3rem;
  overflow-y: auto;
}

.room-item {
  padding: 0.12rem 0.16rem;
  background: rgba(255, 255, 255, 0.03);
  border: 0.01rem solid rgba(255, 255, 255, 0.06);
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: all 0.2s;
}

.room-item:active {
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 215, 0, 0.3);
}

.room-info {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.room-code {
  font-size: var(--font-size-lg);
  font-weight: 700;
  color: var(--color-accent-gold);
  letter-spacing: 0.05rem;
}

.room-meta {
  display: flex;
  gap: 0.1rem;
}

.meta-item {
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
  padding: 0.02rem 0.08rem;
  background: rgba(255, 255, 255, 0.05);
  border-radius: var(--radius-sm);
}

.meta-item.lock {
  color: #ff9800;
}

.room-host {
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
  margin-top: 0.02rem;
}

.leaderboard-list {
  display: flex;
  flex-direction: column;
  gap: 0.06rem;
}

.leader-item {
  display: flex;
  align-items: center;
  gap: 0.1rem;
  padding: 0.1rem 0.12rem;
  background: rgba(255, 255, 255, 0.02);
  border-radius: var(--radius-md);
}

.leader-item.top-3 {
  background: rgba(255, 215, 0, 0.05);
}

.leader-rank {
  width: 0.32rem;
  height: 0.32rem;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  font-size: var(--font-size-xs);
  font-weight: 700;
  background: rgba(255, 255, 255, 0.08);
}

.top-3 .leader-rank {
  background: linear-gradient(135deg, #ffd700, #ff8f00);
  color: #1a1a1a;
}

.leader-avatar {
  width: 0.4rem;
  height: 0.4rem;
  border-radius: 50%;
  background: linear-gradient(135deg, #374151, #1f2937);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.2rem;
  font-weight: 600;
}

.leader-name {
  flex: 1;
  font-size: var(--font-size-sm);
}

.leader-chips {
  font-size: var(--font-size-sm);
  font-weight: 600;
}

.home-footer {
  display: flex;
  justify-content: space-around;
  padding: 0.12rem 0;
  background: rgba(0, 0, 0, 0.8);
  border-top: 0.01rem solid rgba(255, 255, 255, 0.05);
  backdrop-filter: blur(0.1rem);
}

.nav-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.02rem;
  text-decoration: none;
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
  transition: color 0.2s;
}

.nav-icon {
  font-size: 0.28rem;
}

.nav-item.active,
.nav-item:hover {
  color: var(--color-accent-gold);
}

/* Modal */
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
  padding: 0.4rem;
  backdrop-filter: blur(0.1rem);
}

.modal-content {
  width: 100%;
  max-width: 6rem;
  padding: 0.3rem;
  background: var(--color-bg-card);
  border-radius: var(--radius-lg);
  border: 0.01rem solid rgba(255, 255, 255, 0.1);
  display: flex;
  flex-direction: column;
  gap: 0.16rem;
}

.modal-content h3 {
  font-size: var(--font-size-lg);
  font-weight: 700;
  text-align: center;
  margin-bottom: 0.06rem;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 0.06rem;
}

.form-group label {
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.blind-selector {
  display: flex;
  gap: 0.06rem;
  flex-wrap: wrap;
}

.blind-option {
  padding: 0.08rem 0.14rem;
  background: rgba(255, 255, 255, 0.05);
  border: 0.01rem solid rgba(255, 255, 255, 0.1);
  border-radius: var(--radius-sm);
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  cursor: pointer;
  transition: all 0.2s;
}

.blind-option.active,
.blind-option:active {
  background: rgba(255, 215, 0, 0.15);
  border-color: var(--color-accent-gold);
  color: var(--color-accent-gold);
}

.form-actions {
  display: flex;
  gap: 0.1rem;
  margin-top: 0.06rem;
}

.form-actions .btn {
  flex: 1;
}

.slider-input {
  width: 100%;
  -webkit-appearance: none;
  appearance: none;
  height: 0.06rem;
  background: rgba(255, 255, 255, 0.1);
  border-radius: var(--radius-full);
  outline: none;
}

.slider-input::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 0.24rem;
  height: 0.24rem;
  border-radius: 50%;
  background: linear-gradient(135deg, #ffd700, #ff8f00);
  box-shadow: 0 0.02rem 0.06rem rgba(0, 0, 0, 0.3);
  cursor: pointer;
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
  animation: fadeIn 0.3s ease-out;
}

.toast.success { background: rgba(76, 175, 80, 0.9); color: #fff; }
.toast.error { background: rgba(239, 83, 80, 0.9); color: #fff; }
.toast.warning { background: rgba(255, 152, 0, 0.9); color: #fff; }
.toast.info { background: rgba(33, 150, 243, 0.9); color: #fff; }

.toast-enter-active, .toast-leave-active { transition: all 0.3s ease; }
.toast-enter-from, .toast-leave-to { opacity: 0; transform: translateX(-50%) translateY(-0.2rem); }

@keyframes fadeIn {
  from { opacity: 0; transform: translateX(-50%) translateY(-0.2rem); }
  to { opacity: 1; transform: translateX(-50%) translateY(0); }
}
</style>
