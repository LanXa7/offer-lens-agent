<script setup lang="ts">
defineEmits<{ logout: [] }>()
</script>

<template>
  <nav class="flex flex-wrap items-center gap-2" aria-label="账户菜单">
    <RouterLink class="btn btn-ghost btn-sm" to="/advisor">选校建议</RouterLink>
    <RouterLink class="btn btn-ghost btn-sm" to="/offers">历史 Offer</RouterLink>
    <RouterLink class="btn btn-ghost btn-sm" to="/settings">模型服务设置</RouterLink>
    <button class="btn btn-outline btn-sm" type="button" @click="$emit('logout')">退出登录</button>
  </nav>
</template>
