<template>
  <div class="admin-dashboard">
    <!-- 顶部导航 -->
    <div class="admin-header">
      <div class="header-left">
        <span class="header-icon">\u{1F510}</span>
        <h2>管理后台</h2>
      </div>
      <div class="header-right">
        <span class="admin-name">{{ adminName }}</span>
        <button class="logout-btn" @click="logout">退出</button>
      </div>
    </div>

    <!-- 侧边栏 + 内容 -->
    <div class="admin-body">
      <!-- 侧边栏 -->
      <div class="admin-sidebar">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          class="sidebar-item"
          :class="{ active: currentTab === tab.key }"
          @click="currentTab = tab.key"
        >
          <span>{{ tab.icon }}</span>
          <span>{{ tab.label }}</span>
        </button>
      </div>

      <!-- 内容区 -->
      <div class="admin-content">
        <!-- 仪表盘 -->
        <div v-if="currentTab === 'dashboard'" class="tab-content">
          <h3 class="tab-title">数据概览</h3>
          <div class="stat-cards">
            <div class="stat-card">
              <div class="stat-label">总用户数</div>
              <div class="stat-value">{{ stats.total_users || 0 }}</div>
            </div>
            <div class="stat-card">
              <div class="stat-label">活跃房间</div>
              <div class="stat-value">{{ stats.active_rooms || 0 }}</div>
            </div>
            <div class="stat-card">
              <div class="stat-label">进行中</div>
              <div class="stat-value">{{ stats.playing_rooms || 0 }}</div>
            </div>
            <div class="stat-card">
              <div class="stat-label">总局数</div>
              <div class="stat-value">{{ stats.total_hands || 0 }}</div>
            </div>
            <div class="stat-card">
              <div class="stat-label">今日交易</div>
              <div class="stat-value">{{ stats.today_transactions || 0 }}</div>
            </div>
            <div class="stat-card">
              <div class="stat-label">今日流入</div>
              <div class="stat-value text-green">{{ formatChips(stats.today_chips_in || 0) }}</div>
            </div>
          </div>

          <h3 class="tab-title mt-2">近7日趋势</h3>
          <div class="trend-table">
            <table>
              <thead>
                <tr>
                  <th>日期</th>
                  <th>交易数</th>
                  <th>筹码流入</th>
                  <th>筹码流出</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(row, i) in weeklyData" :key="i">
                  <td>{{ row.date }}</td>
                  <td>{{ row.transactions }}</td>
                  <td class="text-green">{{ formatChips(row.chips_in) }}</td>
                  <td class="text-red">{{ formatChips(row.chips_out) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- 用户管理 -->
        <div v-if="currentTab === 'users'" class="tab-content">
          <div class="tab-header">
            <h3 class="tab-title">用户管理</h3>
            <input
              v-model="userSearch"
              class="input search-input"
              placeholder="搜索昵称"
              @keyup.enter="loadUsers"
            />
          </div>
          <div class="data-table">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>昵称</th>
                  <th>筹码</th>
                  <th>局数</th>
                  <th>胜局</th>
                  <th>最后登录</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="u in users" :key="u.id">
                  <td>{{ u.id }}</td>
                  <td>{{ u.nickname }}</td>
                  <td class="text-gold">{{ formatChips(u.chips) }}</td>
                  <td>{{ u.total_played }}</td>
                  <td>{{ u.total_won }}</td>
                  <td>{{ formatDate(u.last_login_at) }}</td>
                  <td>
                    <button class="table-btn" @click="editUser(u)">编辑</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="pagination">
            <button class="btn btn-sm" @click="prevPage" :disabled="userPage <= 1">上一页</button>
            <span>第 {{ userPage }} 页</span>
            <button class="btn btn-sm" @click="nextPage" :disabled="!hasMoreUsers">下一页</button>
          </div>
        </div>

        <!-- 筹码审计 -->
        <div v-if="currentTab === 'audit'" class="tab-content">
          <h3 class="tab-title">筹码审计</h3>
          <div class="filter-bar">
            <select v-model="auditType" class="input" @change="loadAudit">
              <option value="">全部类型</option>
              <option value="buy_in">买入</option>
              <option value="win">赢取</option>
              <option value="loss">损失</option>
              <option value="admin_adjust">管理调整</option>
            </select>
          </div>
          <div class="data-table">
            <table>
              <thead>
                <tr>
                  <th>时间</th>
                  <th>用户</th>
                  <th>类型</th>
                  <th>金额</th>
                  <th>余额</th>
                  <th>管理员</th>
                  <th>理由</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="log in auditLogs" :key="log.id">
                  <td>{{ formatDate(log.created_at) }}</td>
                  <td>{{ log.nickname }}</td>
                  <td>
                    <span class="badge" :class="log.transaction_type">{{ typeLabel(log.transaction_type) }}</span>
                  </td>
                  <td :class="log.amount > 0 ? 'text-green' : 'text-red'">
                    {{ log.amount > 0 ? '+' : '' }}{{ formatChips(log.amount) }}
                  </td>
                  <td>{{ formatChips(log.balance_after) }}</td>
                  <td>{{ log.admin_name || '-' }}</td>
                  <td class="truncate" style="max-width: 2rem;">{{ log.admin_reason || '-' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- 房间监控 -->
        <div v-if="currentTab === 'rooms'" class="tab-content">
          <h3 class="tab-title">房间监控</h3>
          <div class="data-table">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>房间号</th>
                  <th>房主</th>
                  <th>状态</th>
                  <th>人数</th>
                  <th>盲注</th>
                  <th>创建时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in rooms" :key="r.id">
                  <td>{{ r.id }}</td>
                  <td class="text-gold font-bold">{{ r.room_code }}</td>
                  <td>{{ r.host_name }}</td>
                  <td>
                    <span class="badge" :class="r.status">{{ statusLabel(r.status) }}</span>
                  </td>
                  <td>{{ r.actual_players }}/{{ r.max_players }}</td>
                  <td>{{ r.small_blind }}/{{ r.big_blind }}</td>
                  <td>{{ formatDate(r.created_at) }}</td>
                  <td>
                    <button class="table-btn danger" @click="disbandRoom(r.id)">解散</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- 系统配置 -->
        <div v-if="currentTab === 'config'" class="tab-content">
          <h3 class="tab-title">全局参数配置</h3>
          <div class="config-form">
            <div v-for="cfg in configs" :key="cfg.config_key" class="config-item">
              <div class="config-info">
                <label>{{ cfg.config_key }}</label>
                <p class="config-desc">{{ cfg.description }}</p>
              </div>
              <div class="config-input">
                <input
                  v-model="cfg.config_value"
                  class="input"
                  @blur="saveConfig(cfg)"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 编辑用户弹窗 -->
    <Teleport to="body">
      <div v-if="editModal" class="modal-overlay" @click.self="editModal = false">
        <div class="edit-modal">
          <h3>修改用户筹码</h3>
          <p class="edit-user">用户: {{ editingUser?.nickname }} (当前: {{ formatChips(editingUser?.chips) }})</p>
          <div class="form-group">
            <label>变动金额 (+增加, -减少)</label>
            <input v-model.number="editAmount" type="number" class="input" placeholder="如: 1000 或 -500" />
          </div>
          <div class="form-group">
            <label>操作理由 (必填)</label>
            <input v-model="editReason" class="input" placeholder="说明修改原因" />
          </div>
          <div class="form-actions">
            <button class="btn btn-secondary" @click="editModal = false">取消</button>
            <button class="btn btn-primary" @click="saveUserChips" :disabled="!editReason">保存</button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { formatChips } from '../../utils/poker';

const router = useRouter();

const currentTab = ref('dashboard');
const adminName = ref('管理员');

const tabs = [
  { key: 'dashboard', label: '仪表盘', icon: '\u{1F4CA}' },
  { key: 'users', label: '用户管理', icon: '\u{1F465}' },
  { key: 'audit', label: '筹码审计', icon: '\u{1F4CB}' },
  { key: 'rooms', label: '房间监控', icon: '\u{1F3EA}' },
  { key: 'config', label: '系统配置', icon: '\u2699\uFE0F' },
];

// Dashboard
const stats = ref<Record<string, any>>({});
const weeklyData = ref<any[]>([]);

// Users
const users = ref<any[]>([]);
const userSearch = ref('');
const userPage = ref(1);
const hasMoreUsers = ref(true);

// Audit
const auditLogs = ref<any[]>([]);
const auditType = ref('');

// Rooms
const rooms = ref<any[]>([]);

// Config
const configs = ref<any[]>([]);

// Edit
const editModal = ref(false);
const editingUser = ref<any>(null);
const editAmount = ref(0);
const editReason = ref('');

onMounted(() => {
  const token = localStorage.getItem('admin_token');
  if (!token) {
    router.push('/admin');
    return;
  }
  loadAll();
});

async function loadAll() {
  loadDashboard();
  loadUsers();
  loadAudit();
  loadRooms();
  loadConfigs();
}

async function api(url: string, options?: RequestInit) {
  const token = localStorage.getItem('admin_token');
  const res = await fetch(url, {
    ...options,
    headers: {
      ...options?.headers,
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });
  return res.json();
}

async function loadDashboard() {
  const data = await api('/api/admin/dashboard');
  if (data.success) {
    stats.value = data.data.stats;
    weeklyData.value = data.data.weeklyData;
  }
}

async function loadUsers() {
  const data = await api(`/api/admin/users?page=${userPage.value}&limit=20&search=${userSearch.value}`);
  if (data.success) {
    users.value = data.data;
    hasMoreUsers.value = data.data.length === 20;
  }
}

async function loadAudit() {
  const data = await api(`/api/admin/audit/chips?page=1&limit=50&type=${auditType.value}`);
  if (data.success) {
    auditLogs.value = data.data;
  }
}

async function loadRooms() {
  const data = await api('/api/admin/rooms');
  if (data.success) {
    rooms.value = data.data;
  }
}

async function loadConfigs() {
  const data = await api('/api/admin/configs');
  if (data.success) {
    configs.value = data.data;
  }
}

async function saveConfig(cfg: any) {
  await api(`/api/admin/configs/${cfg.config_key}`, {
    method: 'PUT',
    body: JSON.stringify({ value: cfg.config_value, description: cfg.description }),
  });
}

function editUser(u: any) {
  editingUser.value = u;
  editAmount.value = 0;
  editReason.value = '';
  editModal.value = true;
}

async function saveUserChips() {
  if (!editingUser.value || !editReason.value) return;
  await api(`/api/admin/users/${editingUser.value.id}/chips`, {
    method: 'POST',
    body: JSON.stringify({ amount: editAmount.value, reason: editReason.value }),
  });
  editModal.value = false;
  loadUsers();
  loadAudit();
}

async function disbandRoom(roomId: number) {
  if (!confirm('确认解散该房间?')) return;
  await api(`/api/admin/rooms/${roomId}/disband`, { method: 'POST' });
  loadRooms();
}

function prevPage() {
  if (userPage.value > 1) {
    userPage.value--;
    loadUsers();
  }
}

function nextPage() {
  userPage.value++;
  loadUsers();
}

function logout() {
  localStorage.removeItem('admin_token');
  router.push('/admin');
}

function formatDate(date: string) {
  if (!date) return '-';
  return new Date(date).toLocaleString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function typeLabel(type: string) {
  const map: Record<string, string> = {
    buy_in: '买入', win: '赢取', loss: '损失', refund: '退款',
    admin_adjust: '管理调整', gift: '赠送', penalty: '惩罚'
  };
  return map[type] || type;
}

function statusLabel(status: string) {
  const map: Record<string, string> = {
    waiting: '等待中', playing: '游戏中', paused: '暂停',
    finished: '已结束', disbanded: '已解散'
  };
  return map[status] || status;
}
</script>

<style scoped>
.admin-dashboard {
  width: 100%;
  min-height: 100vh;
  background: var(--color-bg-primary);
  color: var(--color-text-primary);
  display: flex;
  flex-direction: column;
}

.admin-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.16rem 0.3rem;
  background: rgba(0, 0, 0, 0.6);
  border-bottom: 0.01rem solid var(--color-border);
  backdrop-filter: blur(0.1rem);
}

.header-left {
  display: flex;
  align-items: center;
  gap: 0.1rem;
}

.header-icon {
  font-size: 0.32rem;
}

.header-left h2 {
  font-size: var(--font-size-lg);
  font-weight: 700;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 0.16rem;
}

.admin-name {
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.logout-btn {
  padding: 0.06rem 0.16rem;
  background: rgba(239, 83, 80, 0.15);
  border: 0.01rem solid rgba(239, 83, 80, 0.3);
  border-radius: var(--radius-sm);
  color: #ef5350;
  font-size: var(--font-size-sm);
  cursor: pointer;
}

.admin-body {
  flex: 1;
  display: flex;
  overflow: hidden;
}

.admin-sidebar {
  width: 2.4rem;
  background: rgba(0, 0, 0, 0.4);
  border-right: 0.01rem solid var(--color-border);
  display: flex;
  flex-direction: column;
  padding: 0.16rem 0.08rem;
  gap: 0.04rem;
}

.sidebar-item {
  display: flex;
  align-items: center;
  gap: 0.1rem;
  padding: 0.12rem 0.16rem;
  background: transparent;
  border: none;
  border-radius: var(--radius-md);
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  cursor: pointer;
  transition: all 0.2s;
  text-align: left;
}

.sidebar-item:hover,
.sidebar-item.active {
  background: rgba(255, 215, 0, 0.1);
  color: var(--color-accent-gold);
}

.admin-content {
  flex: 1;
  overflow-y: auto;
  padding: 0.3rem;
}

.tab-content {
  animation: fadeIn 0.3s ease-out;
}

.tab-title {
  font-size: var(--font-size-lg);
  font-weight: 700;
  margin-bottom: 0.2rem;
}

.tab-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.2rem;
}

.mt-2 {
  margin-top: 0.3rem;
}

.stat-cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(2.2rem, 1fr));
  gap: 0.12rem;
  margin-bottom: 0.2rem;
}

.stat-card {
  padding: 0.2rem;
  background: var(--color-bg-card);
  border-radius: var(--radius-md);
  border: 0.01rem solid var(--color-border);
}

.stat-label {
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
  margin-bottom: 0.06rem;
}

.stat-value {
  font-size: var(--font-size-xl);
  font-weight: 700;
}

.data-table {
  overflow-x: auto;
  border-radius: var(--radius-md);
  border: 0.01rem solid var(--color-border);
}

.data-table table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--font-size-sm);
}

.data-table th,
.data-table td {
  padding: 0.12rem 0.16rem;
  text-align: left;
  border-bottom: 0.01rem solid var(--color-border);
}

.data-table th {
  background: rgba(0, 0, 0, 0.3);
  font-weight: 600;
  color: var(--color-text-secondary);
  white-space: nowrap;
}

.data-table td {
  color: var(--color-text-primary);
}

.data-table tr:hover td {
  background: rgba(255, 255, 255, 0.02);
}

.badge {
  padding: 0.02rem 0.08rem;
  border-radius: var(--radius-sm);
  font-size: var(--font-size-xs);
  font-weight: 500;
}

.badge.waiting { background: rgba(33, 150, 243, 0.15); color: #64b5f6; }
.badge.playing { background: rgba(76, 175, 80, 0.15); color: #81c784; }
.badge.finished { background: rgba(158, 158, 158, 0.15); color: #bdbdbd; }
.badge.disbanded { background: rgba(239, 83, 80, 0.15); color: #e57373; }
.badge.buy_in { background: rgba(33, 150, 243, 0.15); color: #64b5f6; }
.badge.win { background: rgba(76, 175, 80, 0.15); color: #81c784; }
.badge.loss { background: rgba(239, 83, 80, 0.15); color: #e57373; }
.badge.admin_adjust { background: rgba(255, 152, 0, 0.15); color: #ffb74d; }

.table-btn {
  padding: 0.04rem 0.1rem;
  background: rgba(255, 255, 255, 0.06);
  border: 0.01rem solid rgba(255, 255, 255, 0.1);
  border-radius: var(--radius-sm);
  color: var(--color-text-secondary);
  font-size: var(--font-size-xs);
  cursor: pointer;
  transition: all 0.2s;
}

.table-btn:hover {
  background: rgba(255, 255, 255, 0.1);
}

.table-btn.danger {
  color: #ef5350;
  border-color: rgba(239, 83, 80, 0.2);
}

.pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.16rem;
  margin-top: 0.2rem;
}

.filter-bar {
  margin-bottom: 0.16rem;
}

.filter-bar select {
  width: auto;
  min-width: 2rem;
}

.config-form {
  display: flex;
  flex-direction: column;
  gap: 0.12rem;
}

.config-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.14rem 0.2rem;
  background: var(--color-bg-card);
  border-radius: var(--radius-md);
  border: 0.01rem solid var(--color-border);
}

.config-info {
  display: flex;
  flex-direction: column;
  gap: 0.02rem;
}

.config-info label {
  font-size: var(--font-size-sm);
  font-weight: 600;
}

.config-desc {
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

.config-input {
  width: 3rem;
}

.config-input input {
  text-align: right;
}

.search-input {
  width: 3rem;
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

.edit-modal {
  width: 100%;
  max-width: 5rem;
  padding: 0.3rem;
  background: var(--color-bg-card);
  border-radius: var(--radius-lg);
  border: 0.01rem solid var(--color-border);
  display: flex;
  flex-direction: column;
  gap: 0.16rem;
}

.edit-modal h3 {
  font-size: var(--font-size-lg);
  font-weight: 700;
}

.edit-user {
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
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

.form-actions {
  display: flex;
  gap: 0.1rem;
  margin-top: 0.06rem;
}

.form-actions .btn {
  flex: 1;
}

.trend-table {
  overflow-x: auto;
}

.trend-table table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--font-size-sm);
}

.trend-table th,
.trend-table td {
  padding: 0.1rem 0.16rem;
  text-align: left;
  border-bottom: 0.01rem solid var(--color-border);
}

.trend-table th {
  background: rgba(0, 0, 0, 0.3);
  color: var(--color-text-secondary);
}

@keyframes fadeIn {
  from { opacity: 0; transform: translateY(0.1rem); }
  to { opacity: 1; transform: translateY(0); }
}

@media (max-width: 768px) {
  .admin-sidebar {
    width: auto;
    flex-direction: row;
    overflow-x: auto;
    padding: 0.08rem;
  }
  .sidebar-item span:last-child {
    display: none;
  }
  .admin-body {
    flex-direction: column;
  }
}
</style>
