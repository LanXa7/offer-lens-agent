<script setup lang="ts">
import { onUnmounted, ref } from "vue";
import { useMutation } from "@tanstack/vue-query";
import { eden, setAuthToken } from "../api/eden";

const email = ref("");
const code = ref("");
const cooldown = ref(0);
const accountEmail = ref<string>();
const errorMessage = ref("");
const successMessage = ref("");

const cooldownTimer = setInterval(() => {
  if (cooldown.value > 0) {
    cooldown.value -= 1;
  }
}, 1000);
onUnmounted(() => clearInterval(cooldownTimer));

const requestCode = useMutation({
  mutationFn: async () => {
    const result = await eden.auth.code.post({ email: email.value.trim() });
    if (result.error || (result.data && "success" in result.data && !result.data.success)) {
      throw new Error("验证码发送失败，请稍后重试");
    }
  },
  onSuccess: () => {
    cooldown.value = 60;
    errorMessage.value = "";
    successMessage.value = "验证码已发送，请检查邮箱";
  },
  onError: (error) => {
    errorMessage.value = error.message;
    successMessage.value = "";
  },
});

const verifyCode = useMutation({
  mutationFn: async () => {
    const result = await eden.auth.verify.post({
      email: email.value.trim(),
      code: code.value,
    });
    if (result.error || !result.data || !("account" in result.data) || !("token" in result.data)) {
      throw new Error("验证码无效或已过期，请检查后重试");
    }
    setAuthToken(result.data.token);
    return result.data.account;
  },
  onSuccess: (account) => {
    accountEmail.value = account.email;
    errorMessage.value = "";
    successMessage.value = "登录成功";
  },
  onError: (error) => {
    errorMessage.value = error.message;
    successMessage.value = "";
  },
});
</script>

<template>
  <main class="hero min-h-screen px-6">
    <section
      class="hero-content w-full max-w-5xl flex-col items-stretch gap-12 py-16 lg:flex-row lg:items-center lg:gap-20"
    >
      <div class="flex-1">
        <p class="text-sm font-semibold uppercase tracking-[0.2em] text-primary">Offer Lens</p>
        <h1 class="mt-4 text-4xl font-bold tracking-tight sm:text-5xl">
          把申请进度与 Offer 收在一处
        </h1>
        <p class="mt-5 max-w-xl text-lg leading-relaxed text-base-content/70">
          使用邮箱验证码登录，首次验证后自动创建账号。
        </p>
      </div>

      <section
        class="card w-full max-w-md border border-base-300 bg-base-100 shadow-xl"
        aria-labelledby="login-title"
      >
        <div class="card-body gap-5">
          <div>
            <h2 id="login-title" class="card-title text-2xl">邮箱登录</h2>
            <p class="mt-1 text-sm text-base-content/65">验证码 3 分钟内有效</p>
          </div>

          <form class="space-y-4" @submit.prevent="verifyCode.mutate()">
            <label class="form-control w-full">
              <span class="label-text mb-2">邮箱</span>
              <input
                v-model="email"
                class="input input-bordered w-full"
                type="email"
                autocomplete="email"
                placeholder="you@example.com"
                required
                :disabled="Boolean(accountEmail)"
              />
            </label>

            <div class="join w-full">
              <input
                v-model="code"
                class="input input-bordered join-item min-w-0 flex-1"
                type="text"
                inputmode="numeric"
                autocomplete="one-time-code"
                pattern="[0-9]{6}"
                maxlength="6"
                placeholder="6 位验证码"
                required
                :disabled="Boolean(accountEmail)"
              />
              <button
                class="btn btn-outline join-item"
                type="button"
                :disabled="
                  !email || cooldown > 0 || requestCode.isPending.value || Boolean(accountEmail)
                "
                @click="requestCode.mutate()"
              >
                <span
                  v-if="requestCode.isPending.value"
                  class="loading loading-spinner loading-xs"
                ></span>
                <span v-else-if="cooldown > 0">{{ cooldown }} 秒后重发</span>
                <span v-else>发送验证码</span>
              </button>
            </div>

            <div v-if="errorMessage" class="alert alert-error py-3 text-sm" role="alert">
              {{ errorMessage }}
            </div>
            <div v-if="successMessage" class="alert alert-success py-3 text-sm" role="status">
              {{ successMessage }}
            </div>

            <button
              class="btn btn-primary w-full"
              type="submit"
              :disabled="
                !email || code.length !== 6 || verifyCode.isPending.value || Boolean(accountEmail)
              "
            >
              <span
                v-if="verifyCode.isPending.value"
                class="loading loading-spinner loading-sm"
              ></span>
              <span v-else>{{ accountEmail ? "已登录" : "登录 / 注册" }}</span>
            </button>
          </form>

          <p v-if="accountEmail" class="break-all text-sm text-base-content/70">
            {{ accountEmail }}
          </p>
        </div>
      </section>
      <RouterLink v-if="accountEmail" class="link link-primary" to="/settings"
        >模型服务设置</RouterLink
      >
    </section>
  </main>
</template>
