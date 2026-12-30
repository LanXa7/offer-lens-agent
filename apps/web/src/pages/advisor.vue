<script setup lang="ts">
import { computed, onUnmounted, ref } from "vue"
import { useMutation } from "@tanstack/vue-query"
import { eden } from "../api/eden"
import AdvisorMarkdown from "../components/AdvisorMarkdown.vue"
import {
  isOversizedResponse,
  uncertaintyLabel,
  type AdvisorResponse,
  type ChatMessage,
} from "../advisor-chat"

const messages = ref<ChatMessage[]>([])
const question = ref("")
const activeQuestion = ref("")
const controller = ref<AbortController>()
const slow = ref(false)
const requestError = ref("")
let slowTimer: ReturnType<typeof setTimeout> | undefined

const askMutation = useMutation({
  mutationFn: async ({ text, signal }: { text: string; signal: AbortSignal }) => {
    const response = await eden.advisor.ask.post({ question: text }, { fetch: { signal } })
    if (response.error) {
      const error = new Error("建议暂时无法生成，请稍后重试。")
      if (response.status === 401) error.message = "请先登录后再使用 Agent。"
      throw error
    }
    return response.data as AdvisorResponse
  },
  onSuccess: (response) => {
    const oversized = isOversizedResponse(response)
    messages.value.push({
      id: crypto.randomUUID(),
      role: "assistant",
      text: oversized ? "返回结果超过安全显示长度。请缩小比较范围后重试。" : response.answer,
      traces: oversized ? [] : response.traces,
      status: response.status,
      oversized,
    })
    requestError.value = ""
  },
  onError: (error) => {
    if (!controller.value?.signal.aborted) requestError.value = error.message
  },
  onSettled: () => {
    controller.value = undefined
    slow.value = false
    if (slowTimer) clearTimeout(slowTimer)
  },
})

const isPending = computed(() => askMutation.isPending.value)

async function send(text: string, addUserMessage = true) {
  const trimmed = text.trim()
  if (!trimmed || isPending.value) return
  activeQuestion.value = trimmed
  requestError.value = ""
  if (addUserMessage) {
    messages.value.push({ id: crypto.randomUUID(), role: "user", text: trimmed })
  }
  question.value = ""
  const requestController = new AbortController()
  controller.value = requestController
  slowTimer = setTimeout(() => {
    slow.value = true
  }, 12_000)
  try {
    await askMutation.mutateAsync({ text: trimmed, signal: requestController.signal })
  } catch {
    // The mutation exposes the error state in requestError.
  }
}

function stop() {
  controller.value?.abort()
  requestError.value = "请求已中断，未形成完整结论。可以重新发送问题。"
}

onUnmounted(stop)
</script>

