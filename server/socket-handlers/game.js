/**
 * Socket.io 游戏处理器
 * 处理: 房间管理、游戏动作、断线重连、实时同步
 */

const { GameState, GAME_PHASES } = require('../services/GameState');
const { PokerEngine } = require('../utils/poker-engine');
const { query } = require('../models/db');
const {
  setPlayerOnline, setPlayerOffline,
  getPlayerSocket, getRoomPlayers,
  saveReconnectData, getReconnectData, removeReconnectData,
  cacheRoomState, getCachedRoomState,
  addActiveRoom, removeActiveRoom, logActionSequence
} = require('../models/redis');

// 内存中的游戏状态
const activeGames = new Map(); // roomId -> GameState
const roomSockets = new Map(); // roomId -> Set<socketId>

function setupSocketHandlers(io) {
  io.on('connection', (socket) => {
    console.log(`Socket connected: ${socket.id}`);
    let currentUser = null;
    let currentRoom = null;

    // ===== 房间管理 =====

    // 快速加入 (免注册)
    socket.on('player:join', async (data) => {
      try {
        const { nickname, avatar } = data;
        // 创建临时用户或获取已有用户
        let user = await findOrCreateUser(socket, nickname, avatar);
        currentUser = user;
        socket.emit('player:joined', { success: true, user });
      } catch (err) {
        socket.emit('player:joined', { success: false, error: err.message });
      }
    });

    // 创建房间
    socket.on('room:create', async (data) => {
      try {
        const { config, password } = data;
        if (!currentUser) throw new Error('请先登录');

        const roomCode = PokerEngine.generateRoomCode();
        const roomId = await createRoomInDB(currentUser.id, roomCode, config, password);
        await addActiveRoom(roomId, roomCode);

        socket.emit('room:created', { success: true, roomId, roomCode, config });
      } catch (err) {
        socket.emit('room:created', { success: false, error: err.message });
      }
    });

    // 加入房间
    socket.on('room:join', async (data) => {
      try {
        const { roomCode, password, seat } = data;
        if (!currentUser) throw new Error('请先登录');

        const room = await findRoomByCode(roomCode);
        if (!room) throw new Error('房间不存在');
        if (room.status !== 'waiting') throw new Error('房间已开始游戏');
        if (room.is_password_protected && room.password !== password) {
          throw new Error('房间密码错误');
        }
        if (room.current_players >= room.max_players) {
          throw new Error('房间已满');
        }

        const targetSeat = seat !== undefined ? seat : await findEmptySeat(room.id);
        await addPlayerToRoom(room.id, currentUser.id, targetSeat, currentUser.id === room.host_id);
        await updateRoomPlayerCount(room.id, 1);

        // 加入socket房间
        socket.join(`room:${room.id}`);
        currentRoom = room.id;
        await setPlayerOnline(currentUser.id, socket.id, room.id);

        // 通知房间内所有人
        const players = await getRoomPlayerList(room.id);
        io.to(`room:${room.id}`).emit('room:player_joined', {
          user: { id: currentUser.id, nickname: currentUser.nickname, avatar: currentUser.avatar_url, seat: targetSeat },
          players,
          roomId: room.id
        });

        socket.emit('room:joined', { success: true, room, seat: targetSeat, players });
      } catch (err) {
        socket.emit('room:joined', { success: false, error: err.message });
      }
    });

    // 离开房间
    socket.on('room:leave', async () => {
      if (currentRoom && currentUser) {
        await handlePlayerLeave(socket, currentRoom, currentUser.id, io);
        currentRoom = null;
      }
    });

    // 准备/取消准备
    socket.on('player:ready', async (data) => {
      try {
        const { isReady } = data;
        if (!currentRoom) return;

        await query(
          'UPDATE room_players SET status = ? WHERE room_id = ? AND user_id = ?',
          [isReady ? 'waiting' : 'waiting', currentRoom, currentUser.id]
        );

        const players = await getRoomPlayerList(currentRoom);
        io.to(`room:${currentRoom}`).emit('room:player_ready', {
          userId: currentUser.id,
          isReady,
          players
        });

        // 检查是否所有玩家都准备了，可以开始
        if (players.filter(p => p.status === 'waiting').length >= 2) {
          // 自动开始或通知房主可以开始
        }
      } catch (err) {
        socket.emit('error', { message: err.message });
      }
    });

    // ===== 游戏控制 =====

    // 开始游戏 (房主)
    socket.on('game:start', async () => {
      try {
        if (!currentRoom || !currentUser) return;

        const room = await query('SELECT * FROM rooms WHERE id = ?', [currentRoom]);
        if (room[0].host_id !== currentUser.id) throw new Error('只有房主可以开始');

        const players = await getRoomPlayerList(currentRoom);
        if (players.length < 2) throw new Error('至少需要2名玩家');

        // 创建游戏状态
        const config = {
          smallBlind: room[0].small_blind,
          bigBlind: room[0].big_blind,
          ante: room[0].ante,
          thinkTime: room[0].think_time
        };

        const gameState = new GameState(currentRoom, config);
        gameState.onStateChange = (event, data) => {
          io.to(`room:${currentRoom}`).emit('game:state_update', { event, data });
        };
        gameState.onActionRequired = (seat, info) => {
          const player = players.find(p => p.seat === seat);
          if (player) {
            io.to(`room:${currentRoom}`).emit('game:action_required', { seat, info, player: { id: player.id, nickname: player.nickname } });
          }
        };

        // 启动第一手
        const gamePlayers = players.map(p => ({
          seat: p.seat,
          userId: p.id,
          nickname: p.nickname,
          avatar: p.avatar_url,
          chips: p.current_chips
        }));

        gameState.startNewHand(gamePlayers, 0); // 从座位0开始庄家
        activeGames.set(currentRoom, gameState);

        // 更新数据库状态
        await query('UPDATE rooms SET status = ? WHERE id = ?', ['playing', currentRoom]);

        // 发送游戏状态 (过滤手牌)
        broadcastGameState(io, currentRoom, gameState);

      } catch (err) {
        socket.emit('error', { message: err.message });
      }
    });

    // 玩家动作
    socket.on('game:action', async (data) => {
      try {
        const { action, amount } = data;
        if (!currentRoom || !currentUser) return;

        const gameState = activeGames.get(currentRoom);
        if (!gameState) throw new Error('游戏未开始');

        const player = gameState.players.find(p => p.userId === currentUser.id);
        if (!player) throw new Error('你不是本局玩家');

        // 防作弊: 记录原始动作
        await logActionSequence(currentRoom, gameState.handNumber, {
          userId: currentUser.id,
          seat: player.seat,
          action,
          amount,
          timestamp: Date.now()
        });

        const result = gameState.processAction(player.seat, action, amount);
        if (!result.success) {
          socket.emit('game:action_result', { success: false, error: result.error });
          return;
        }

        // 保存到数据库
        await saveActionToDB(currentRoom, gameState.handNumber, currentUser.id, player.seat, action, amount);

        socket.emit('game:action_result', { success: true });

        // 广播更新
        broadcastGameState(io, currentRoom, gameState);

        // 如果牌局结束，处理结算
        if (result.phase === GAME_PHASES.FINISHED) {
          await handleGameEnd(currentRoom, gameState);
        }

      } catch (err) {
        socket.emit('game:action_result', { success: false, error: err.message });
      }
    });

    // ===== 断线重连 =====

    // 请求重连数据
    socket.on('player:reconnect', async (data) => {
      try {
        const { userId, roomId } = data;
        const reconnectData = await getReconnectData(userId);

        if (reconnectData) {
          currentUser = reconnectData.user;
          currentRoom = reconnectData.roomId;

          socket.join(`room:${currentRoom}`);
          await setPlayerOnline(userId, socket.id, currentRoom);

          // 发送当前游戏状态
          const gameState = activeGames.get(currentRoom);
          if (gameState) {
            const player = gameState.players.find(p => p.userId === userId);
            const state = gameState.getPublicState();
            // 发送包含该玩家手牌的私有状态
            socket.emit('game:reconnected', {
              success: true,
              state,
              myCards: player ? player.holeCards : null,
              mySeat: player ? player.seat : null
            });
          } else {
            socket.emit('game:reconnected', { success: true, state: null });
          }

          // 通知其他玩家该用户已重连
          socket.to(`room:${currentRoom}`).emit('room:player_reconnected', {
            userId,
            nickname: currentUser.nickname
          });
        } else {
          socket.emit('game:reconnected', { success: false, error: '没有找到重连数据' });
        }
      } catch (err) {
        socket.emit('game:reconnected', { success: false, error: err.message });
      }
    });

    // ===== 聊天 =====

    socket.on('chat:message', async (data) => {
      if (!currentRoom || !currentUser) return;
      const { message, type = 'text' } = data;
      io.to(`room:${currentRoom}`).emit('chat:new_message', {
        userId: currentUser.id,
        nickname: currentUser.nickname,
        avatar: currentUser.avatar_url,
        message,
        type,
        timestamp: Date.now()
      });
    });

    // ===== 断开连接 =====

    socket.on('disconnect', async (reason) => {
      console.log(`Socket disconnected: ${socket.id}, reason: ${reason}`);
      if (currentUser && currentRoom) {
        // 保存重连数据
        const gameState = activeGames.get(currentRoom);
        const player = gameState?.players.find(p => p.userId === currentUser.id);

        await saveReconnectData(currentUser.id, {
          user: currentUser,
          roomId: currentRoom,
          disconnectedAt: Date.now(),
          holeCards: player ? player.holeCards : null,
          seat: player ? player.seat : null
        });

        // 更新数据库状态为断线
        await query(
          'UPDATE room_players SET status = ? WHERE room_id = ? AND user_id = ?',
          ['disconnected', currentRoom, currentUser.id]
        );

        // 通知其他玩家
        socket.to(`room:${currentRoom}`).emit('room:player_disconnected', {
          userId: currentUser.id,
          nickname: currentUser.nickname,
          graceSeconds: 60 // 宽容时间
        });

        // 延迟设置离线 (给用户重连机会)
        setTimeout(async () => {
          const socketId = await getPlayerSocket(currentUser.id);
          if (!socketId) {
            await handlePlayerLeave(socket, currentRoom, currentUser.id, io);
            await removeReconnectData(currentUser.id);
          }
        }, 60000);
      }
    });
  });
}

