/**
 * 系统路由
 */
const express = require('express');
const router = express.Router();
const { query } = require('../models/db');

// 获取全局配置
router.get('/config', async (req, res) => {
  try {
    const configs = await query('SELECT config_key, config_value FROM system_configs');
    const configMap = {};
    configs.forEach(c => {
      configMap[c.config_key] = c.config_value;
    });
    res.json({ success: true, data: configMap });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 排行榜
router.get('/leaderboard', async (req, res) => {
  try {
    const { type = 'chips', limit = 20 } = req.query;
    let orderBy = 'chips DESC';
    if (type === 'wins') orderBy = 'total_won DESC';
    if (type === 'played') orderBy = 'total_played DESC';

    const users = await query(
      `SELECT id, nickname, avatar_url, chips, total_played, total_won 
       FROM users ORDER BY ${orderBy} LIMIT ?`,
      [parseInt(limit)]
    );
    res.json({ success: true, data: users });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
