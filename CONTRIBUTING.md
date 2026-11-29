# CONTRIBUTION

## 贡献流程

我们采用 **Issue** 的开发责任明确的贡献方式
如果您希望贡献, 请打开项目的 Issue 并挑选您适合的任务(根据个人的时间精力以及能力来选择)
在 Issue 的下方评论, 如果管理员觉得这个任务适合你来做, 就会将任务指派给您

- 打开Issue 并寻找适合您的任务
- 在 Issue 下评论，如果可以的话，给出具体需要的开发时间(或者资源)
- 如果管理员觉得你能够胜任这个 Issue, 会将这个 内容指派给你
- 之后您便可以进行开发

**如果您自己做了不在Issue当中的任务,我们大概率不会合并您的代码,应为不在Issue当中的任务我们已经有成员在推进**

如果您不是组织内的成员, 请您 fork 仓库进行开发, 之后提出PR

## PR 规范

提交 PR 的时候, 必须关联某个 Issue 并说明新增的代码内容

并按照如下的规范提出 PR

- 如果是后端的代码, 说明**附上API的调用方式**, 以及**运行方式** (如果按照开发文档开发的直接粘贴即可)
- 如果是前端的代码, 需要**截图修改之后的区域** (如果修改的地方很多不方便截图, 可以直接通知管理员)
- 如果是**文档则不需要附加**, 管理员会直接查看修改的文件内容

我们在确认您的代码有效且合理之后， 会尽快将您的代码合并

---

## 项目介绍

`guide-zzyz-web` 是一个基于 React 的前端项目，面向 zzyz 的学生提供学习、大学与生活方面的信息和建议。项目通过标签化的文档收录与呈现内容，页面内容主要由静态 Markdown 文档驱动。

### 一、 技术栈与开发命令

- **构建工具**: Vite 6(插件: @vitejs/plugin-react-swc)
- **前端框架**: React 19 + react-router v7
- **样式方案**: Tailwind CSS v4 + shadcn/ui(基于 Radix UI 的通用组件，位于 `src/components/ui/`)
- **其他主要依赖**: motion(动画)、react-markdown(Markdown 渲染)、lucide-react(图标)
- **内容后端**: Go 标准库 HTTP API，Phase One 内容与管理员数据以 JSON 文件持久化
- **常用命令**: `npm run dev` 本地开发(默认端口 3000)、`npm run dev:backend` 启动 Go API(默认端口 8080)、`npm run build` 打包到 `build/`

### Phase One 后端配置与运行

后端在 `zzyz-web-backend-golang/`，不依赖 PostgreSQL 或第三方 Go 包。首次启动会从 `public/posts/posts.json` 和对应 Markdown 文件导入已有文章；之后的数据（文章、标签、阅读量、管理员账号）保存在 `zzyz-web-backend-golang/data/state.json`。该运行时目录已加入 `.gitignore`。

从仓库根目录运行 `npm run dev`，即可同时启动前端和 Go 后端。该命令会在本地生成开发用密钥，并在终端显示首次管理员初始化密钥。访问 `http://localhost:3000` 浏览网站，访问 `http://localhost:3000/admin` 初始化管理员或登录。按 `Ctrl+C` 可同时停止前后端。

只运行前端时使用 `npm run dev:web`。单独运行后端时，`ADMIN_JWT_SECRET` 必须至少 32 个字符；首次初始化管理员需要 `ADMIN_REGISTRATION_KEY`。Vite 会将 `/api` 代理到 `http://localhost:8080`。**不要将密钥提交到仓库或发给外部人员。**

可通过 `GET /api/health` 检查服务。主要接口如下：

| 方法 | 路径 | 权限 | 用途 |
| --- | --- | --- | --- |
| `GET` | `/api/posts` | 公开 | 获取文章列表；可使用 `?tag=学习经验` 筛选 |
| `GET` | `/api/posts/{slug}` | 公开 | 获取文章详情 |
| `POST` | `/api/posts/{slug}/views` | 公开 | 记录一次阅读 |
| `GET` | `/api/admin/setup` | 公开 | 查询是否允许初始化第一个管理员 |
| `POST` | `/api/admin/register` | 初始化密钥或管理员 token | 注册第一个或后续内部管理员 |
| `POST` | `/api/admin/login` | 公开 | 管理员登录并取得 Bearer token |
| `GET` / `POST` | `/api/admin/posts` | 管理员 token | 列出文章 / 发布文章 |
| `GET` / `PUT` | `/api/admin/posts/{slug}` | 管理员 token | 读取文章 / 更新文章 |

文章发布和更新请求使用 JSON，字段为 `slug`、`title`、`excerpt`、`tags`（字符串数组）和 `content`（Markdown 正文）。管理界面支持选择 `.md` 文件导入或直接编辑正文。新文章 slug 仅允许小写英文字母、数字和单连字符；文章需至少有一个标签。

