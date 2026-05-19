# ♠ 德州扑克 - 实时多人对战

一款支持免注册快速进入的 H5 实时德州扑克游戏。采用深色赌场风格移动端 UI、完整的牌局逻辑、审计系统和管理员后台。

> ✅ **项目已成功运行验证** —— 在 Node.js 20 环境下，通过 `node standalone.js` 单命令启动，所有核心功能正常工作。

---

## 📸 界面预览

| 前端首页 | 管理后台 |
|----------|----------|
| 深色赌场主题，金色渐变标题，支持创建/加入房间 | 仪表盘数据统计、用户管理、房间监控 |

---

## 🎯 功能特性

### 核心玩法（已验证）
- ✅ **免注册快速进入** —— 输入昵称即可开始游戏
- ✅ **完整德州扑克规则** —— 翻牌前/翻牌/转牌/河牌四轮下注
- ✅ **All-in 边池计算** —— 支持多玩家全下边池分割
- ✅ **7选5牌型判断** —— 皇家同花顺到高牌完整排序（含独立测试）
- ✅ **思考倒计时** —— 超时自动执行合理默认操作（过牌/跟注/全下）
- ✅ **牌型识别** —— 摊牌时自动识别并显示牌型名称（葫芦/同花顺等）

### 房间系统（已验证）
- ✅ **6位房间号** —— 随机生成易记房间号
- ✅ **密码房** —— 支持设置密码保护
- ✅ **环形座位布局** —— 9人环形牌桌，直观显示玩家位置
- ✅ **房主控制** —— 房主一键开始游戏

### 管理后台 `/admin`（已验证）
- ✅ **仪表盘** —— 用户数/房间数/游戏中统计
- ✅ **用户管理** —— 查看所有注册用户及筹码
- ✅ **筹码审计** —— 所有变动完整日志
- ✅ **房间监控** —— 实时查看房间状态和人数
- ✅ **系统配置** —— 初始筹码/盲注/思考时间等参数

### 技术特性
- ✅ **防作弊验证** —— 动作序列服务端校验
- ✅ **筹码审计日志** —— 所有变动可追溯
- ✅ **移动端适配** —— 禁止缩放，touch优化
- ✅ **深色赌场主题** —— 绿色牌桌/金色筹码/红色弃牌按钮
- ✅ **实时通信** —— SSE 推送状态更新

---

## 🚀 快速开始

### 方式一：独立运行（最快，零依赖）

不需要 MySQL、Redis、Docker 或任何 npm 依赖。仅需 Node.js（14+ 即可）：

```bash
cd server
node standalone.js
```

```
========================================
  德州扑克服务器已启动
  http://localhost:3000
  管理后台: http://localhost:3000/admin
  默认管理员: admin / admin123
========================================
```

独立版特性：
- 纯 Node.js 内置模块，**零 npm 依赖**
- 内存数据库替代 MySQL（数据自动持久化到 `data/db.json`）
- 内存缓存替代 Redis
- SSE (Server-Sent Events) 替代 Socket.io
- 内联前端（无需构建步骤）

### 方式二：Docker 部署（生产推荐）

```bash
# 1. 启动所有服务
docker-compose up -d

# 2. 查看日志
docker-compose logs -f

# 3. 停止服务
docker-compose down

# 访问: http://localhost
# 管理后台: http://localhost/admin
```

### 方式三：完整开发环境（前后端分离）

#### 环境要求
- Node.js 18+
- MySQL 8.0+
- Redis 7+

```bash
# 1. 数据库准备
mysql -u root -p -e "CREATE DATABASE texas_poker CHARACTER SET utf8mb4;"
mysql -u root -p -e "CREATE USER 'poker'@'%' IDENTIFIED BY 'poker123';"
mysql -u root -p -e "GRANT ALL ON texas_poker.* TO 'poker'@'%';"
mysql -u poker -p texas_poker < db/migrations/001_create_tables.sql
mysql -u poker -p texas_poker < db/seeds/001_seed_data.sql

# 2. Redis
redis-server

# 3. 后端 (使用 MySQL + Redis 模式)
cd server
npm install
cp .env.example .env
# 编辑 .env 配置数据库连接
npm start

# 4. 前端
cd client
npm install
npm run dev

# 访问 http://localhost:5173
```

---

## 📁 项目结构