// ===== 辅助函数 =====

async function findOrCreateUser(socket, nickname, avatar) {
  // 先检查是否有临时用户ID
  const tempId = socket.handshake.query.userId;
  if (tempId) {
    const users = await query('SELECT * FROM users WHERE id = ?', [tempId]);
    if (users.length > 0) return users[0];
  }

  // 创建新用户
  const result = await query(
    'INSERT INTO users (nickname, avatar_url, ip_address, last_login_at) VALUES (?, ?, ?, NOW())',
    [nickname || '游客', avatar, socket.handshake.address]
  );

  const users = await query('SELECT * FROM users WHERE id = ?', [result.insertId]);
  return users[0];
}

async function createRoomInDB(hostId, roomCode, config, password) {
  const result = await query(
    `INSERT INTO rooms (room_code, host_id, max_players, small_blind, big_blind, ante, 
     buy_in_min, buy_in_max, think_time, is_password_protected, password, current_players, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'waiting')`,
    [
      roomCode, hostId, config.maxPlayers || 9, config.smallBlind || 10,
      config.bigBlind || 20, config.ante || 0, config.buyInMin || 1000,
      config.buyInMax || 10000, config.thinkTime || 30,
      !!password, password || null, 1
    ]
  );
  return result.insertId;
}

async function findRoomByCode(roomCode) {
  const rooms = await query('SELECT * FROM rooms WHERE room_code = ? AND status != ?', [roomCode, 'disbanded']);
  return rooms[0] || null;
}

