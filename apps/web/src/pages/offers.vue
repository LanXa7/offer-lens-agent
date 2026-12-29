<script setup lang="ts">
import { computed, ref } from "vue"
import { useQuery } from "@tanstack/vue-query"
import { eden } from "../api/eden"
import type { OfferCard } from "../../../server/src/modules/offer-cards/service"

type OfferSearchResponse = {
  items: OfferCard[]
  total: number
  pageIndex: number
  pageSize: number
  coverage: { admissionYears: string[]; resultCounts: Record<string, number> }
}

const search = ref("")
const school = ref("")
const program = ref("")
const degree = ref("")
const major = ref("")
const admissionYear = ref("")
const result = ref("")
const pageIndex = ref(0)
const pageSize = 12
const selectedId = ref<string>()

const filters = computed(() => ({
  q: search.value || null,
  school: school.value || null,
  program: program.value || null,
  degree: degree.value || null,
  major: major.value || null,
  admissionYear: admissionYear.value || null,
  result: result.value || null,
  pageIndex: String(pageIndex.value),
  pageSize: String(pageSize),
}))
const offersQuery = useQuery({
  queryKey: ["offers", filters],
  queryFn: async () => {
    const response = await eden.offers.get({ query: filters.value })
    if (response.error) throw response.error
    return response.data as unknown as OfferSearchResponse
  },
})
const detailQuery = useQuery({
  queryKey: ["offer-detail", selectedId],
  enabled: computed(() => Boolean(selectedId.value)),
  queryFn: async () => {
    const response = await eden.offers({ offerId: selectedId.value! }).get()
    if (response.error) throw response.error
    return response.data as OfferCard
  },
})
const totalPages = computed(() =>
  Math.max(1, Math.ceil((offersQuery.data.value?.total ?? 0) / pageSize)),
)
const visibleBackground = (background: Record<string, string | null>) =>
  Object.entries({
    本科院校档位: background.undergraduateSchoolRank,
    本科院校: background.undergraduateSchool,
    本科专业: background.undergraduateMajor,
    本科成绩: background.undergraduateGpa,
    研究生院校: background.graduateSchool,
    研究生专业: background.graduateMajor,
    研究生成绩: background.graduateGpa,
    研究生院校档位: background.graduateSchoolRank,
    TOEFL: background.toefl,
    GRE: background.gre,
  }).filter(([, value]) => Boolean(value?.trim()))

function resetPage() {
  pageIndex.value = 0
}
</script>

