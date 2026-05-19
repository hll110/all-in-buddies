/**
 * 用户路由
 */
const express = require('express');
const router = express.Router();
const { query } = require('../models/db');

// 获取/创建用户信息 (免注册快速进入)
router.post('/guest', async (req, res) => {
  try {
    const { nickname, avatar } = req.body;
    const ip = req.ip;

    const result = await query(
      'INSERT INTO users (nickname, avatar_url, ip_address, last_login_at, chips) VALUES (?, ?, ?, NOW(), ?)',
      [nickname || '游客' + Math.floor(Math.random() * 9999), avatar, ip, 10000]
    );

    const users = await query('SELECT * FROM users WHERE id = ?', [result.insertId]);
    res.json({ success: true, data: users[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 获取用户信息
router.get('/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const users = await query(
      'SELECT id, nickname, avatar_url, chips, total_played, total_won, best_hand, created_at FROM users WHERE id = ?',
      [userId]
    );

    if (users.length === 0) {
      return res.status(404).json({ success: false, error: '用户不存在' });
    }

    res.json({ success: true, data: users[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 获取用户筹码变动记录
router.get('/:userId/chips-history', async (req, res) => {
  try {
    const { userId } = req.params;
    const { page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;

    const logs = await query(
      `SELECT * FROM chip_transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [userId, parseInt(limit), parseInt(offset)]
    );
    res.json({ success: true, data: logs });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