async function addPlayerToRoom(roomId, userId, seat, isHost) {
  await query(
    `INSERT INTO room_players (room_id, user_id, seat_number, status, is_host, current_chips, joined_at)
     VALUES (?, ?, ?, 'waiting', ?, 1000, NOW())
     ON DUPLICATE KEY UPDATE seat_number = ?, status = 'waiting', left_at = NULL`,
    [roomId, userId, seat, isHost, seat]
  );
}

async function updateRoomPlayerCount(roomId, delta) {
  await query(
    'UPDATE rooms SET current_players = current_players + ? WHERE id = ?',
    [delta, roomId]
  );
}

async function findEmptySeat(roomId) {
  const players = await query('SELECT seat_number FROM room_players WHERE room_id = ? AND status != ?', [roomId, 'left']);
  const occupied = new Set(players.map(p => p.seat_number));
  for (let i = 0; i < 9; i++) {
    if (!occupied.has(i)) return i;
  }
  throw new Error('没有空座位');
}

async function getRoomPlayerList(roomId) {
  const players = await query(
    `SELECT u.id, u.nickname, u.avatar_url, rp.seat_number, rp.status, rp.current_chips, rp.is_host
     FROM room_players rp
     JOIN users u ON rp.user_id = u.id
     WHERE rp.room_id = ? AND rp.status != ?
     ORDER BY rp.seat_number`,
    [roomId, 'left']
  );
  return players.map(p => ({
    id: p.id,
    nickname: p.nickname,
    avatar_url: p.avatar_url,
    seat: p.seat_number,
    status: p.status,
    current_chips: p.current_chips,
    isHost: !!p.is_host
  }));
}

