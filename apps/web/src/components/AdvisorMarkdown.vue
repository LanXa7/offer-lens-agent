<script lang="ts">
import MarkdownIt from "markdown-it"

const markdown = new MarkdownIt({ html: false }).disable("image")
markdown.renderer.rules.table_open = () =>
  '<div class="overflow-x-auto"><table class="table table-sm">\n'
markdown.renderer.rules.table_close = () => "</table></div>\n"
</script>

<script setup lang="ts">
import { computed } from "vue"

const props = defineProps<{ text: string }>()
const html = computed(() => markdown.render(props.text))
</script>

<template>
  <div
    class="advisor-markdown space-y-3 wrap-break-word text-sm leading-relaxed"
    v-html="html"
  ></div>
</template>

<style scoped>
@reference "../style.css";

.advisor-markdown :deep(:is(h1, h2, h3, h4, h5, h6)) {
  @apply font-semibold;
}

.advisor-markdown :deep(:is(h1, h2)) {
  @apply text-lg;
}

.advisor-markdown :deep(ul) {
  @apply list-disc ps-5;
}

.advisor-markdown :deep(ol) {
  @apply list-decimal ps-5;
}

.advisor-markdown :deep(a) {
  @apply text-primary underline;
}

.advisor-markdown :deep(blockquote) {
  @apply border-s-2 border-base-300 ps-3;
}

.advisor-markdown :deep(code) {
  @apply rounded bg-base-300 px-1;
}

.advisor-markdown :deep(pre) {
  @apply overflow-x-auto rounded-box bg-base-300 p-3;
}

.advisor-markdown :deep(pre code) {
  @apply bg-transparent p-0;
}
</style>
