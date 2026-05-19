/**
 * 德州扑克游戏服务器入口
 * Express + Socket.io + MySQL + Redis
 */
require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const path = require('path');

const { query } = require('./models/db');
const { setupSocketHandlers } = require('./socket-handlers/game');
const roomRoutes = require('./routes/rooms');
const userRoutes = require('./routes/users');
const adminRoutes = require('./routes/admin');
const systemRoutes = require('./routes/system');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || '*',
    methods: ['GET', 'POST'],
    credentials: true
  },
  pingTimeout: 60000,
  pingInterval: 25000,
  transports: ['websocket', 'polling']
});

const PORT = process.env.PORT || 3000;
const API_PREFIX = process.env.API_PREFIX || '/api';

// 中间件
app.use(helmet({
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' }
}));
app.use(compression());
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(cors({
  origin: true,
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// 限流
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { error: '请求过于频繁，请稍后再试' }
});
app.use(`${API_PREFIX}/`, limiter);

// 静态文件 (前端构建产物)
app.use(express.static(path.join(__dirname, '../client/dist')));

// 健康检查
app.get('/health', async (req, res) => {
  try {
    await query('SELECT 1');
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// API路由
app.use(`${API_PREFIX}/rooms`, roomRoutes);
app.use(`${API_PREFIX}/users`, userRoutes);
app.use(`${API_PREFIX}/admin`, adminRoutes);
app.use(`${API_PREFIX}/system`, systemRoutes);

// 微信JSSDK配置接口
app.get(`${API_PREFIX}/wx-config`, async (req, res) => {
  try {
    const { url } = req.query;
    const { generateWxConfig } = require('./utils/wechat');
    const config = await generateWxConfig(url);
    res.json({ success: true, data: config });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 管理后台前端
app.use('/admin', express.static(path.join(__dirname, '../client/dist')));
app.get('/admin/*', (req, res) => {
  res.sendFile(path.join(__dirname, '../client/dist/index.html'));
});

// 前端路由兜底
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../client/dist/index.html'));
});

// Socket.io 命名空间
const gameNamespace = io.of('/game');
setupSocketHandlers(gameNamespace);

// 全局错误处理
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({ error: '服务器内部错误' });
});

// 启动服务器
server.listen(PORT, () => {
  console.log(`
========================================
  德州扑克服务器已启动
  端口: ${PORT}
  环境: ${process.env.NODE_ENV || 'development'}
  API: ${API_PREFIX}
========================================
  `);
});

// 优雅关闭
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

module.exports = { app, io, gameNamespace };
