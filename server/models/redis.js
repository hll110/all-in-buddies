/**
 * 内存 Redis 替代 (无需安装Redis服务)
 * 用于开发/演示环境
 */

const memoryStore = new Map();
const setStore = new Map(); // for sets
const listStore = new Map(); // for lists

async function getRedisClient() {
  return {
    setEx: async (key, ttl, value) => memoryStore.set(key, { value, expire: Date.now() + ttl * 1000 }),
    get: async (key) => {
      const item = memoryStore.get(key);
      if (!item) return null;
      if (Date.now() > item.expire) {
        memoryStore.delete(key);
        return null;
      }
      return item.value;
    },
    del: async (...keys) => keys.forEach(k => memoryStore.delete(k)),
    hSet: async (key, obj) => memoryStore.set(key, { value: JSON.stringify(obj), expire: Infinity }),
    hGetAll: async (key) => {
      const item = memoryStore.get(key);
      return item ? JSON.parse(item.value) : {};
    },
    hGet: async (key, field) => {
      const item = memoryStore.get(key);
      if (!item) return null;
      const obj = JSON.parse(item.value);
      return obj[field] || null;
    },
    sAdd: async (key, member) => {
      const set = setStore.get(key) || new Set();
      set.add(member);
      setStore.set(key, set);
    },
    sRem: async (key, member) => {
      const set = setStore.get(key);
      if (set) set.delete(member);
    },
    sMembers: async (key) => {
      const set = setStore.get(key);
      return set ? Array.from(set) : [];
    },
    rPush: async (key, value) => {
      const list = listStore.get(key) || [];
      list.push(value);
      listStore.set(key, list);
    },
    lRange: async (key, start, end) => {
      const list = listStore.get(key) || [];
      return end === -1 ? list : list.slice(start, end + 1);
    },
    expire: async () => {},
  };
}

async function cacheRoomState(roomId, state, ttl = 3600) {
  const redis = await getRedisClient();
  await redis.setEx(`room:${roomId}:state`, ttl, JSON.stringify(state));
}

async function getCachedRoomState(roomId) {
  const redis = await getRedisClient();
  const data = await redis.get(`room:${roomId}:state`);
  return data ? JSON.parse(data) : null;
}

async function removeCachedRoom(roomId) {
  const redis = await getRedisClient();
  await redis.del(`room:${roomId}:state`, `room:${roomId}:players`);
}

async function setPlayerOnline(userId, socketId, roomId) {
  const redis = await getRedisClient();
  await redis.hSet(`player:${userId}`, { socketId, roomId, lastPing: Date.now().toString() });
  await redis.sAdd(`room:${roomId}:players`, userId.toString());
}

async function setPlayerOffline(userId) {
  const redis = await getRedisClient();
  const data = await redis.hGetAll(`player:${userId}`);
  if (data && data.roomId) {
    await redis.sRem(`room:${data.roomId}:players`, userId.toString());
  }
  await redis.del(`player:${userId}`);
}

async function getPlayerSocket(userId) {
  const redis = await getRedisClient();
  return await redis.hGet(`player:${userId}`, 'socketId');
}

async function getRoomPlayers(roomId) {
  const redis = await getRedisClient();
  return await redis.sMembers(`room:${roomId}:players`);
}

async function saveReconnectData(userId, data, ttl = 300) {
  const redis = await getRedisClient();
  await redis.setEx(`reconnect:${userId}`, ttl, JSON.stringify(data));
}

async function getReconnectData(userId) {
  const redis = await getRedisClient();
  const data = await redis.get(`reconnect:${userId}`);
  return data ? JSON.parse(data) : null;
}

async function removeReconnectData(userId) {
  const redis = await getRedisClient();
  await redis.del(`reconnect:${userId}`);
}

async function addActiveRoom(roomId, roomCode, ttl = 1800) {
  const redis = await getRedisClient();
  await redis.hSet('active_rooms', { [roomCode]: roomId.toString() });
}

async function getActiveRoomId(roomCode) {
  const redis = await getRedisClient();
  const data = await redis.hGetAll('active_rooms');
  return data[roomCode] || null;
}

async function removeActiveRoom(roomCode) {
  const redis = await getRedisClient();
  const data = await redis.hGetAll('active_rooms');
  delete data[roomCode];
  await redis.hSet('active_rooms', data);
}

async function getAllActiveRooms() {
  const redis = await getRedisClient();
  return await redis.hGetAll('active_rooms');
}

async function logActionSequence(roomId, handNumber, action, ttl = 86400) {
  const redis = await getRedisClient();
  const key = `audit:${roomId}:${handNumber}`;
  await redis.rPush(key, JSON.stringify({ ...action, timestamp: Date.now() }));
}

async function getActionSequence(roomId, handNumber) {
  const redis = await getRedisClient();
  const key = `audit:${roomId}:${handNumber}`;
  const actions = await redis.lRange(key, 0, -1);
  return actions.map(a => JSON.parse(a));
}

module.exports = {
  getRedisClient,
  cacheRoomState,
  getCachedRoomState,
  removeCachedRoom,
  setPlayerOnline,
  setPlayerOffline,
  getPlayerSocket,
  getRoomPlayers,
  saveReconnectData,
  getReconnectData,
  removeReconnectData,
  addActiveRoom,
  getActiveRoomId,
  removeActiveRoom,
  getAllActiveRooms,
  logActionSequence,
  getActionSequence
};
