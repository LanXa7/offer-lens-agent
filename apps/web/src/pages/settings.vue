<script setup lang="ts">
import { computed, ref, watch } from "vue"
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query"
import { eden } from "../api/eden"

const queryClient = useQueryClient()
const model = ref("")
const apiKey = ref("")
const errorMessage = ref("")
const successMessage = ref("")
const configQuery = useQuery({
  queryKey: ["model-config"],
  queryFn: async () => {
    const result = await eden["model-config"].get()
    if (result.error) throw new Error("无法读取模型配置，请稍后重试")
    if (!result.data || "success" in result.data) return null
    model.value = result.data.model
    return result.data
  },
})
const savedConfig = computed(() => configQuery.data.value ?? null)

const loadModels = useMutation({
  mutationFn: async () => {
    const key = apiKey.value
    const result = await eden["model-config"].models.post({ apiKey: key })
    if (key !== apiKey.value) return []
    if (result.error || !result.data) throw new Error("无法获取模型列表，请稍后重试")
    if ("success" in result.data) throw new Error(result.data.error.message)
    return result.data.models
  },
  onSuccess: (models) => {
    if (!models.length) return
    if (!models.some(({ id }) => id === model.value)) model.value = models[0].id
  },
})
watch(apiKey, () => loadModels.reset(), { flush: "sync" })
const modelOptions = computed(() => loadModels.data.value ?? [])
const canSave = computed(() => modelOptions.value.some(({ id }) => id === model.value))

const saveConfig = useMutation({
  mutationFn: async () => {
    const result = await eden["model-config"].put({
      provider: "deepseek",
      model: model.value.trim(),
      apiKey: apiKey.value,
    })
    if (result.error || (result.data && "success" in result.data && !result.data.success)) {
      const message =
        result.data && "success" in result.data
          ? result.data.error.message
          : "保存失败，请检查配置后重试"
      throw new Error(message)
    }
    return result.data
  },
  onSuccess: async () => {
    apiKey.value = ""
    errorMessage.value = ""
    successMessage.value = "模型配置已加密保存"
    await queryClient.invalidateQueries({ queryKey: ["model-config"] })
  },
  onError: (error) => {
    errorMessage.value = error.message
    successMessage.value = ""
  },
})
const testConfig = useMutation({
  mutationFn: async () => {
    const result = await eden["model-config"].test.post()
    if (result.error || (result.data && "success" in result.data && !result.data.success)) {
      const message =
        result.data && "success" in result.data ? result.data.error.message : "连接测试失败，请重试"
      throw new Error(message)
    }
    return result.data
  },
  onSuccess: () => {
    errorMessage.value = ""
    successMessage.value = "模型服务连接成功"
  },
  onError: (error) => {
    errorMessage.value = error.message
    successMessage.value = ""
  },
})
const deleteConfig = useMutation({
  mutationFn: async () => {
    const result = await eden["model-config"].delete()
    if (result.error) throw new Error("删除配置失败，请稍后重试")
  },
  onSuccess: async () => {
    apiKey.value = ""
    model.value = ""
    errorMessage.value = ""
    successMessage.value = "模型配置已删除"
    await queryClient.invalidateQueries({ queryKey: ["model-config"] })
  },
  onError: (error) => {
    errorMessage.value = error.message
    successMessage.value = ""
  },
})
</script>

<template>
  <main class="min-h-screen px-5 py-12">
    <section class="mx-auto w-full max-w-2xl">
      <RouterLink class="link link-primary text-sm" to="/dashboard">返回首页</RouterLink>
      <h1 class="mt-5 text-3xl font-bold tracking-tight">模型服务</h1>
      <p class="mt-2 text-base-content/70">连接 OpenAI-compatible 模型，为后续建议提供模型能力。</p>

      <div class="card mt-8 border border-base-300 bg-base-100 shadow-sm">
        <form class="card-body gap-5" @submit.prevent="canSave && saveConfig.mutate()">
          <label class="form-control">
            <span class="label-text mb-2">服务商</span>
            <select class="select select-bordered w-full" disabled>
              <option value="deepseek">DeepSeek</option>
            </select>
          </label>
          <div v-if="savedConfig" class="rounded-box bg-base-200 px-4 py-3 text-sm">
            <span class="font-medium">已配置</span>
            <span class="ml-3 font-mono text-base-content/70">{{ savedConfig.maskedApiKey }}</span>
          </div>
          <label class="form-control">
            <span class="label-text mb-2">{{ savedConfig ? "替换 API Key" : "API Key" }}</span>
            <input
              v-model="apiKey"
              class="input input-bordered w-full font-mono"
              type="password"
              autocomplete="new-password"
              :placeholder="savedConfig ? '输入新 Key 以替换当前密钥' : '粘贴 API Key'"
              required
            />
          </label>
          <p class="text-xs text-base-content/60">密钥由服务器加密保存，保存后不会再次显示。</p>
          <button
            class="btn btn-outline self-start"
            type="button"
            :disabled="!apiKey.trim() || loadModels.isPending.value || saveConfig.isPending.value"
            @click="loadModels.mutate()"
          >
            <span
              v-if="loadModels.isPending.value"
              class="loading loading-spinner loading-xs"
            ></span>
            获取模型
          </button>
          <label class="form-control">
            <span class="label-text mb-2">模型名称</span>
            <select v-model="model" class="select w-full" :disabled="!modelOptions.length" required>
              <template v-if="!modelOptions.length">
                <option v-if="savedConfig" :value="savedConfig.model">
                  {{ savedConfig.model }}
                </option>
                <option v-else value="">请先获取模型</option>
              </template>
              <option v-for="option in modelOptions" :key="option.id" :value="option.id">
                {{ option.name }}
              </option>
            </select>
          </label>
          <div v-if="loadModels.error.value" class="alert alert-error py-3 text-sm" role="alert">
            {{ loadModels.error.value.message }}
          </div>
          <div v-if="errorMessage" class="alert alert-error py-3 text-sm" role="alert">
            {{ errorMessage }}
          </div>
          <div v-if="successMessage" class="alert alert-success py-3 text-sm" role="status">
            {{ successMessage }}
          </div>
          <div class="flex flex-wrap gap-3">
            <button
              class="btn btn-primary"
              type="submit"
              :disabled="!canSave || loadModels.isPending.value || saveConfig.isPending.value"
            >
              <span
                v-if="saveConfig.isPending.value"
                class="loading loading-spinner loading-xs"
              ></span>
              {{ savedConfig ? "保存并替换" : "保存配置" }}
            </button>
            <button
              v-if="savedConfig"
              class="btn btn-outline"
              type="button"
              :disabled="testConfig.isPending.value"
              @click="testConfig.mutate()"
            >
              <span
                v-if="testConfig.isPending.value"
                class="loading loading-spinner loading-xs"
              ></span
              >测试连接
            </button>
            <button
              v-if="savedConfig"
              class="btn btn-ghost text-error"
              type="button"
              :disabled="deleteConfig.isPending.value"
              @click="deleteConfig.mutate()"
            >
              删除配置
            </button>
          </div>
        </form>
      </div>
    </section>
  </main>
</template>