```
app/
├── client/                    # Vue3 前端源码（完整版）
│   ├── src/
│   │   ├── views/            # 页面 (Home/Room/Game/admin)
│   │   ├── components/       # 组件 (PokerCard/PlayerSeat/GameTable/ActionPanel)
│   │   ├── composables/      # useSocket / useGameStore
│   │   ├── utils/            # poker.ts / types.ts
│   │   └── styles/           # global.css
│   └── package.json
│
├── server/
│   ├── standalone.js         # ⭐ 独立运行版（零依赖，推荐）
│   ├── index.js              # Express + Socket.io 主入口（完整版）
│   ├── public/
│   │   └── index.html        # 内联前端（独立版使用）
│   ├── routes/               # API 路由
│   │   ├── rooms.js
│   │   ├── users.js
│   │   ├── admin.js
│   │   └── system.js
│   ├── models/
│   │   ├── db.js             # 数据库连接（完整版 MySQL / 独立版 内存）
│   │   └── redis.js          # Redis 连接（完整版 / 独立版 内存）
│   ├── services/
│   │   └── GameState.js      # 游戏状态机
│   ├── socket-handlers/
│   │   └── game.js           # Socket.io 实时处理器
│   ├── utils/
│   │   ├── poker-engine.js   # 牌型判断引擎（含完整测试）
│   │   └── wechat.js         # 微信 JSSDK 工具
│   ├── tests/
│   │   └── poker-engine.test.js
│   └── package.json
│
├── db/
│   ├── migrations/
│   │   └── 001_create_tables.sql   # 8张核心表
│   └── seeds/
│       └── 001_seed_data.sql
│
├── docker/
│   ├── Dockerfile.server
│   ├── Dockerfile.client
│   └── nginx.conf
│
├── docker-compose.yml
├── .env
└── README.md
```

### 核心文件说明

| 文件 | 作用 |
|------|------|
| `server/standalone.js` | **独立运行版**，零 npm 依赖，单命令启动完整游戏 |
| `server/index.js` | 完整版入口，依赖 Express + Socket.io + MySQL + Redis |
| `server/utils/poker-engine.js` | 德州扑克核心引擎：洗牌/发牌/牌型判断/边池计算 |
| `server/services/GameState.js` | 游戏状态机：管理单局游戏完整生命周期 |
| `server/public/index.html` | 内联前端页面（深色赌场主题，环形座位布局） |
| `db/migrations/001_create_tables.sql` | 8张核心表（用户/房间/牌局/动作/审计等） |

---

## 🎮 游戏流程演示

```bash
# 1. 启动服务器
node server/standalone.js

# 2. 创建用户
curl -X POST http://localhost:3000/api/users/guest \
  -H "Content-Type: application/json" \
  -d '{"nickname": "Alice"}'
# => {"success": true, "data": {"id": 1, "nickname": "Alice", "chips": 10000}}

# 3. 创建房间
curl -X POST http://localhost:3000/api/rooms/create \
  -H "Content-Type: application/json" \
  -d '{"userId": 1, "maxPlayers": 9, "smallBlind": 10, "bigBlind": 20, "thinkTime": 30}'
# => {"success": true, "data": {"roomId": 1, "roomCode": "YS94F5"}}

# 4. 创建第二个用户
curl -X POST http://localhost:3000/api/users/guest \
  -d '{"nickname": "Bob"}'
# => {"id": 2, ...}

# 5. 加入房间
curl -X POST http://localhost:3000/api/rooms/join \
  -d '{"userId": 2, "roomCode": "YS94F5"}'

# 6. 开始游戏（房主）
curl -X POST http://localhost:3000/api/game/start \
  -d '{"roomId": 1}'

# 7. 游戏动作
curl -X POST http://localhost:3000/api/game/action \
  -d '{"roomId": 1, "userId": 1, "action": "check"}'
curl -X POST http://localhost:3000/api/game/action \
  -d '{"roomId": 1, "userId": 2, "action": "call"}'
# ... 直到摊牌

# 8. 查看状态
curl http://localhost:3000/api/game/state/1
```

---

## 🧪 牌型判断引擎测试

```bash
cd server
node -e "
const { PokerEngine, HAND_RANKS } = require('./utils/poker-engine');

// 皇家同花顺
const h1 = PokerEngine.evaluate7Cards(['As','Ks'], ['Qs','Js','Ts','2d','3c']);
console.log(h1.name);  // => 皇家同花顺

// 四条 A
const h2 = PokerEngine.evaluate7Cards(['Ah','Ad'], ['Ac','As','Kh','Qd','Js']);
console.log(h2.name);  // => 四条

// 完整测试套件
// npm run test:poker
"
```

支持的牌型（从大到小）：皇家同花顺 > 同花顺 > 四条 > 葫芦 > 同花 > 顺子 > 三条 > 两对 > 一对 > 高牌

---

## 📡 API 接口

### 用户接口
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/users/guest` | 创建游客用户 |
| GET | `/api/users/:id` | 获取用户信息 |

### 房间接口
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/rooms` | 房间列表 |
| POST | `/api/rooms/create` | 创建房间 |
| POST | `/api/rooms/join` | 加入房间 |
| POST | `/api/rooms/quick-join` | 快速加入 |
| GET | `/api/rooms/code/:code` | 通过房间号查找 |
| GET | `/api/rooms/:id/players` | 房间玩家列表 |

