/**
 * 房间管理路由
 */
const express = require('express');
const router = express.Router();
const { query } = require('../models/db');
const { getActiveRoomId, getAllActiveRooms } = require('../models/redis');

// 获取房间列表
router.get('/', async (req, res) => {
  try {
    const { status = 'waiting', page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;

    const rooms = await query(
      `SELECT r.*, u.nickname as host_name,
       (SELECT COUNT(*) FROM room_players WHERE room_id = r.id AND status != 'left') as player_count
       FROM rooms r
       JOIN users u ON r.host_id = u.id
       WHERE r.status = ? AND r.disbanded_at IS NULL
       ORDER BY r.created_at DESC
       LIMIT ? OFFSET ?`,
      [status, parseInt(limit), parseInt(offset)]
    );

    res.json({ success: true, data: rooms });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 通过房间号查找
router.get('/code/:roomCode', async (req, res) => {
  try {
    const { roomCode } = req.params;
    const rooms = await query(
      `SELECT r.*, u.nickname as host_name
       FROM rooms r
       JOIN users u ON r.host_id = u.id
       WHERE r.room_code = ? AND r.status != 'disbanded'`,
      [roomCode]
    );

    if (rooms.length === 0) {
      return res.status(404).json({ success: false, error: '房间不存在或已解散' });
    }

    // 不返回密码
    const room = { ...rooms[0] };
    delete room.password;

    res.json({ success: true, data: room });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 获取房间内玩家
router.get('/:roomId/players', async (req, res) => {
  try {
    const { roomId } = req.params;
    const players = await query(
      `SELECT u.id, u.nickname, u.avatar_url, rp.seat_number, rp.status, rp.current_chips, rp.is_host, rp.joined_at
       FROM room_players rp
       JOIN users u ON rp.user_id = u.id
       WHERE rp.room_id = ? AND rp.status != 'left'
       ORDER BY rp.seat_number`,
      [roomId]
    );
    res.json({ success: true, data: players });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 快速加入随机房间
router.post('/quick-join', async (req, res) => {
  try {
    const rooms = await query(
      `SELECT * FROM rooms WHERE status = 'waiting' 
       AND current_players < max_players 
       AND is_password_protected = false
       ORDER BY created_at DESC LIMIT 1`
    );

    if (rooms.length === 0) {
      return res.json({ success: false, error: '暂无可用房间，请创建新房间' });
    }

    res.json({ success: true, data: { roomId: rooms[0].id, roomCode: rooms[0].room_code } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
