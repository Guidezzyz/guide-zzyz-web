
# 求学指南酱（Guide-zzyz）

求学指南酱由 zzyz 的毕业生发起，希望通过真实、温和、实用的学习经验、升学建议和大学生活分享，帮助正在求学路上的学生减少迷茫。

## 当前功能（Phase One）

### 面向访客

- 浏览首页、项目介绍、团队介绍和联系方式。
- 在「指南内容」中查看文章列表、摘要、标签和阅读量。
- 按标签筛选文章，并阅读 Markdown 正文。
- 查看「加入我们」页面了解团队部门和招募信息。
- 访客端为只读模式：不提供普通用户注册、登录、公开投稿、评论或点赞。

### 面向内部管理员

- 通过未列入公开导航的 `/admin` 页面初始化管理员账号或登录。
- 第一个管理员必须提供服务端配置的初始化密钥；已登录管理员可创建其他内部管理员。
- 发布新文章：填写标题、slug、标签和摘要，并粘贴 Markdown 或选择 `.md` 文件导入。
- 编辑已有文章的标题、摘要、标签和正文。
- 管理 API 使用管理员 Bearer token；密码以 PBKDF2-HMAC-SHA256 哈希后保存。

## 技术结构

- **前端**：React 19、TypeScript、React Router、Vite、Tailwind CSS。
- **后端**：Go 标准库 HTTP API，代码位于 [`zzyz-web-backend-golang/`](./zzyz-web-backend-golang/)。
- **持久化**：文章、标签、阅读量和管理员账号存放在后端 JSON 状态文件中；不依赖 PostgreSQL。
- **初始内容**：首次启动后端时，从 `public/posts/posts.json` 和对应的 Markdown 文件导入文章。
- **开发代理**：Vite 将 `/api` 请求转发到 Go API。

主要目录：

```text
src/
├── app/                 # 应用入口、全局布局和路由
├── community/posts/     # 只读文章列表与详情
├── components/          # 导航栏、页脚和通用组件
├── lib/contentApi.ts    # 前端内容 API 客户端
└── pages/               # 首页、指南内容、团队介绍和管理员页面
public/posts/            # 首次启动导入的 Markdown 文章
zzyz-web-backend-golang/ # Go API、测试和本地数据目录
docs/                    # 阶段计划、功能树和协作说明
server/                  # 历史 Express 后端参考代码；Phase One 不使用
```

## 本地运行

需要 Node.js、npm 和已安装且可从终端调用的 Go。**不需要重新安装 Go**；例如本项目开发环境中的 Go 位于 `E:\Program Files\Go\bin\go.exe`。可用 `go version` 确认当前终端能找到它。

如尚未安装前端依赖，先在仓库根目录运行：

```powershell
npm install
```

### 本地启动

在仓库根目录运行一个命令即可同时启动前端和 Go 后端：

```powershell
npm run dev
```

打开 `http://localhost:3000` 浏览网站。内部管理员可直接访问 `http://localhost:3000/admin`；该入口不会显示在公开导航中。终端会显示首次创建管理员需要的初始化密钥。开发密钥只在本次运行中生成，不会写入仓库；初始化完成后，首次注册入口会自动关闭。按 `Ctrl+C` 可同时停止前后端。

如果只需要启动前端，可运行 `npm run dev:web`。如需单独启动 Go 后端，则必须先设置至少 32 个字符的 `ADMIN_JWT_SECRET`，并按需设置 `ADMIN_REGISTRATION_KEY` 和 `ALLOWED_ORIGINS`，再运行 `npm run dev:backend`。

后端默认监听 `http://localhost:8080`；健康检查地址为 `http://localhost:8080/api/health`。

`npm run dev:backend` 会进入 `zzyz-web-backend-golang/` 并使用现有 Go 工具链运行 `go run .`，不会安装 Go。后端数据默认写入 `zzyz-web-backend-golang/data/state.json`，该运行目录已被 Git 忽略。首次初始化后，状态文件成为内容数据源；备份或迁移时请一并处理该文件。

## 主要 API

| 方法 | 路径 | 权限 | 用途 |
| --- | --- | --- | --- |
| `GET` | `/api/health` | 公开 | 健康检查 |
| `GET` | `/api/posts?tag=标签` | 公开 | 获取文章列表，可按标签筛选 |
| `GET` | `/api/posts/{slug}` | 公开 | 获取文章详情 |
| `POST` | `/api/posts/{slug}/views` | 公开 | 记录文章阅读量 |
| `GET` | `/api/admin/setup` | 公开 | 查询是否可以初始化首个管理员 |
| `POST` | `/api/admin/register` | 初始化密钥或管理员 token | 注册内部管理员 |
| `POST` | `/api/admin/login` | 公开 | 管理员登录并取得 token |
| `GET` / `POST` | `/api/admin/posts` | 管理员 token | 列出文章 / 发布文章 |
| `GET` / `PUT` | `/api/admin/posts/{slug}` | 管理员 token | 读取文章 / 更新文章 |

文章发布请求包含 `slug`、`title`、`excerpt`、`tags`（字符串数组）和 `content`（Markdown 正文）。slug 只允许小写英文字母、数字和连字符；每篇文章需要至少一个标签。管理员 token 通过 `Authorization: Bearer <token>` 传入，12 小时后过期。

## 开发与项目文档

```powershell
Set-Location .\zzyz-web-backend-golang
go test ./...
go vet ./...
Set-Location ..
npm run build
```

- [贡献指南与后端运行说明](./CONTRIBUTING.md)
- [Phase One / Phase Two 计划](./docs/PLAN.md)
- [功能树与实现状态](./docs/FEATURE_TREE.md)
- [待办事项](./docs/TODO.md)
- [帮助手册](./docs/HELP.md)

HTTPS、普通用户账号、点赞和评论属于后续阶段；当前 Go JSON 文件存储适用于 MVP 单实例运行，生产部署前仍需配置 HTTPS、可信来源和可靠备份。