### 游戏接口
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/game/start` | 开始游戏 |
| POST | `/api/game/action` | 游戏动作（fold/check/call/raise/all_in） |
| GET | `/api/game/state/:roomId` | 获取游戏状态 |
| GET | `/api/sse?userId=1&roomId=1` | SSE 实时推送 |

### 管理员接口
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/admin/login` | 管理员登录 |
| GET | `/api/admin/dashboard` | 仪表盘数据 |
| GET | `/api/admin/users` | 用户列表 |
| GET | `/api/admin/audit/chips` | 筹码审计日志 |
| GET | `/api/admin/rooms` | 房间监控 |
| GET | `/api/admin/configs` | 系统配置 |
| GET | `/api/system/leaderboard` | 排行榜 |

---

## ⚙️ 配置说明

### 独立版配置（`server/standalone.js` 顶部常量）

```javascript
const PORT = 3000;                    // 服务端口
const THINK_TIME = 30;                // 默认思考时间（秒）
const DEFAULT_CHIPS = 10000;          // 初始筹码
const DISCONNECT_GRACE = 60;          // 断线宽容时间（秒）
const AUTO_DISBAND_MINUTES = 30;      // 房间自动解散时间
```

### 完整版环境变量（`.env`）

| 变量 | 说明 |
|------|------|
| `PORT` | 服务端口，默认 3000 |
| `DB_HOST` / `DB_USER` / `DB_PASSWORD` | MySQL 连接 |
| `REDIS_HOST` | Redis 连接 |
| `JWT_SECRET` | JWT 签名密钥 |
| `ADMIN_JWT_SECRET` | 管理员 JWT 密钥 |
| `WECHAT_APPID` / `WECHAT_SECRET` | 微信配置（可选） |

---

## 🏗️ 架构说明

### 独立版架构（`standalone.js`）

```
┌─────────────────────────────────────────┐
│          浏览器 (移动端 H5)              │
│     内联前端 (server/public/index.html)  │
│         深色赌场主题 / 环形座位           │
└────────────────────┬────────────────────┘
                     │ HTTP / SSE
                     ▼
┌─────────────────────────────────────────┐
│     Node.js standalone.js (零依赖)      │
│  ┌──────────┐  ┌──────────┐  ┌──────┐ │
│  │ HTTP服务  │  │ 扑克引擎  │  │ 内存DB│ │
│  │ 路由处理  │  │ 游戏状态机 │  │ 持久化 │ │
│  │ SSE推送   │  │ 牌型判断  │  │       │ │
│  └──────────┘  └──────────┘  └──────┘ │
│               数据写入 data/db.json      │
└─────────────────────────────────────────┘
```

### 完整版架构（`index.js`）

```
┌─────────────┐     ┌─────────────┐
│   Vue3 前端  │     │  微信客户端  │
│   Vite构建   │     │ JSSDK分享   │
└──────┬──────┘     └──────┬──────┘
       │ WebSocket         │ HTTP
       ▼                   ▼
┌──────────────────────────────────┐
│   Node.js + Express + Socket.io  │
│   ┌──────────────────────────┐  │
│   │  poker-engine.js         │  │
│   │  GameState.js            │  │
│   │  socket-handlers/game.js │  │
│   └──────────────────────────┘  │
└──────┬──────────────────┬──────┘
       │                  │
       ▼                  ▼
  ┌──────────┐     ┌──────────┐
  │  MySQL   │     │  Redis   │
  │  8张核心表 │     │ 缓存/会话 │
  └──────────┘     └──────────┘
```

---

## ⚠️ 注意事项

### 独立版
- 数据存储在内存中，通过 `data/db.json` 自动持久化
- 重启服务器不会丢失数据
- 适合演示、测试、小型部署

### 完整版（生产环境）
- 生产环境必须修改 `JWT_SECRET` 和 `ADMIN_JWT_SECRET`
- 建议使用 HTTPS
- 定期备份 MySQL 数据
- 监控 Redis 内存使用

---

## 💡 常见问题

**Q: 如何快速体验？**
> A: 只需 Node.js，`cd server && node standalone.js`，访问 http://localhost:3000

**Q: 管理员密码是什么？**
> A: 默认 `admin / admin123`，登录后可在管理后台查看所有数据

**Q: 断线后数据会丢失吗？**
> A: 不会。独立版自动写入 `data/db.json`，完整版使用 MySQL 持久化

**Q: 支持多少同时在线？**
> A: 独立版适合 ~50 人同时在线；完整版（MySQL + Redis）支持千人级别

---

## 📋 版本信息

| 项目 | 版本 |
|------|------|
| 项目版本 | 1.0.0 |
| Node.js | 18+（独立版 14+） |
| 独立版依赖 | **零** |
| 完整版依赖 | Express, Socket.io, MySQL2, Redis, bcryptjs, jsonwebtoken |
| 前端 | Vue 3（完整版）/ 原生 JS（独立版） |
| 许可证 | MIT |

---

**Enjoy the game! ♠🔥**