<template>
  <main class="min-h-screen bg-base-200 px-3 py-5 sm:px-6 sm:py-8">
    <section
      class="mx-auto flex min-h-[calc(100vh-2.5rem)] w-full max-w-4xl flex-col overflow-hidden rounded-box bg-base-100 shadow-sm sm:min-h-[calc(100vh-4rem)]"
    >
      <header
        class="flex flex-wrap items-center justify-between gap-3 border-b border-base-300 px-4 py-4 sm:px-6"
      >
        <div>
          <p class="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Offer Lens</p>
          <h1 class="mt-1 text-2xl font-bold">选校建议</h1>
        </div>
        <nav class="flex gap-2" aria-label="主要导航">
          <RouterLink to="/offers" class="btn btn-ghost btn-sm">历史 Offer</RouterLink>
          <RouterLink to="/dashboard" class="btn btn-ghost btn-sm">首页</RouterLink>
        </nav>
      </header>

      <section
        class="flex-1 space-y-5 overflow-y-auto px-3 py-5 sm:px-6"
        aria-label="对话"
        aria-live="polite"
      >
        <div v-if="messages.length === 0 && !isPending" class="mx-auto max-w-xl py-12 text-center">
          <h2 class="text-lg font-semibold">从你的选校问题开始</h2>
          <p class="mt-2 text-sm leading-relaxed text-base-content/65">
            可询问美国学校与项目比较、历史案例和申请风险。回答会显示数据来源、样本范围与工具活动。
          </p>
          <p class="mt-4 rounded-box bg-base-200 p-3 text-left text-sm">
            例如：比较计算机硕士项目的历史录取情况，并说明样本年份和不确定性。
          </p>
        </div>

        <article
          v-for="message in messages"
          :key="message.id"
          class="flex"
          :class="message.role === 'user' ? 'justify-end' : 'justify-start'"
        >
          <div
            class="w-full min-w-0 max-w-3xl rounded-box p-4"
            :class="
              message.role === 'user'
                ? 'bg-primary text-primary-content sm:max-w-[85%]'
                : 'bg-base-200'
            "
          >
            <p
              v-if="message.role === 'user'"
              class="whitespace-pre-wrap wrap-break-word text-sm leading-relaxed"
            >
              {{ message.text }}
            </p>
            <AdvisorMarkdown v-else :text="message.text" />
            <p
              v-if="message.oversized"
              class="mt-3 rounded-lg bg-warning/15 p-3 text-sm"
              role="status"
            >
              返回内容较长，已限制显示。请缩小比较范围后重试。
            </p>
            <p
              v-if="message.status && uncertaintyLabel(message.status)"
              class="mt-3 text-xs text-warning"
            >
              {{ uncertaintyLabel(message.status) }}
            </p>
            <details
              v-if="message.traces?.length"
              class="collapse collapse-arrow mt-4 border-t border-base-300"
            >
              <summary class="collapse-title min-h-0 py-3 ps-0 text-sm font-medium">
                工具活动与来源
              </summary>
              <ol class="collapse-content space-y-2 px-0">
                <li
                  v-for="(trace, index) in message.traces"
                  :key="`${index}-${trace.tool}`"
                  class="rounded-lg bg-base-100 p-3 text-xs"
                >
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="font-semibold">{{ trace.tool }}</span>
                    <span
                      class="badge badge-xs"
                      :class="
                        trace.type === 'tool-failure'
                          ? 'badge-error'
                          : trace.type === 'tool-start'
                            ? 'badge-info'
                            : 'badge-success'
                      "
                    >
                      {{
                        trace.type === "tool-start"
                          ? "运行中"
                          : trace.type === "tool-failure"
                            ? "失败"
                            : "完成"
                      }}
                    </span>
                  </div>
                  <p v-if="trace.arguments" class="mt-2 wrap-break-word text-base-content/70">
                    参数：{{ JSON.stringify(trace.arguments) }}
                  </p>
                  <p v-if="trace.summary" class="mt-1 wrap-break-word text-base-content/70">
                    {{ trace.summary }}
                  </p>
                  <p v-if="trace.source" class="mt-1 wrap-break-word font-medium text-primary">
                    来源：{{ trace.source }}
                  </p>
                </li>
              </ol>
            </details>
          </div>
        </article>

        <div v-if="isPending" class="flex justify-start" role="status" aria-live="polite">
          <div class="flex items-center gap-3 rounded-box bg-base-200 px-4 py-3 text-sm">
            <span class="loading loading-spinner loading-sm"></span>
            <span>{{
              slow
                ? "正在等待 Agent 响应，历史数据查询可能需要一些时间…"
                : "正在分析问题并查询证据…"
            }}</span>
          </div>
        </div>
        <div v-if="requestError" class="alert alert-error" role="alert">
          <span>{{ requestError }}</span>
          <button class="btn btn-sm" :disabled="isPending" @click="send(activeQuestion, false)">
            重试
          </button>
        </div>
      </section>

      <form class="border-t border-base-300 p-3 sm:p-4" @submit.prevent="send(question)">
        <label for="advisor-question" class="sr-only">你的问题</label>
        <textarea
          id="advisor-question"
          v-model="question"
          class="textarea textarea-bordered min-h-24 w-full resize-y"
          maxlength="4000"
          placeholder="询问学校、项目或历史申请结果…"
          :disabled="isPending"
        ></textarea>
        <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p class="text-xs text-base-content/55">对话仅保留在当前页面会话中</p>
          <div class="flex gap-2">
            <button v-if="isPending" class="btn btn-outline btn-sm" type="button" @click="stop">
              停止生成
            </button>
            <button
              v-else
              class="btn btn-primary btn-sm"
              type="submit"
              :disabled="!question.trim()"
            >
              发送
            </button>
          </div>
        </div>
      </form>
    </section>
  </main>
</template>
