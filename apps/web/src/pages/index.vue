<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from "vue";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { eden, setAuthToken } from "../api/eden";

const email = ref("");
const code = ref("");
const cooldown = ref(0);
const accountEmail = ref<string>();
const errorMessage = ref("");
const successMessage = ref("");
const queryClient = useQueryClient();
const profileFields = [
  ["undergraduateSchool", "本科院校"],
  ["undergraduateSchoolRank", "本科院校层次"],
  ["undergraduateMajor", "本科专业"],
  ["undergraduateGpa", "本科 GPA / 成绩排名"],
  ["graduateSchool", "研究生院校"],
  ["graduateMajor", "研究生专业"],
  ["graduateGpa", "研究生 GPA / 成绩排名"],
  ["toeflTotal", "托福总分"],
  ["greTotal", "GRE 总分"],
  ["targetDegree", "计划申请学位"],
  ["targetMajor", "计划申请专业"],
  ["targetAdmissionYear", "计划入学年份"],
] as const;
type ProfileField = (typeof profileFields)[number][0];
type ProfileForm = Record<ProfileField, string>;
const profileForm = ref<ProfileForm>(
  Object.fromEntries(profileFields.map(([field]) => [field, ""])) as ProfileForm,
);
const applicationForm = ref({
  schoolName: "",
  programName: "",
  degree: "",
  major: "",
  admissionYear: "",
  admissionSemester: "",
});
const editingApplicationId = ref<string>();
const editApplicationForm = ref({
  schoolName: "",
  programName: "",
  degree: "",
  major: "",
  admissionYear: "",
  admissionSemester: "",
});
type ProfileData = Record<string, unknown>;
type ApplicationData = {
  id: string;
  schoolName: string;
  programName: string | null;
  degree: string | null;
  major: string | null;
  admissionYear: string;
  admissionSemester: string | null;
};

const profileQuery = useQuery({
  queryKey: ["student-profile"],
  enabled: computed(() => Boolean(accountEmail.value)),
  queryFn: async (): Promise<ProfileData> => {
    const result = await eden["student-profile"].get();
    if (result.error || !result.data || ("success" in result.data && !result.data.success)) {
      throw new Error("无法读取学生资料");
    }
    return result.data as ProfileData;
  },
});
const applicationsQuery = useQuery({
  queryKey: ["applications"],
  enabled: computed(() => Boolean(accountEmail.value)),
  queryFn: async (): Promise<ApplicationData[]> => {
    const result = await eden["student-profile"].applications.get();
    if (result.error || !result.data || ("success" in result.data && !result.data.success)) {
      throw new Error("无法读取申请列表");
    }
    return result.data as ApplicationData[];
  },
});
watch(
  () => profileQuery.data.value,
  (profile) => {
    if (!profile) return;
    profileForm.value = Object.fromEntries(
      profileFields.map(([field]) => [field, String(profile[field] ?? "")]),
    ) as ProfileForm;
  },
  { immediate: true },
);

function logout() {
  queryClient.removeQueries({ queryKey: ["student-profile"] });
  queryClient.removeQueries({ queryKey: ["applications"] });
  setAuthToken("");
  accountEmail.value = undefined;
  profileForm.value = Object.fromEntries(
    profileFields.map(([field]) => [field, ""]),
  ) as ProfileForm;
}

function startEditing(application: ApplicationData) {
  editingApplicationId.value = application.id;
  editApplicationForm.value = {
    schoolName: application.schoolName,
    programName: application.programName ?? "",
    degree: application.degree ?? "",
    major: application.major ?? "",
    admissionYear: application.admissionYear,
    admissionSemester: application.admissionSemester ?? "",
  };
}

const updateProfile = useMutation({
  mutationFn: async () => {
    const result = await eden["student-profile"].patch(profileForm.value);
    if (result.error || (result.data && "success" in result.data && !result.data.success)) {
      throw new Error("保存失败，请检查填写内容");
    }
    return result.data;
  },
  onSuccess: () => {
    queryClient.invalidateQueries({ queryKey: ["student-profile"] });
    successMessage.value = "学生资料已保存";
    errorMessage.value = "";
  },
  onError: (error) => {
    errorMessage.value = error.message;
    successMessage.value = "";
  },
});

const createApplication = useMutation({
  mutationFn: async () => {
    const result = await eden["student-profile"].applications.post({
      ...applicationForm.value,
      result: null,
    });
    if (result.error) throw new Error("添加申请失败，请检查必填字段");
  },
  onSuccess: () => {
    queryClient.invalidateQueries({ queryKey: ["applications"] });
    applicationForm.value = {
      schoolName: "",
      programName: "",
      degree: "",
      major: "",
      admissionYear: "",
      admissionSemester: "",
    };
  },
});