async function handlePlayerLeave(socket, roomId, userId, io) {
  socket.leave(`room:${roomId}`);
  await setPlayerOffline(userId);

  await query(
    'UPDATE room_players SET status = ?, left_at = NOW() WHERE room_id = ? AND user_id = ?',
    ['left', roomId, userId]
  );

  await updateRoomPlayerCount(roomId, -1);

  // 检查是否还有玩家
  const remaining = await query(
    'SELECT COUNT(*) as count FROM room_players WHERE room_id = ? AND status != ?',
    [roomId, 'left']
  );

  if (remaining[0].count === 0) {
    // 解散房间
    await query('UPDATE rooms SET status = ?, disbanded_at = NOW() WHERE id = ?', ['disbanded', roomId]);
    await removeActiveRoom(roomId);
    activeGames.delete(roomId);
  } else {
    const players = await getRoomPlayerList(roomId);
    io.to(`room:${roomId}`).emit('room:player_left', { userId, players });
  }
}

async function saveActionToDB(roomId, handNumber, userId, seat, action, amount) {
  // 获取游戏记录ID
  const records = await query(
    'SELECT id FROM game_records WHERE room_id = ? AND hand_number = ?',
    [roomId, handNumber]
  );
  if (records.length === 0) return;

  await query(
    `INSERT INTO player_actions (game_record_id, user_id, seat_number, action_type, amount, created_at)
     VALUES (?, ?, ?, ?, ?, NOW())`,
    [records[0].id, userId, seat, action, amount]
  );
}

async function handleGameEnd(roomId, gameState) {
  // 结算筹码
  for (const winner of gameState.winners) {
    const player = gameState.players.find(p => p.seat === winner.seat);
    if (player) {
      // 更新用户筹码
      await query('UPDATE users SET chips = chips + ? WHERE id = ?', [winner.winAmount, player.userId]);

      // 记录交易
      await query(
        `INSERT INTO chip_transactions (user_id, room_id, transaction_type, amount, balance_after, created_at)
         VALUES (?, ?, 'win', ?, (SELECT chips FROM users WHERE id = ?), NOW())`,
        [player.userId, roomId, winner.winAmount, player.userId]
      );
    }
  }

  // 更新游戏记录
  await query(
    `UPDATE game_records SET status = 'finished', ended_at = NOW(), pot_amount = ? WHERE room_id = ? AND hand_number = ?`,
    [gameState.pot, roomId, gameState.handNumber]
  );

  // 清除游戏状态 (保留一段时间用于审计)
  setTimeout(() => {
    activeGames.delete(roomId);
  }, 300000);
}

function broadcastGameState(io, roomId, gameState) {
  const state = gameState.getPublicState();

  // 给每个玩家发送过滤后的状态 (只包含自己的手牌)
  for (const player of gameState.players) {
    const filteredState = {
      ...state,
      players: state.players.map(p => ({
        ...p,
        holeCards: p.seat === player.seat ? p.holeCards : (gameState.phase === 'finished' || gameState.phase === 'showdown' ? p.holeCards : null)
      }))
    };

    // 找到玩家的socket并发送
    const sockets = io.sockets?.values() || [];
    for (const socket of sockets) {
      // 通过socket的room信息发送
    }
  }

  // 简化: 广播公共状态，手牌通过单独事件发送
  io.to(`room:${roomId}`).emit('game:public_state', {
    phase: state.phase,
    handNumber: state.handNumber,
    communityCards: state.communityCards,
    pot: state.pot,
    sidePots: state.sidePots,
    currentBet: state.currentBet,
    currentSeat: state.currentSeat,
    dealerSeat: state.dealerSeat,
    players: state.players.map(p => ({
      ...p,
      holeCards: null // 公共状态不显示手牌
    })),
    winners: state.winners,
    actionHistory: state.actionHistory
  });

  // 给每个玩家发送自己的手牌
  for (const player of gameState.players) {
    io.to(`room:${roomId}`).emit(`game:private_cards:${player.userId}`, {
      holeCards: player.holeCards,
      seat: player.seat
    });
  }
}

module.exports = { setupSocketHandlers, activeGames, roomSockets };
