/**
 * Pinia Store - 全局游戏状态管理
 */
import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import type { User, Room, Player, GameState, GameAction } from '../utils/types';

export const useGameStore = defineStore('game', () => {
  // State
  const user = ref<User | null>(null);
  const currentRoom = ref<Room | null>(null);
  const gameState = ref<GameState | null>(null);
  const mySeat = ref<number>(-1);
  const myCards = ref<string[]>([]);
  const players = ref<Player[]>([]);
  const isConnected = ref(false);
  const isReconnecting = ref(false);
  const error = ref('');
  const toast = ref({ message: '', type: 'info', show: false });

  // Getters
  const isHost = computed(() => {
    return currentRoom.value?.host_id === user.value?.id;
  });

  const isMyTurn = computed(() => {
    if (!gameState.value || mySeat.value < 0) return false;
    return gameState.value.currentSeat === mySeat.value;
  });

  const canCheck = computed(() => {
    if (!gameState.value || !isMyTurn.value) return false;
    const me = gameState.value.players.find(p => p.seat === mySeat.value);
    if (!me) return false;
    return me.bet === gameState.value.currentBet;
  });

  const callAmount = computed(() => {
    if (!gameState.value) return 0;
    const me = gameState.value.players.find(p => p.seat === mySeat.value);
    if (!me) return 0;
    return Math.min(gameState.value.currentBet - me.bet, me.chips);
  });

  const minRaiseAmount = computed(() => {
    if (!gameState.value) return 0;
    return gameState.value.currentBet + (gameState.value.minRaise || gameState.value.bigBlind);
  });

  const activePlayers = computed(() => {
    return players.value.filter(p => p.status !== 'left');
  });

  // Actions
  function setUser(u: User) {
    user.value = u;
    localStorage.setItem('poker_user_id', u.id.toString());
  }

  function setRoom(room: Room) {
    currentRoom.value = room;
  }

  function updateGameState(state: GameState) {
    gameState.value = state;
  }

  function setMySeat(seat: number) {
    mySeat.value = seat;
  }

  function setMyCards(cards: string[]) {
    myCards.value = cards;
  }

  function updatePlayers(p: Player[]) {
    players.value = p;
  }

  function setConnected(val: boolean) {
    isConnected.value = val;
  }

  function setError(msg: string) {
    error.value = msg;
    showToast(msg, 'error');
  }

  function showToast(message: string, type: 'info' | 'success' | 'error' | 'warning' = 'info') {
    toast.value = { message, type, show: true };
    setTimeout(() => {
      toast.value.show = false;
    }, 3000);
  }

  function clearError() {
    error.value = '';
  }

  async function tryReconnect() {
    const savedUserId = localStorage.getItem('poker_user_id');
    if (!savedUserId) return;

    isReconnecting.value = true;
    try {
      // 尝试从服务器获取用户信息
      const res = await fetch(`/api/users/${savedUserId}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setUser(data.data);
        }
      }
    } catch (e) {
      console.warn('重连失败:', e);
    } finally {
      isReconnecting.value = false;
    }
  }

  function logout() {
    user.value = null;
    currentRoom.value = null;
    gameState.value = null;
    mySeat.value = -1;
    myCards.value = [];
    players.value = [];
    localStorage.removeItem('poker_user_id');
  }

  function resetGame() {
    gameState.value = null;
    myCards.value = [];
  }

  return {
    // State
    user, currentRoom, gameState, mySeat, myCards,
    players, isConnected, isReconnecting, error, toast,
    // Getters
    isHost, isMyTurn, canCheck, callAmount, minRaiseAmount, activePlayers,
    // Actions
    setUser, setRoom, updateGameState, setMySeat, setMyCards,
    updatePlayers, setConnected, setError, showToast, clearError,
    tryReconnect, logout, resetGame
  };
});
