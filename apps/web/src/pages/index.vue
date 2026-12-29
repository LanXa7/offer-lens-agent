<script setup lang="ts">
import { useQuery } from "@tanstack/vue-query";
import { eden } from "../api/eden";

const health = useQuery({
  queryKey: ["server-health"],
  queryFn: async () => {
    const result = await eden.health.get();

    if (result.error) {
      const status = result.response?.status;
      throw new Error(status ? `Server returned ${status}` : "Server request failed");
    }

    return result.data;
  },
});
</script>

<template>
  <main class="hero min-h-screen px-6">
    <section class="hero-content w-full max-w-3xl flex-col items-start gap-8 py-16">
      <div>
        <p class="text-sm font-semibold uppercase tracking-[0.2em] text-primary">Offer Lens</p>
        <h1 class="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">留学申请结果工作台</h1>
        <p class="mt-4 max-w-2xl text-lg text-base-content/70">
          用可追溯的数据和可验证的 Agent 工具，支持 Offer 展示与申请分析。
        </p>
      </div>
      <div class="card w-full border border-base-300 bg-base-100 shadow-sm">
        <div class="card-body">
          <h2 class="card-title">开发环境状态</h2>
          <div v-if="health.isPending.value" class="flex items-center gap-3" role="status">
            <span class="loading loading-spinner loading-sm"></span>正在检查后端连接
          </div>
          <div v-else-if="health.isError.value" class="alert alert-error" role="alert">
            后端暂不可用。请确认 server 正在运行。
          </div>
          <div v-else class="badge badge-success badge-lg">API {{ health.data.value?.status }}</div>
        </div>
      </div>
    </section>
  </main>
</template>
