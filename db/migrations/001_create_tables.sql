-- ============================================================
-- 德州扑克游戏数据库迁移
-- 五张核心表: users, rooms, game_records, player_actions, chip_transactions
-- ============================================================

-- 1. 用户表 (免注册快速进入)
CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  openid VARCHAR(64) UNIQUE COMMENT '微信openid',
  unionid VARCHAR(64) COMMENT '微信unionid',
  nickname VARCHAR(64) NOT NULL DEFAULT '游客',
  avatar_url VARCHAR(255) COMMENT '头像URL',
  chips BIGINT UNSIGNED NOT NULL DEFAULT 10000 COMMENT '当前筹码余额',
  total_played INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '总局数',
  total_won INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '总胜局数',
  best_hand VARCHAR(20) COMMENT '最佳牌型',
  ip_address VARCHAR(45) COMMENT '最后登录IP',
  last_login_at DATETIME COMMENT '最后登录时间',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_openid (openid),
  INDEX idx_nickname (nickname)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户表';

-- 2. 房间表
CREATE TABLE IF NOT EXISTS rooms (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  room_code CHAR(6) NOT NULL UNIQUE COMMENT '6位房间号',
  password VARCHAR(16) COMMENT '房间密码(空为公开房)',
  host_id BIGINT UNSIGNED NOT NULL COMMENT '房主ID',
  max_players TINYINT UNSIGNED NOT NULL DEFAULT 9 COMMENT '最大人数(2-9)',
  status ENUM('waiting', 'playing', 'paused', 'finished', 'disbanded') NOT NULL DEFAULT 'waiting' COMMENT '房间状态',
  game_type ENUM('texas_holdem') NOT NULL DEFAULT 'texas_holdem' COMMENT '游戏类型',
  small_blind INT UNSIGNED NOT NULL DEFAULT 10 COMMENT '小盲注',
  big_blind INT UNSIGNED NOT NULL DEFAULT 20 COMMENT '大盲注',
  ante INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '前注',
  buy_in_min INT UNSIGNED NOT NULL DEFAULT 1000 COMMENT '最小买入',
  buy_in_max INT UNSIGNED NOT NULL DEFAULT 10000 COMMENT '最大买入',
  think_time TINYINT UNSIGNED NOT NULL DEFAULT 30 COMMENT '思考时间(秒)',
  is_password_protected BOOLEAN NOT NULL DEFAULT FALSE COMMENT '是否密码房',
  current_players TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '当前人数',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  disbanded_at DATETIME COMMENT '解散时间',
  INDEX idx_room_code (room_code),
  INDEX idx_status (status),
  INDEX idx_host_id (host_id),
  FOREIGN KEY (host_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='房间表';

-- 3. 牌局记录表
CREATE TABLE IF NOT EXISTS game_records (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  room_id BIGINT UNSIGNED NOT NULL COMMENT '房间ID',
  hand_number INT UNSIGNED NOT NULL COMMENT '第几手牌',
  dealer_seat TINYINT UNSIGNED NOT NULL COMMENT '庄家座位',
  small_blind_seat TINYINT UNSIGNED NOT NULL COMMENT '小盲座位',
  big_blind_seat TINYINT UNSIGNED NOT NULL COMMENT '大盲座位',
  community_cards VARCHAR(30) COMMENT '公共牌(逗号分隔如: Ah,Kd,Qc)',
  pot_amount BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '主池金额',
  side_pots JSON COMMENT '边池结构 [{seat, amount, winners}]',
  deck_state TEXT COMMENT '牌堆状态(审计用)',
  started_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  ended_at DATETIME COMMENT '结束时间',
  status ENUM('preflop', 'flop', 'turn', 'river', 'showdown', 'finished') NOT NULL DEFAULT 'preflop',
  INDEX idx_room_hand (room_id, hand_number),
  FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='牌局记录表';

-- 4. 玩家动作表
CREATE TABLE IF NOT EXISTS player_actions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  game_record_id BIGINT UNSIGNED NOT NULL COMMENT '牌局ID',
  user_id BIGINT UNSIGNED NOT NULL COMMENT '用户ID',
  seat_number TINYINT UNSIGNED NOT NULL COMMENT '座位号(0-8)',
  action_type ENUM('fold', 'check', 'call', 'raise', 'all_in', 'bet', 'small_blind', 'big_blind', 'ante') NOT NULL COMMENT '动作类型',
  amount INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '动作金额',
  hole_cards VARCHAR(15) COMMENT '手牌(仅showdown时记录如: Ah,Kd)',
  hand_rank VARCHAR(20) COMMENT '最终牌型',
  action_time INT UNSIGNED COMMENT '思考时间(毫秒)',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_game_seat (game_record_id, seat_number),
  INDEX idx_user (user_id),
  FOREIGN KEY (game_record_id) REFERENCES game_records(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='玩家动作表';

-- 5. 筹码交易表(审计日志)
CREATE TABLE IF NOT EXISTS chip_transactions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL COMMENT '用户ID',
  room_id BIGINT UNSIGNED COMMENT '房间ID(可为空)',
  game_record_id BIGINT UNSIGNED COMMENT '牌局ID(可为空)',
  transaction_type ENUM('buy_in', 'win', 'loss', 'refund', 'admin_adjust', 'gift', 'penalty') NOT NULL COMMENT '交易类型',
  amount BIGINT NOT NULL COMMENT '变动金额(正为增加,负为减少)',
  balance_after BIGINT NOT NULL COMMENT '变动后余额',
  admin_id BIGINT UNSIGNED COMMENT '管理员ID(admin_adjust时)',
  admin_reason TEXT COMMENT '管理员操作理由',
  ip_address VARCHAR(45) COMMENT '操作IP',
  metadata JSON COMMENT '额外元数据',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_created (user_id, created_at),
  INDEX idx_room (room_id),
  INDEX idx_type (transaction_type),
  INDEX idx_admin (admin_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='筹码交易审计表';

-- 管理员表
CREATE TABLE IF NOT EXISTS admins (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(32) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL COMMENT 'bcrypt哈希',
  role ENUM('super', 'normal') NOT NULL DEFAULT 'normal',
  last_login_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='管理员表';

-- 系统配置表
CREATE TABLE IF NOT EXISTS system_configs (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  config_key VARCHAR(64) NOT NULL UNIQUE,
  config_value TEXT NOT NULL,
  description VARCHAR(255),
  updated_by BIGINT UNSIGNED,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_key (config_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='系统配置表';

-- 在线用户表(用于房间管理)
CREATE TABLE IF NOT EXISTS room_players (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  room_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  seat_number TINYINT UNSIGNED NOT NULL,
  status ENUM('waiting', 'playing', 'folded', 'all_in', 'left', 'disconnected') NOT NULL DEFAULT 'waiting',
  buy_in_amount INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '买入金额',
  current_chips INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '当前桌上筹码',
  is_host BOOLEAN NOT NULL DEFAULT FALSE,
  joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  left_at DATETIME,
  last_activity_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_room_seat (room_id, seat_number),
  UNIQUE KEY uk_room_user (room_id, user_id),
  INDEX idx_room_status (room_id, status),
  FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='房间玩家关系表';
