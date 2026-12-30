<script setup lang="ts">
import { ref, watch } from "vue"
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query"
import { useRouter } from "vue-router"
import { eden, getAccountEmail, hasAuthToken, setAuthToken } from "../api/eden"
import { emptyProfileForm, profileFields, toProfileUpdate, type ProfileForm } from "../profile-form"
import AccountMenu from "../components/AccountMenu.vue"

const router = useRouter()
const accountEmail = ref(getAccountEmail() ?? "")
const isAuthenticated = hasAuthToken() && Boolean(accountEmail.value)
const queryClient = useQueryClient()
const errorMessage = ref("")
const successMessage = ref("")
const profileForm = ref<ProfileForm>(emptyProfileForm())
const applicationForm = ref({
  schoolName: "",
  programName: "",
  degree: "",
  major: "",
  admissionYear: "",
  admissionSemester: "",
})
const editingApplicationId = ref<string>()
const editApplicationForm = ref({ ...applicationForm.value })

type ProfileData = Record<string, unknown>
type ApplicationData = {
  id: string
  schoolName: string
  programName: string | null
  degree: string | null
  major: string | null
  admissionYear: string
  admissionSemester: string | null
}

const profileQuery = useQuery({
  queryKey: ["student-profile"],
  enabled: isAuthenticated,
  queryFn: async (): Promise<ProfileData> => {
    const result = await eden["student-profile"].get()
    if (result.error || !result.data || ("success" in result.data && !result.data.success)) {
      throw new Error("无法读取学生资料")
    }
    return result.data as ProfileData
  },
})
const applicationsQuery = useQuery({
  queryKey: ["applications"],
  enabled: isAuthenticated,
  queryFn: async (): Promise<ApplicationData[]> => {
    const result = await eden["student-profile"].applications.get()
    if (result.error || !result.data || ("success" in result.data && !result.data.success)) {
      throw new Error("无法读取申请列表")
    }
    return result.data as ApplicationData[]
  },
})
watch(
  () => profileQuery.data.value,
  (profile) => {
    if (!profile) return
    profileForm.value = Object.fromEntries(
      profileFields.map(([field]) => [field, String(profile[field] ?? "")]),
    ) as ProfileForm
  },
  { immediate: true },
)

function logout() {
  queryClient.removeQueries({ queryKey: ["student-profile"] })
  queryClient.removeQueries({ queryKey: ["applications"] })
  setAuthToken("")
  void router.replace("/")
}

if (!isAuthenticated) void router.replace("/")

function startEditing(application: ApplicationData) {
  editingApplicationId.value = application.id
  editApplicationForm.value = {
    schoolName: application.schoolName,
    programName: application.programName ?? "",
    degree: application.degree ?? "",
    major: application.major ?? "",
    admissionYear: application.admissionYear,
    admissionSemester: application.admissionSemester ?? "",
  }
}

const updateProfile = useMutation({
  mutationFn: async () => {
    const result = await eden["student-profile"].patch(toProfileUpdate(profileForm.value))
    if (result.error || (result.data && "success" in result.data && !result.data.success)) {
      throw new Error("保存失败，请检查填写内容")
    }
    return result.data
  },
  onSuccess: () => {
    queryClient.invalidateQueries({ queryKey: ["student-profile"] })
    successMessage.value = "学生资料已保存"
    errorMessage.value = ""
  },
  onError: (error) => {
    errorMessage.value = error.message
    successMessage.value = ""
  },
})

const createApplication = useMutation({
  mutationFn: async () => {
    const result = await eden["student-profile"].applications.post({
      ...applicationForm.value,
      result: null,
    })
    if (result.error) throw new Error("添加申请失败，请检查必填字段")
  },
  onSuccess: () => {
    queryClient.invalidateQueries({ queryKey: ["applications"] })
    applicationForm.value = {
      schoolName: "",
      programName: "",
      degree: "",
      major: "",
      admissionYear: "",
      admissionSemester: "",
    }
  },
})
const removeApplication = useMutation({
  mutationFn: async (applicationId: string) => {
    const result = await eden["student-profile"].applications({ applicationId }).delete()
    if (result.error) throw new Error("删除申请失败")
  },
  onSuccess: () => queryClient.invalidateQueries({ queryKey: ["applications"] }),
})
const updateApplication = useMutation({
  mutationFn: async () => {
    const applicationId = editingApplicationId.value
    if (!applicationId) throw new Error("请选择要编辑的申请")
    const result = await eden["student-profile"].applications({ applicationId }).patch({
      ...editApplicationForm.value,
    })
    if (result.error) throw new Error("保存申请失败，请检查必填字段")
  },
  onSuccess: () => {
    editingApplicationId.value = undefined
    queryClient.invalidateQueries({ queryKey: ["applications"] })
  },
})
</script>