管理员 token 通过 `Authorization: Bearer <token>` 传入，12 小时后过期；管理员密码需 12–128 个字符，使用 PBKDF2-HMAC-SHA256 哈希后存储。当前存储适用于 MVP 单实例部署；多实例部署、HTTPS 和更完整的安全加固属于后续阶段。

### 二、 根目录结构

- **`src/`** — 前端源码。页面、组件、路由、状态管理与工具函数均在此目录。
- **`public/`** — 静态资源目录，构建时原样拷贝。存放帖子 Markdown、评论 JSON 与字体文件。
- **`server/`** — 历史 Express + PostgreSQL 后端参考代码；Phase One 不使用。
- **`zzyz-web-backend-golang/`** — Phase One 使用的 Go 内容后端、API 测试及运行时数据目录。
- **`docs/`** — 项目文档：`CONTRIBUTION.md`(本文件)、`HELP.md`、`PLAN.md`、`TODO.md` 以及 `utils/` 下的辅助说明。
- **`local/`** — 本地文档与提案 也可以放自己的测试代码(已被 `.gitignore` 忽略，不参与版本控制)。
- **`pending/`** — 待处理的文档(如 `design.md`)。
- **根目录配置文件**:
  - `package.json` (依赖与脚本)
  - `vite.config.ts`(构建与开发服务器配置)
  - `tsconfig.json` / `tsconfig.node.json`(TypeScript 配置)
  - `index.html`(HTML 入口)
  - `.gitignore` (git 忽略的内容)
  - `README.md`(项目说明)。
- **自动生成内容**: `node_modules/`(依赖)、`package-lock.json`(依赖锁文件)、`build/`(打包产物)。

### 三、 `src/` 源码结构

**入口与路由**

- `src/main.tsx` — 应用入口，将 `App` 挂载到 `#root`。
- `src/app/App.tsx` — 应用根组件与路由 Provider。
- `src/app/Root.tsx` — 全局布局(导航栏 + 页面出口 + 页脚)。
- `src/app/routes.ts` — 路由配置：`/`(首页)、`/join-us`(加入我们)、`/community`(指南列表与详情 `/community/:slug`)、`/admin`(未公开的内部管理页)。

**页面(`src/pages/`)**

- `Home.tsx` — 首页。
- `Community.tsx` — 指南内容列表布局。
- `Admin.tsx` — 管理员登录、初始化、文章发布与编辑页面。
- `Submit.tsx`、`Profile.tsx` — 历史页面文件；Phase One 不通过公开路由提供。
- `JoinUs.tsx` — 加入我们页。

**社区模块(`src/community/`)**

- `posts/PostList.tsx` — 从 Go API 读取文章列表并按标签筛选。
- `posts/PostDetail.tsx` — 从 Go API 读取文章详情并渲染 Markdown。
- `comments/CommentBox.tsx` — 历史评论组件；Phase One 只读页面不挂载评论功能。

**通用组件(`src/components/`)**

- `Navbar.tsx`、`Footer.tsx` — 全局导航栏与页脚。
- `AuthModal.tsx` — 历史普通用户登录/注册组件；Phase One 不接入全局布局。
- `ui/` — shadcn/ui 生成的通用 UI 组件(Button、Dialog、Card 等)，不含业务逻辑。

**状态、数据与类型**

- `lib/contentApi.ts` — 前端内容 API 客户端，包含公开读取、标签查询、阅读量和管理员接口。
- `pages/Admin.tsx` — 通过 sessionStorage 暂存管理员 token；普通用户登录/注册不属于 Phase One。
- `context/AuthContext.tsx`、`lib/api.ts`、`lib/storage.ts`、`types/auth.ts` — 旧用户认证/投稿实现保留在仓库中，但不由 Phase One 路由启用。

**资源与样式**

- `assets/` — 图片资源，按用途组织(`home/`、`nav/`、`team/`)。
- `index.css` / `styles/globals.css` — 全局样式与字体声明。

### 四、 `public/` 静态资源

- `posts/` — 帖子内容：`posts.json` 为帖子列表索引，`post1.md` ~ `post5.md` 为 Markdown 正文(带 YAML front matter)。
- `comments/` — 评论数据(JSON 文件，由本地评论服务读写)。
- `fonts/` — 字体文件(如 `PianPian.otf`)。

### 五、 内容与数据流向

- 首次启动时，Go 后端将 `public/posts/` 中的旧帖子导入 `DATA_DIR/state.json`；前端之后通过 Go API 获取文章列表和详情。
- 管理员发布/编辑内容、文章标签及阅读量保存在后端 JSON 状态文件中。
- 用户端只读显示文章；普通用户认证、投稿和评论功能不属于 Phase One。
- Go 后端 API 有对应的 `go test ./...` 测试；Vite 开发服务器配置了 `/api` 代理。
