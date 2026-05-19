<template>
  <div class="admin-login">
    <div class="login-card">
      <div class="login-logo">
        <span class="logo-icon">\u{1F510}</span>
        <h2>管理后台</h2>
      </div>

      <div class="login-form">
        <div class="form-group">
          <label>用户名</label>
          <input
            v-model="username"
            class="input"
            placeholder="输入管理员用户名"
            @keyup.enter="focusPassword"
          />
        </div>
        <div class="form-group">
          <label>密码</label>
          <input
            ref="passwordInput"
            v-model="password"
            type="password"
            class="input"
            placeholder="输入密码"
            @keyup.enter="login"
          />
        </div>
        <button
          class="btn btn-primary w-full"
          :disabled="loggingIn"
          @click="login"
        >
          {{ loggingIn ? '登录中...' : '登录' }}
        </button>
      </div>

      <p v-if="error" class="login-error">{{ error }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';

const router = useRouter();
const username = ref('');
const password = ref('');
const loggingIn = ref(false);
const error = ref('');
const passwordInput = ref<HTMLInputElement | null>(null);

function focusPassword() {
  passwordInput.value?.focus();
}

async function login() {
  if (!username.value.trim() || !password.value) {
    error.value = '请输入用户名和密码';
    return;
  }

  loggingIn.value = true;
  error.value = '';

  try {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: username.value, password: password.value }),
    });

    const data = await res.json();
    if (data.success) {
      localStorage.setItem('admin_token', data.data.token);
      router.push('/admin/dashboard');
    } else {
      error.value = data.error || '登录失败';
    }
  } catch (err) {
    error.value = '网络错误，请重试';
  } finally {
    loggingIn.value = false;
  }
}
</script>

<style scoped>
.admin-login {
  width: 100%;
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #0a0e17 0%, #111827 50%, #0f172a 100%);
  padding: 0.4rem;
}

.login-card {
  width: 100%;
  max-width: 5rem;
  padding: 0.5rem;
  background: var(--color-bg-card);
  border-radius: var(--radius-lg);
  border: 0.01rem solid rgba(255, 255, 255, 0.1);
  box-shadow: var(--shadow-elevation);
}

.login-logo {
  text-align: center;
  margin-bottom: 0.3rem;
}

.logo-icon {
  font-size: 0.8rem;
  margin-bottom: 0.1rem;
}

.login-logo h2 {
  font-size: var(--font-size-xl);
  font-weight: 700;
  background: linear-gradient(135deg, #ffd700, #ff8f00);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 0.16rem;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 0.06rem;
}

.form-group label {
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.login-error {
  margin-top: 0.12rem;
  text-align: center;
  font-size: var(--font-size-sm);
  color: #ef5350;
}

.input {
  width: 100%;
  padding: 0.14rem 0.2rem;
  background: rgba(255, 255, 255, 0.05);
  border: 0.02rem solid rgba(255, 255, 255, 0.1);
  border-radius: var(--radius-md);
  color: var(--color-text-primary);
  font-size: var(--font-size-base);
  outline: none;
  transition: border-color 0.2s;
}

.input:focus {
  border-color: var(--color-accent-gold);
}
</style>
