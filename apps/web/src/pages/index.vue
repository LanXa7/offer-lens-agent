<script setup lang="ts">
import { onUnmounted, ref } from "vue"
import { useMutation } from "@tanstack/vue-query"
import { useRouter } from "vue-router"
import { eden, setAuthToken } from "../api/eden"

const router = useRouter()

const email = ref("")
const code = ref("")
const cooldown = ref(0)
const errorMessage = ref("")
const successMessage = ref("")

const cooldownTimer = setInterval(() => {
  if (cooldown.value > 0) cooldown.value -= 1
}, 1000)
onUnmounted(() => clearInterval(cooldownTimer))

const requestCode = useMutation({
  mutationFn: async () => {
    const result = await eden.auth.code.post({ email: email.value.trim() })
    if (result.error || (result.data && "success" in result.data && !result.data.success)) {
      throw new Error("验证码发送失败，请稍后重试")
    }
  },
  onSuccess: () => {
    cooldown.value = 60
    errorMessage.value = ""
    successMessage.value = "验证码已发送，请检查邮箱"
  },
  onError: (error) => {
    errorMessage.value = error.message
    successMessage.value = ""
  },
})

const verifyCode = useMutation({
  mutationFn: async () => {
    const result = await eden.auth.verify.post({
      email: email.value.trim(),
      code: code.value,
    })
    if (result.error || !result.data || !("account" in result.data) || !("token" in result.data)) {
      throw new Error("验证码无效或已过期，请检查后重试")
    }
    setAuthToken(result.data.token, result.data.account.email)
    return result.data.account
  },
  onSuccess: () => {
    errorMessage.value = ""
    successMessage.value = ""
    void router.push("/dashboard")
  },
  onError: (error) => {
    errorMessage.value = error.message
    successMessage.value = ""
  },
})
</script>

<template>
  <section
    class="grid min-h-screen grid-cols-1 bg-base-100 lg:grid-cols-[1.618fr_1fr]"
    aria-labelledby="login-title"
  >
    <aside
      class="relative isolate flex min-h-84 overflow-hidden bg-[#17372e] px-6 py-7 text-[#f7f3e8] sm:min-h-100 sm:px-10 sm:py-9 lg:min-h-screen lg:px-14 lg:py-12 xl:px-20"
    >
      <div
        aria-hidden="true"
        class="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_75%_22%,rgba(198,211,173,0.2),transparent_34%),linear-gradient(145deg,#1f4036,#10251f_74%)]"
      ></div>
      <div
        aria-hidden="true"
        class="pointer-events-none absolute -right-44 top-[12%] h-128 w-lg rounded-full border border-[#f6efdc]/10"
      ></div>
      <div
        aria-hidden="true"
        class="pointer-events-none absolute -right-24 top-[22%] h-92 w-92 rounded-full border border-[#f6efdc]/10"
      ></div>
      <div
        aria-hidden="true"
        class="pointer-events-none absolute bottom-[18%] right-[12%] h-3 w-3 rounded-full bg-[#dda87a] shadow-[0_0_0_12px_rgba(221,168,122,0.12)]"
      ></div>

      <div class="relative z-10 flex min-h-72 flex-1 flex-col justify-between gap-16 lg:min-h-0">
        <RouterLink to="/" class="flex w-fit items-center gap-3" aria-label="Offer Lens 首页">
          <span
            aria-hidden="true"
            class="flex h-10 w-10 items-center justify-center rounded-full border border-[#f7f3e8]/55 font-serif text-xl"
            >O</span
          >
          <span class="text-sm font-semibold tracking-[0.2em]">OFFER LENS</span>
        </RouterLink>

        <div class="max-w-xl pb-3 sm:pb-8 lg:pb-[12vh]">
          <h1
            class="max-w-[12ch] font-serif text-5xl leading-[1.08] tracking-tight sm:text-6xl xl:text-7xl"
          >
            把下一站，<br />看得更清楚。
          </h1>
          <p class="mt-6 max-w-md text-base leading-7 text-[#f7f3e8]/72 sm:text-lg sm:leading-8">
            整理每份申请，也用真实案例为决定多一点依据。
          </p>
        </div>
      </div>
    </aside>

    <section
      class="flex min-h-144 items-center justify-center px-6 py-12 sm:px-10 lg:min-h-screen lg:px-12 xl:px-20"
    >
      <div class="w-full max-w-sm">
        <div class="mb-10">
          <p class="mb-3 text-sm font-semibold tracking-[0.12em] text-primary">邮箱验证码登录</p>
          <h2 id="login-title" class="font-serif text-3xl tracking-tight sm:text-4xl">欢迎回来</h2>
          <p class="mt-3 text-sm leading-6 text-base-content/65">
            首次验证后将自动创建账号，继续管理你的申请。
          </p>
        </div>

        <form class="space-y-5" @submit.prevent="verifyCode.mutate()">
          <label class="form-control w-full gap-2">
            <span class="label-text font-medium">邮箱地址</span>
            <input
              v-model="email"
              class="input input-bordered h-13 w-full rounded-2xl bg-base-100 px-4"
              type="email"
              autocomplete="email"
              placeholder="name@example.com"
              required
            />
          </label>

          <label class="form-control w-full gap-2">
            <span class="label-text font-medium">验证码</span>
            <div class="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
              <input
                v-model="code"
                class="input input-bordered h-13 min-w-0 rounded-2xl bg-base-100 px-4 tracking-[0.24em]"
                type="text"
                inputmode="numeric"
                autocomplete="one-time-code"
                pattern="[0-9]{6}"
                maxlength="6"
                placeholder="输入 6 位验证码"
                required
              />
              <button
                class="btn h-13 rounded-2xl border border-base-300 bg-base-100 px-3 text-sm font-medium shadow-none sm:px-4"
                type="button"
                :disabled="!email || cooldown > 0 || requestCode.isPending.value"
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
            <span class="label-text-alt mt-1 text-base-content/55">验证码 3 分钟内有效</span>
          </label>

          <div v-if="errorMessage" class="alert alert-error py-3 text-sm" role="alert">
            {{ errorMessage }}
          </div>
          <div v-if="successMessage" class="alert alert-success py-3 text-sm" role="status">
            {{ successMessage }}
          </div>

          <button
            class="btn btn-primary mt-2 h-13 w-full rounded-2xl text-base"
            type="submit"
            :disabled="!email || code.length !== 6 || verifyCode.isPending.value"
          >
            <span
              v-if="verifyCode.isPending.value"
              class="loading loading-spinner loading-sm"
            ></span>
            <span v-else>登录 / 注册</span>
          </button>
        </form>
      </div>
    </section>
  </section>
</template>
