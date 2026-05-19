/**
 * 管理员后台路由
 * 所有接口需要管理员认证
 */
const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { query, transaction } = require('../models/db');

// 管理员登录
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const admins = await query('SELECT * FROM admins WHERE username = ?', [username]);

    if (admins.length === 0 || !await bcrypt.compare(password, admins[0].password_hash)) {
      return res.status(401).json({ success: false, error: '用户名或密码错误' });
    }

    const token = jwt.sign(
      { id: admins[0].id, username, role: admins[0].role },
      process.env.ADMIN_JWT_SECRET,
      { expiresIn: '24h' }
    );

    await query('UPDATE admins SET last_login_at = NOW() WHERE id = ?', [admins[0].id]);

    res.json({ success: true, data: { token, username, role: admins[0].role } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 认证中间件
const adminAuth = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) return res.status(401).json({ error: '未提供认证令牌' });

    const decoded = jwt.verify(token, process.env.ADMIN_JWT_SECRET);
    req.admin = decoded;
    next();
  } catch (err) {
    res.status(401).json({ error: '认证失败' });
  }
};

// 仪表盘数据
router.get('/dashboard', adminAuth, async (req, res) => {
  try {
    const stats = await query(`
      SELECT 
        (SELECT COUNT(*) FROM users) as total_users,
        (SELECT COUNT(*) FROM rooms WHERE status != 'disbanded') as active_rooms,
        (SELECT COUNT(*) FROM rooms WHERE status = 'playing') as playing_rooms,
        (SELECT COUNT(*) FROM game_records) as total_hands,
        (SELECT COUNT(*) FROM chip_transactions WHERE DATE(created_at) = CURDATE()) as today_transactions,
        (SELECT COALESCE(SUM(amount), 0) FROM chip_transactions WHERE amount > 0 AND DATE(created_at) = CURDATE()) as today_chips_in,
        (SELECT COALESCE(SUM(ABS(amount)), 0) FROM chip_transactions WHERE amount < 0 AND DATE(created_at) = CURDATE()) as today_chips_out
    `);

    // 最近7日数据
    const weeklyData = await query(`
      SELECT 
        DATE(created_at) as date,
        COUNT(*) as transactions,
        COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0) as chips_in,
        COALESCE(SUM(CASE WHEN amount < 0 THEN ABS(amount) ELSE 0 END), 0) as chips_out
      FROM chip_transactions
      WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)
      GROUP BY DATE(created_at)
      ORDER BY date DESC
    `);

    res.json({ success: true, data: { stats: stats[0], weeklyData } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 用户管理
router.get('/users', adminAuth, async (req, res) => {
  try {
    const { page = 1, limit = 20, search } = req.query;
    const offset = (page - 1) * limit;
    let sql = 'SELECT id, nickname, chips, total_played, total_won, last_login_at, created_at FROM users';
    const params = [];

    if (search) {
      sql += ' WHERE nickname LIKE ?';
      params.push(`%${search}%`);
    }

    sql += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(parseInt(limit), parseInt(offset));

    const users = await query(sql, params);
    const countResult = await query('SELECT COUNT(*) as total FROM users');

    res.json({ success: true, data: users, total: countResult[0].total });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 修改用户筹码
router.post('/users/:userId/chips', adminAuth, async (req, res) => {
  try {
    const { userId } = req.params;
    const { amount, reason } = req.body;
    const adminId = req.admin.id;

    await transaction(async (conn) => {
      // 获取当前筹码
      const users = await conn.execute('SELECT chips FROM users WHERE id = ?', [userId]);
      if (users[0].length === 0) throw new Error('用户不存在');

      const currentChips = users[0][0].chips;
      const newBalance = currentChips + parseInt(amount);

      if (newBalance < 0) throw new Error('筹码不能为负数');

      // 更新筹码
      await conn.execute('UPDATE users SET chips = ? WHERE id = ?', [newBalance, userId]);

      // 记录交易
      await conn.execute(
        `INSERT INTO chip_transactions (user_id, transaction_type, amount, balance_after, admin_id, admin_reason, created_at)
         VALUES (?, 'admin_adjust', ?, ?, ?, ?, NOW())`,
        [userId, amount, newBalance, adminId, reason]
      );

      // 记录管理员操作日志
      await conn.execute(
        `INSERT INTO system_configs (config_key, config_value, description, updated_by, updated_at)
         VALUES (?, ?, ?, ?, NOW())
         ON DUPLICATE KEY UPDATE config_value = VALUES(config_value), updated_by = VALUES(updated_by), updated_at = NOW()`,
        [`admin_action_${Date.now()}`, JSON.stringify({ userId, amount, reason }), '管理员修改筹码', adminId]
      );
    });

    res.json({ success: true, message: '筹码修改成功' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 房间监控
router.get('/rooms', adminAuth, async (req, res) => {
  try {
    const rooms = await query(`
      SELECT r.*, u.nickname as host_name,
      (SELECT COUNT(*) FROM room_players WHERE room_id = r.id AND status != 'left') as actual_players
      FROM rooms r
      JOIN users u ON r.host_id = u.id
      ORDER BY r.created_at DESC
    `);
    res.json({ success: true, data: rooms });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 解散房间
router.post('/rooms/:roomId/disband', adminAuth, async (req, res) => {
  try {
    await query('UPDATE rooms SET status = ?, disbanded_at = NOW() WHERE id = ?', ['disbanded', req.params.roomId]);
    res.json({ success: true, message: '房间已解散' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 筹码审计日志
router.get('/audit/chips', adminAuth, async (req, res) => {
  try {
    const { page = 1, limit = 50, userId, type } = req.query;
    const offset = (page - 1) * limit;
    let sql = `SELECT ct.*, u.nickname, a.username as admin_name
               FROM chip_transactions ct
               JOIN users u ON ct.user_id = u.id
               LEFT JOIN admins a ON ct.admin_id = a.id
               WHERE 1=1`;
    const params = [];

    if (userId) {
      sql += ' AND ct.user_id = ?';
      params.push(userId);
    }
    if (type) {
      sql += ' AND ct.transaction_type = ?';
      params.push(type);
    }

    sql += ' ORDER BY ct.created_at DESC LIMIT ? OFFSET ?';
    params.push(parseInt(limit), parseInt(offset));

    const logs = await query(sql, params);
    res.json({ success: true, data: logs });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 系统配置
router.get('/configs', adminAuth, async (req, res) => {
  try {
    const configs = await query('SELECT * FROM system_configs ORDER BY config_key');
    res.json({ success: true, data: configs });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 更新系统配置
router.put('/configs/:key', adminAuth, async (req, res) => {
  try {
    const { key } = req.params;
    const { value, description } = req.body;

    await query(
      `INSERT INTO system_configs (config_key, config_value, description, updated_by, updated_at)
       VALUES (?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE config_value = VALUES(config_value), description = VALUES(description), updated_by = VALUES(updated_by), updated_at = NOW()`,
      [key, value, description, req.admin.id]
    );

    res.json({ success: true, message: '配置更新成功' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