<template>
  <main class="min-h-screen bg-base-200 px-4 py-8 sm:px-8">
    <div class="mx-auto max-w-6xl space-y-6">
      <header class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="text-sm font-semibold uppercase tracking-wide text-primary">Offer Lens</p>
          <h1 class="mt-1 text-3xl font-bold">历史 Offer</h1>
          <p class="mt-2 max-w-2xl text-base-content/70">
            浏览匿名历史申请结果，比较项目和结构化背景信息。
          </p>
        </div>
        <RouterLink to="/" class="btn btn-ghost">返回主页</RouterLink>
      </header>

      <section class="card bg-base-100 shadow-sm" aria-label="搜索与筛选">
        <div class="card-body gap-4">
          <label class="form-control"
            ><span class="label-text mb-2">关键词</span
            ><input
              v-model="search"
              class="input input-bordered w-full"
              placeholder="学校、项目、专业、年份或结果"
              @input="resetPage"
          /></label>
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label class="form-control"
              ><span class="label-text mb-2">学校</span
              ><input v-model="school" class="input input-bordered" @input="resetPage"
            /></label>
            <label class="form-control"
              ><span class="label-text mb-2">项目</span
              ><input v-model="program" class="input input-bordered" @input="resetPage"
            /></label>
            <label class="form-control"
              ><span class="label-text mb-2">学位</span
              ><input v-model="degree" class="input input-bordered" @input="resetPage"
            /></label>
            <label class="form-control"
              ><span class="label-text mb-2">专业</span
              ><input v-model="major" class="input input-bordered" @input="resetPage"
            /></label>
            <label class="form-control"
              ><span class="label-text mb-2">入学年份</span
              ><input
                v-model="admissionYear"
                class="input input-bordered"
                inputmode="numeric"
                @input="resetPage"
            /></label>
            <label class="form-control"
              ><span class="label-text mb-2">结果</span
              ><input v-model="result" class="input input-bordered" @input="resetPage"
            /></label>
          </div>
        </div>
      </section>

      <div
        v-if="offersQuery.isPending.value"
        class="flex items-center gap-3 rounded-box bg-base-100 p-6"
        role="status"
      >
        <span class="loading loading-spinner"></span>正在加载历史记录…
      </div>
      <div v-else-if="offersQuery.isError.value" class="alert alert-error" role="alert">
        <span>历史记录暂时无法加载。请检查连接后重试。</span
        ><button class="btn btn-sm" @click="offersQuery.refetch()">重试</button>
      </div>
      <template v-else-if="offersQuery.data.value">
        <section
          class="flex flex-wrap items-center justify-between gap-3 rounded-box bg-base-100 p-4 text-sm"
          aria-live="polite"
        >
          <p>
            <strong>{{ offersQuery.data.value.total.toLocaleString() }}</strong> 条匹配记录
            <span class="text-base-content/60"
              >· 入学年份
              {{ offersQuery.data.value.coverage.admissionYears.join(", ") || "暂无" }}</span
            >
          </p>
          <div class="flex flex-wrap gap-2">
            <span
              v-for="(count, label) in offersQuery.data.value.coverage.resultCounts"
              :key="label"
              class="badge badge-outline"
              >{{ label }} {{ count }}</span
            >
          </div>
        </section>
        <section
          v-if="offersQuery.data.value.items.length"
          class="grid gap-4 md:grid-cols-2"
          aria-label="OfferCard 列表"
        >
          <article
            v-for="offer in offersQuery.data.value.items"
            :key="offer.id"
            class="card min-w-0 bg-base-100 shadow-sm"
          >
            <div class="card-body">
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="min-w-0">
                  <h2 v-if="offer.school" class="wrap-break-word text-xl font-bold">
                    {{ offer.school }}
                  </h2>
                  <p v-if="offer.program" class="mt-1 wrap-break-word text-sm text-base-content/70">
                    {{ offer.program }}
                  </p>
                </div>
                <span v-if="offer.result" class="badge badge-primary badge-outline">
                  {{ offer.result }}
                </span>
              </div>
              <p
                v-if="
                  [offer.degree, offer.major, offer.admissionYear, offer.admissionSemester].some(
                    Boolean,
                  )
                "
                class="text-sm"
              >
                {{
                  [offer.degree, offer.major, offer.admissionYear, offer.admissionSemester]
                    .filter(Boolean)
                    .join(" · ")
                }}
              </p>
              <p
                class="text-xs"
                :class="offer.schoolMapping.status === 'matched' ? 'text-success' : 'text-warning'"
              >
                学校映射：{{
                  offer.schoolMapping.status === "matched"
                    ? offer.schoolMapping.standardName
                    : "待核对 · " + offer.schoolMapping.method
                }}
              </p>
              <div v-if="visibleBackground(offer.background).length" class="flex flex-wrap gap-2">
                <span
                  v-for="[label, value] in visibleBackground(offer.background)"
                  :key="label"
                  class="max-w-full rounded-lg bg-base-200 px-2 py-1 text-xs wrap-break-word"
                  >{{ label }}：{{ value }}</span
                >
              </div>
              <div class="card-actions justify-end">
                <button class="btn btn-primary btn-sm" @click="selectedId = offer.id">
                  查看详情
                </button>
              </div>
            </div>
          </article>
        </section>
        <section v-else class="rounded-box bg-base-100 px-6 py-12 text-center">
          <h2 class="text-lg font-semibold">没有找到匹配记录</h2>
          <p class="mt-2 text-sm text-base-content/65">调整关键词或筛选条件后再试。</p>
        </section>
        <nav v-if="offersQuery.data.value.total" class="join flex justify-center" aria-label="分页">
          <button class="btn join-item" :disabled="pageIndex <= 0" @click="pageIndex--">
            上一页</button
          ><span class="btn join-item pointer-events-none"
            >{{ pageIndex + 1 }} / {{ totalPages }}</span
          ><button
            class="btn join-item"
            :disabled="pageIndex + 1 >= totalPages"
            @click="pageIndex++"
          >
            下一页
          </button>
        </nav>
      </template>
    </div>

    <dialog class="modal" :open="Boolean(selectedId)" @click.self="selectedId = undefined">
      <section class="modal-box max-h-[85vh] max-w-2xl overflow-y-auto">
        <template v-if="detailQuery.isPending.value"
          ><span class="loading loading-spinner"></span>正在加载详情…</template
        >
        <div v-else-if="detailQuery.isError.value" class="alert alert-error">
          详情加载失败<button class="btn btn-sm" @click="detailQuery.refetch()">重试</button>
        </div>
        <template v-else-if="detailQuery.data.value"
          ><h2 class="wrap-break-word text-2xl font-bold">{{ detailQuery.data.value.school }}</h2>
          <p v-if="detailQuery.data.value.program" class="mt-2 wrap-break-word">
            {{ detailQuery.data.value.program }}
          </p>
          <p class="mt-2 text-sm">
            {{
              [
                detailQuery.data.value.degree,
                detailQuery.data.value.major,
                detailQuery.data.value.admissionYear,
                detailQuery.data.value.admissionSemester,
                detailQuery.data.value.result,
              ]
                .filter(Boolean)
                .join(" · ")
            }}
          </p>
          <p class="mt-2 text-sm">
            学校映射：{{ detailQuery.data.value.schoolMapping.status }} ·
            {{ detailQuery.data.value.schoolMapping.method }} ·
            {{ Math.round(detailQuery.data.value.schoolMapping.confidence * 100) }}%
          </p>
          <dl class="mt-5 grid gap-3 sm:grid-cols-2">
            <template
              v-for="[label, value] in visibleBackground(detailQuery.data.value.background)"
              :key="label"
              ><div class="min-w-0 rounded-lg bg-base-200 p-3">
                <dt class="text-xs text-base-content/60">{{ label }}</dt>
                <dd class="mt-1 wrap-break-word">{{ value }}</dd>
              </div></template
            >
          </dl></template
        >
        <div class="modal-action">
          <button class="btn" @click="selectedId = undefined">关闭</button>
        </div>
      </section>
    </dialog>
  </main>
</template>
