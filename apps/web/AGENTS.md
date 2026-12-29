## 前端约定

- 页面路由定义在 `src/pages/`。Vue Router 根据页面文件生成 `src/typed-router.d.ts`，通过修改页面文件更新路由类型。
- 调用后端 API 时复用 `src/api/eden.ts` 的 Eden 客户端。使用 TanStack Vue Query 管理请求缓存、加载和错误状态。
- 新增或修改 UI 时使用现有的 Tailwind CSS 和 daisyUI。使用 daisyUI 组件或主题时，参考仓库根目录的 `.agents/skills/daisyui/SKILL.md`。