const removeApplication = useMutation({
  mutationFn: async (applicationId: string) => {
    const result = await eden["student-profile"].applications({ applicationId }).delete();
    if (result.error) throw new Error("删除申请失败");
  },
  onSuccess: () => queryClient.invalidateQueries({ queryKey: ["applications"] }),
});
const updateApplication = useMutation({
  mutationFn: async () => {
    const applicationId = editingApplicationId.value;
    if (!applicationId) throw new Error("请选择要编辑的申请");
    const result = await eden["student-profile"].applications({ applicationId }).patch({
      ...editApplicationForm.value,
    });
    if (result.error) throw new Error("保存申请失败，请检查必填字段");
  },
  onSuccess: () => {
    editingApplicationId.value = undefined;
    queryClient.invalidateQueries({ queryKey: ["applications"] });
  },
});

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
        v-if="!accountEmail"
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

      <section v-else class="w-full space-y-6" aria-label="学生资料">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-2xl font-bold">学生资料</h2>
            <p class="mt-1 text-sm text-base-content/65">{{ accountEmail }}</p>
          </div>
          <button class="btn btn-outline btn-sm" type="button" @click="logout">退出登录</button>
        </div>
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
              <h3 class="card-title">学术背景与留学目标</h3>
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
          <section class="card border border-base-300 bg-base-100">
            <div class="card-body">
              <h3 class="card-title">申请列表</h3>
              <form
                class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
                @submit.prevent="createApplication.mutate()"
              >
                <label class="form-control"
                  ><span class="label-text mb-2">学校 *</span
                  ><input
                    v-model="applicationForm.schoolName"
                    class="input input-bordered"
                    required
                /></label>
                <label class="form-control"
                  ><span class="label-text mb-2">项目名称</span
                  ><input v-model="applicationForm.programName" class="input input-bordered"
                /></label>
                <label class="form-control"
                  ><span class="label-text mb-2">学位</span
                  ><input v-model="applicationForm.degree" class="input input-bordered"
                /></label>
                <label class="form-control"
                  ><span class="label-text mb-2">专业</span
                  ><input v-model="applicationForm.major" class="input input-bordered"
                /></label>
                <label class="form-control"
                  ><span class="label-text mb-2">入学年份 *</span
                  ><input
                    v-model="applicationForm.admissionYear"
                    class="input input-bordered"
                    required
                /></label>
                <label class="form-control"
                  ><span class="label-text mb-2">入学学期</span
                  ><input v-model="applicationForm.admissionSemester" class="input input-bordered"
                /></label>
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
                  class="flex items-center justify-between gap-4 py-3"
                >
                  <form
                    v-if="editingApplicationId === application.id"
                    class="grid w-full gap-3 sm:grid-cols-2 lg:grid-cols-3"
                    @submit.prevent="updateApplication.mutate()"
                  >
                    <label class="form-control"
                      ><span class="label-text mb-2">学校 *</span
                      ><input
                        v-model="editApplicationForm.schoolName"
                        class="input input-bordered"
                        required
                    /></label>
                    <label class="form-control"
                      ><span class="label-text mb-2">项目名称</span
                      ><input
                        v-model="editApplicationForm.programName"
                        class="input input-bordered"
                    /></label>
                    <label class="form-control"
                      ><span class="label-text mb-2">学位</span
                      ><input v-model="editApplicationForm.degree" class="input input-bordered"
                    /></label>
                    <label class="form-control"
                      ><span class="label-text mb-2">专业</span
                      ><input v-model="editApplicationForm.major" class="input input-bordered"
                    /></label>
                    <label class="form-control"
                      ><span class="label-text mb-2">入学年份 *</span
                      ><input
                        v-model="editApplicationForm.admissionYear"
                        class="input input-bordered"
                        required
                    /></label>
                    <label class="form-control"
                      ><span class="label-text mb-2">入学学期</span
                      ><input
                        v-model="editApplicationForm.admissionSemester"
                        class="input input-bordered"
                    /></label>
                    <div class="flex gap-2">
                      <button
                        class="btn btn-primary btn-sm"
                        :disabled="updateApplication.isPending.value"
                      >
                        保存</button
                      ><button
                        class="btn btn-ghost btn-sm"
                        type="button"
                        @click="editingApplicationId = undefined"
                      >
                        取消
                      </button>
                    </div>
                  </form>
                  <template v-else>
                    <div>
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
      </section>
    </section>
  </main>
</template>
