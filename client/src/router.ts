import { createRouter, createWebHistory } from 'vue-router';

const routes = [
  {
    path: '/',
    name: 'Home',
    component: () => import('./views/Home.vue'),
    meta: { title: '德州扑克' }
  },
  {
    path: '/room/:roomCode',
    name: 'Room',
    component: () => import('./views/Room.vue'),
    meta: { title: '游戏房间' }
  },
  {
    path: '/game/:roomId',
    name: 'Game',
    component: () => import('./views/Game.vue'),
    meta: { title: '游戏中' }
  },
  {
    path: '/admin',
    name: 'AdminLogin',
    component: () => import('./views/admin/Login.vue'),
    meta: { title: '管理登录' }
  },
  {
    path: '/admin/dashboard',
    name: 'AdminDashboard',
    component: () => import('./views/admin/Dashboard.vue'),
    meta: { title: '管理后台', requiresAuth: true }
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/'
  }
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

router.beforeEach((to, from, next) => {
  document.title = to.meta.title as string || '德州扑克';
  next();
});

export default router;