<template>
  <section
    v-if="isAuthenticated"
    class="min-h-screen px-4 py-8 sm:px-6 sm:py-12"
    aria-label="学生资料"
  >
    <div class="mx-auto max-w-5xl space-y-6">
      <header class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p class="text-sm font-semibold tracking-[0.12em] text-primary">OFFER LENS</p>
          <h1 class="mt-2 text-3xl font-bold">学生资料</h1>
          <p class="mt-1 text-sm text-base-content/65">{{ accountEmail }}</p>
        </div>
        <AccountMenu @logout="logout" />
      </header>

      <div
        v-if="profileQuery.isPending.value || applicationsQuery.isPending.value"
        class="loading loading-spinner loading-md"
        aria-label="加载中"
      ></div>
      <div
        v-else-if="profileQuery.isError.value || applicationsQuery.isError.value"
        class="alert alert-error"
        role="alert"
      >
        资料加载失败，请刷新后重试。
      </div>
      <template v-else>
        <form
          class="card border border-base-300 bg-base-100"
          @submit.prevent="updateProfile.mutate()"
        >
          <div class="card-body">
            <h2 class="card-title">学术背景与留学目标</h2>
            <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label v-for="[field, label] in profileFields" :key="field" class="form-control">
                <span class="label-text mb-2">{{ label }}</span>
                <input
                  v-model="profileForm[field]"
                  class="input input-bordered"
                  placeholder="可留空"
                />
              </label>
            </div>
            <div v-if="errorMessage" class="alert alert-error py-2 text-sm" role="alert">
              {{ errorMessage }}
            </div>
            <div v-if="successMessage" class="alert alert-success py-2 text-sm" role="status">
              {{ successMessage }}
            </div>
            <button
              class="btn btn-primary mt-2 self-start"
              :disabled="updateProfile.isPending.value"
            >
              保存资料
            </button>
          </div>
        </form>

        <section
          class="card border border-base-300 bg-base-100"
          aria-labelledby="applications-title"
        >
          <div class="card-body">
            <h2 id="applications-title" class="card-title">申请列表</h2>
            <form
              class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
              @submit.prevent="createApplication.mutate()"
            >
              <label class="form-control">
                <span class="label-text mb-2">学校 *</span>
                <input v-model="applicationForm.schoolName" class="input input-bordered" required />
              </label>
              <label class="form-control">
                <span class="label-text mb-2">项目名称</span>
                <input v-model="applicationForm.programName" class="input input-bordered" />
              </label>
              <label class="form-control">
                <span class="label-text mb-2">学位</span>
                <input v-model="applicationForm.degree" class="input input-bordered" />
              </label>
              <label class="form-control">
                <span class="label-text mb-2">专业</span>
                <input v-model="applicationForm.major" class="input input-bordered" />
              </label>
              <label class="form-control">
                <span class="label-text mb-2">入学年份 *</span>
                <input
                  v-model="applicationForm.admissionYear"
                  class="input input-bordered"
                  required
                />
              </label>
              <label class="form-control">
                <span class="label-text mb-2">入学学期</span>
                <input v-model="applicationForm.admissionSemester" class="input input-bordered" />
              </label>
              <button
                class="btn btn-secondary self-end"
                :disabled="createApplication.isPending.value"
              >
                添加申请
              </button>
            </form>

            <ul v-if="applicationsQuery.data.value?.length" class="divide-y divide-base-300">
              <li
                v-for="application in applicationsQuery.data.value"
                :key="application.id"
                class="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <form
                  v-if="editingApplicationId === application.id"
                  class="grid w-full gap-3 sm:grid-cols-2 lg:grid-cols-3"
                  @submit.prevent="updateApplication.mutate()"
                >
                  <label class="form-control">
                    <span class="label-text mb-2">学校 *</span>
                    <input
                      v-model="editApplicationForm.schoolName"
                      class="input input-bordered"
                      required
                    />
                  </label>
                  <label class="form-control">
                    <span class="label-text mb-2">项目名称</span>
                    <input v-model="editApplicationForm.programName" class="input input-bordered" />
                  </label>
                  <label class="form-control">
                    <span class="label-text mb-2">学位</span>
                    <input v-model="editApplicationForm.degree" class="input input-bordered" />
                  </label>
                  <label class="form-control">
                    <span class="label-text mb-2">专业</span>
                    <input v-model="editApplicationForm.major" class="input input-bordered" />
                  </label>
                  <label class="form-control">
                    <span class="label-text mb-2">入学年份 *</span>
                    <input
                      v-model="editApplicationForm.admissionYear"
                      class="input input-bordered"
                      required
                    />
                  </label>
                  <label class="form-control">
                    <span class="label-text mb-2">入学学期</span>
                    <input
                      v-model="editApplicationForm.admissionSemester"
                      class="input input-bordered"
                    />
                  </label>
                  <div class="flex gap-2">
                    <button
                      class="btn btn-primary btn-sm"
                      :disabled="updateApplication.isPending.value"
                    >
                      保存
                    </button>
                    <button
                      class="btn btn-ghost btn-sm"
                      type="button"
                      @click="editingApplicationId = undefined"
                    >
                      取消
                    </button>
                  </div>
                </form>
                <template v-else>
                  <div class="min-w-0">
                    <p class="font-semibold">
                      {{ application.schoolName }}
                      <span v-if="application.programName">· {{ application.programName }}</span>
                    </p>
                    <p class="text-sm text-base-content/65">
                      {{ application.degree || "学位未填" }} ·
                      {{ application.major || "专业未填" }} · {{ application.admissionYear }}
                      {{ application.admissionSemester || "" }}
                    </p>
                  </div>
                  <div class="flex shrink-0 gap-2">
                    <button
                      class="btn btn-ghost btn-sm"
                      type="button"
                      @click="startEditing(application)"
                    >
                      编辑
                    </button>
                    <button
                      class="btn btn-ghost btn-sm text-error"
                      type="button"
                      @click="removeApplication.mutate(application.id)"
                    >
                      删除
                    </button>
                  </div>
                </template>
              </li>
            </ul>
            <p v-else class="text-sm text-base-content/65">还没有添加申请。</p>
          </div>
        </section>
      </template>
    </div>
  </section>
</template>
