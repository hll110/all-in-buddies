/**
 * Socket.io Composable - 实时通信管理
 */
import { ref, onMounted, onUnmounted } from 'vue';
import { io, Socket } from 'socket.io-client';
import { useGameStore } from './useGameStore';

const socket = ref<Socket | null>(null);
const isConnected = ref(false);
const isConnecting = ref(false);
const reconnectAttempts = ref(0);
const MAX_RECONNECT_ATTEMPTS = 5;

let gameStore: ReturnType<typeof useGameStore>;

export function useSocket() {
  gameStore = useGameStore();

  function connect(userId?: string) {
    if (socket.value?.connected) return;
    if (isConnecting.value) return;

    isConnecting.value = true;

    const url = import.meta.env.VITE_SOCKET_URL || window.location.origin;
    socket.value = io(`${url}/game`, {
      transports: ['websocket', 'polling'],
      query: { userId },
      reconnection: true,
      reconnectionAttempts: MAX_RECONNECT_ATTEMPTS,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 10000,
    });

    setupEventListeners();
  }

  function setupEventListeners() {
    if (!socket.value) return;

    socket.value.on('connect', () => {
      isConnected.value = true;
      isConnecting.value = false;
      reconnectAttempts.value = 0;
      gameStore.setConnected(true);
      console.log('Socket connected:', socket.value?.id);
    });

    socket.value.on('disconnect', (reason) => {
      isConnected.value = false;
      isConnecting.value = false;
      gameStore.setConnected(false);
      console.log('Socket disconnected:', reason);
    });

    socket.value.on('connect_error', (error) => {
      isConnecting.value = false;
      reconnectAttempts.value++;
      console.error('Socket connect error:', error.message);
      if (reconnectAttempts.value >= MAX_RECONNECT_ATTEMPTS) {
        gameStore.setError('连接失败，请检查网络后刷新页面');
      }
    });

    socket.value.on('reconnect', (attemptNumber) => {
      console.log('Socket reconnected after', attemptNumber, 'attempts');
      // 尝试恢复之前的房间
      const savedRoomId = localStorage.getItem('poker_room_id');
      if (savedRoomId) {
        socket.value?.emit('player:reconnect', {
          userId: gameStore.user?.id,
          roomId: parseInt(savedRoomId),
        });
      }
    });

    // 玩家加入响应
    socket.value.on('player:joined', (data) => {
      if (data.success) {
        gameStore.setUser(data.user);
      } else {
        gameStore.setError(data.error);
      }
    });

    // 房间创建
    socket.value.on('room:created', (data) => {
      if (data.success) {
        gameStore.setRoom(data);
        localStorage.setItem('poker_room_id', data.roomId.toString());
      } else {
        gameStore.setError(data.error);
      }
    });

    // 房间加入
    socket.value.on('room:joined', (data) => {
      if (data.success) {
        gameStore.setRoom(data.room);
        gameStore.setMySeat(data.seat);
        gameStore.updatePlayers(data.players);
        localStorage.setItem('poker_room_id', data.room.id.toString());
      } else {
        gameStore.setError(data.error);
      }
    });

    // 其他玩家加入
    socket.value.on('room:player_joined', (data) => {
      gameStore.updatePlayers(data.players);
      gameStore.showToast(`${data.user.nickname} 加入了房间`, 'info');
    });

    // 其他玩家离开
    socket.value.on('room:player_left', (data) => {
      gameStore.updatePlayers(data.players);
    });

    // 断线/重连
    socket.value.on('room:player_disconnected', (data) => {
      gameStore.showToast(`${data.nickname} 已断线`, 'warning');
    });

    socket.value.on('room:player_reconnected', (data) => {
      gameStore.showToast(`${data.nickname} 已重连`, 'success');
    });

    // 游戏状态更新
    socket.value.on('game:state_update', (data) => {
      gameStore.updateGameState(data.data);
    });

    // 公共状态
    socket.value.on('game:public_state', (state) => {
      gameStore.updateGameState(state);
    });

    // 私有手牌
    socket.value.on(`game:private_cards`, (data) => {
      if (data.userId === gameStore.user?.id) {
        gameStore.setMyCards(data.holeCards);
      }
    });

    // 需要行动
    socket.value.on('game:action_required', (data) => {
      // 触发表单显示
    });

    // 动作结果
    socket.value.on('game:action_result', (data) => {
      if (!data.success) {
        gameStore.setError(data.error);
      }
    });

    // 牌局结束
    socket.value.on('game:hand_finished', (data) => {
      gameStore.updateGameState(data.data);
      if (data.winners) {
        const winnerNames = data.winners.map((w: any) => w.nickname).join(', ');
        gameStore.showToast(`${winnerNames} 赢得了这手牌!`, 'success');
      }
    });

    // 重连数据
    socket.value.on('game:reconnected', (data) => {
      if (data.success && data.state) {
        gameStore.updateGameState(data.state);
        if (data.myCards) gameStore.setMyCards(data.myCards);
        if (data.mySeat !== undefined) gameStore.setMySeat(data.mySeat);
      }
      isReconnecting.value = false;
    });

    // 聊天
    socket.value.on('chat:new_message', (msg) => {
      // 消息存储在单独的聊天store中
    });
  }

  // 发送动作
  function sendAction(action: string, amount?: number) {
    socket.value?.emit('game:action', { action, amount });
  }

  // 加入游戏
  function joinAsGuest(nickname: string, avatar?: string) {
    socket.value?.emit('player:join', { nickname, avatar });
  }

  // 创建房间
  function createRoom(config: any, password?: string) {
    socket.value?.emit('room:create', { config, password });
  }

  // 加入房间
  function joinRoom(roomCode: string, password?: string) {
    socket.value?.emit('room:join', { roomCode, password });
  }

  // 离开房间
  function leaveRoom() {
    socket.value?.emit('room:leave');
    localStorage.removeItem('poker_room_id');
  }

  // 准备
  function setReady(isReady: boolean) {
    socket.value?.emit('player:ready', { isReady });
  }

  // 开始游戏 (房主)
  function startGame() {
    socket.value?.emit('game:start');
  }

  // 发送聊天
  function sendChat(message: string, type = 'text') {
    socket.value?.emit('chat:message', { message, type });
  }

  // 重连
  function requestReconnect(userId: number, roomId: number) {
    socket.value?.emit('player:reconnect', { userId, roomId });
  }

  function disconnect() {
    socket.value?.disconnect();
  }

  onMounted(() => {
    const savedUserId = localStorage.getItem('poker_user_id');
    connect(savedUserId || undefined);
  });

  onUnmounted(() => {
    disconnect();
  });

  return {
    socket,
    isConnected,
    isConnecting,
    reconnectAttempts,
    connect,
    disconnect,
    sendAction,
    joinAsGuest,
    createRoom,
    joinRoom,
    leaveRoom,
    setReady,
    startGame,
    sendChat,
    requestReconnect,
  };
}
