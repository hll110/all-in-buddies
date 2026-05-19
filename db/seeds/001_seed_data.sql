-- ============================================================
-- 种子数据
-- ============================================================

-- 插入默认系统配置
INSERT INTO system_configs (config_key, config_value, description) VALUES
('default_initial_chips', '10000', '用户初始筹码'),
('default_small_blind', '10', '默认小盲注'),
('default_big_blind', '20', '默认大盲注'),
('default_ante', '0', '默认前注'),
('default_buy_in_min', '1000', '默认最小买入'),
('default_buy_in_max', '10000', '默认最大买入'),
('default_think_time', '30', '默认思考时间(秒)'),
('max_players_per_room', '9', '每房间最大玩家数'),
('min_players_to_start', '2', '最小开局人数'),
('room_auto_disband_minutes', '30', '房间自动解散时间(分钟)'),
('disconnect_grace_seconds', '60', '断线宽容时间(秒)'),
('max_raise_multiplier', '100', '最大加注倍数(相对于大盲)'),
('enable_side_pot', 'true', '是否启用边池'),
('enable_straddle', 'false', '是否允许straddle'),
('rake_percentage', '0', '抽水比例(%)'),
('max_rake_amount', '0', '最大抽水金额')
ON DUPLICATE KEY UPDATE config_value = VALUES(config_value);

-- 插入默认管理员 (密码: admin123)
INSERT INTO admins (username, password_hash, role) VALUES
('admin', '$2b$10$YourHashedPasswordHere', 'super')
ON DUPLICATE KEY UPDATE id=id;

-- 插入测试用户
INSERT INTO users (nickname, chips, total_played, total_won) VALUES
('玩家一', 15000, 10, 5),
('玩家二', 8000, 5, 2),
('玩家三', 20000, 20, 12)
ON DUPLICATE KEY UPDATE id=id;
