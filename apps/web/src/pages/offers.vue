<script setup lang="ts">
import { computed, ref } from "vue"
import { useQuery } from "@tanstack/vue-query"
import { useRouter } from "vue-router"
import { eden, hasAuthToken } from "../api/eden"

const router = useRouter()
const isAuthenticated = ref(hasAuthToken())
if (!isAuthenticated.value) void router.replace("/")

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
  school: school.value || null,
  program: program.value || null,
  degree: degree.value || null,
  major: major.value || null,
  admissionYear: admissionYear.value || null,
  result: result.value || null,
  pageIndex: pageIndex.value,
  pageSize,
}))
const filterOptionsQuery = useQuery({
  queryKey: ["offer-filter-options"],
  enabled: isAuthenticated,
  queryFn: async () => {
    const response = await eden.offers["filter-options"].get()
    if (response.error || !response.data || !("degrees" in response.data)) {
      throw response.error ?? new Error("Offer filter options request failed")
    }
    return response.data
  },
})
const filterOptions = computed(() => filterOptionsQuery.data.value)
const offersQuery = useQuery({
  queryKey: ["offers", filters],
  enabled: isAuthenticated,
  queryFn: async () => {
    const response = await eden.offers.post(filters.value)
    if (response.error || !response.data || !("items" in response.data)) {
      throw response.error ?? new Error("Offer list request failed")
    }
    return response.data
  },
})
const detailQuery = useQuery({
  queryKey: ["offer-detail", selectedId],
  enabled: computed(() => isAuthenticated.value && Boolean(selectedId.value)),
  queryFn: async () => {
    const response = await eden.offers({ offerId: selectedId.value! }).get()
    if (response.error || !response.data || !("school" in response.data)) {
      throw response.error ?? new Error("Offer detail request failed")
    }
    return response.data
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
  <main v-if="isAuthenticated" class="min-h-screen bg-base-200 px-4 py-8 sm:px-8">
    <div class="mx-auto max-w-6xl space-y-6">
      <header class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="text-sm font-semibold uppercase tracking-wide text-primary">Offer Lens</p>
          <h1 class="mt-1 text-3xl font-bold">历史 Offer</h1>
          <p class="mt-2 max-w-2xl text-base-content/70">
            浏览匿名历史申请结果，比较项目和结构化背景信息。
          </p>
        </div>
        <RouterLink to="/dashboard" class="btn btn-ghost">返回主页</RouterLink>
      </header>

      <section class="card bg-base-100 shadow-sm" aria-label="筛选条件">
        <div class="card-body gap-4">
          <div class="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            <label class="block min-w-0">
              <span class="mb-2 block text-sm font-medium">学校</span>
              <input v-model="school" class="input input-bordered h-12 w-full" @input="resetPage" />
            </label>
            <label class="block min-w-0">
              <span class="mb-2 block text-sm font-medium">项目</span>
              <input
                v-model="program"
                class="input input-bordered h-12 w-full"
                @input="resetPage"
              />
            </label>
            <label class="block min-w-0">
              <span class="mb-2 block text-sm font-medium">专业</span>
              <input v-model="major" class="input input-bordered h-12 w-full" @input="resetPage" />
            </label>
            <label class="block min-w-0">
              <span class="mb-2 block text-sm font-medium">学位</span>
              <select
                v-model="degree"
                class="select h-12 w-full"
                :disabled="!filterOptions"
                @change="resetPage"
              >
                <option value="">不限学位</option>
                <option v-for="option in filterOptions?.degrees" :key="option" :value="option">
                  {{ option }}
                </option>
              </select>
            </label>
            <label class="block min-w-0">
              <span class="mb-2 block text-sm font-medium">入学年份</span>
              <select
                v-model="admissionYear"
                class="select h-12 w-full"
                :disabled="!filterOptions"
                @change="resetPage"
              >
                <option value="">不限年份</option>
                <option
                  v-for="option in filterOptions?.admissionYears"
                  :key="option"
                  :value="option"
                >
                  {{ option }}
                </option>
              </select>
            </label>
            <label class="block min-w-0">
              <span class="mb-2 block text-sm font-medium">结果</span>
              <select
                v-model="result"
                class="select h-12 w-full"
                :disabled="!filterOptions"
                @change="resetPage"
              >
                <option value="">不限结果</option>
                <option v-for="option in filterOptions?.results" :key="option" :value="option">
                  {{ option }}
                </option>
              </select>
            </label>
          </div>
          <div
            v-if="filterOptionsQuery.isError.value && !filterOptions"
            class="alert alert-error"
            role="alert"
          >
            <span>下拉选项暂时无法加载。</span>
            <button class="btn btn-sm" @click="filterOptionsQuery.refetch()">重试</button>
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
          <p><strong>{{ offersQuery.data.value.total.toLocaleString() }}</strong> 条匹配记录</p>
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
          <p class="mt-2 text-sm text-base-content/65">调整筛选条件后再试。</p>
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
