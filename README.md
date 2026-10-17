# Guide-zzyz

Guide-zzyz（求学指南）是由 zzyz 毕业生发起的校园信息共享项目，为在校生提供学习、升学、大学生活和成长经验等内容。

## 当前功能

- 标签化资料浏览与文件投稿。
- 邮箱验证码注册，并通过“入学年份—段长姓名”核验注册者身份。
- 论坛发帖、图片、回复、点赞、收藏、举报和删除。
- 发帖和回复可选择实名或匿名；匿名身份在同一帖子中保持一致、在不同帖子中不同。
- 站内回复提醒、处理结果通知和管理员公告。
- 个人资料、个人帖子、收藏、获赞统计及联系管理员。
- 管理员用户管理、段长规则、论坛审核、举报处理、投稿审核、公告和审计日志。
- 投稿文件私有存储，管理员收到站内通知；配置邮件服务后同时发送邮件提醒。

## 技术栈与环境要求

- Node.js 20 或更高版本
- npm
- PostgreSQL 14 或更高版本（推荐 PostgreSQL 16）

前端使用 React、TypeScript、Vite 和 Tailwind CSS；后端使用 Express 和 PostgreSQL。

## 本地启动

### 1. 安装依赖

```bash
npm install
```

### 2. 创建 PostgreSQL 数据库

程序可以自动创建和升级数据表，但不会自动创建名为 `guide_zzyz` 的数据库。请先确认 PostgreSQL 服务正在运行，然后选择下面一种方式创建数据库。

使用 pgAdmin：

1. 连接本机 PostgreSQL 服务器。
2. 右键 `Databases`，选择 `Create` → `Database`。
3. 将数据库名称设为 `guide_zzyz`，所有者选择用于本项目连接的用户（通常是 `postgres`）。
4. 保存即可；无需手动执行 `server/schema.sql`。

或者使用 `psql`：

```bash
psql -U postgres -c "CREATE DATABASE guide_zzyz WITH ENCODING 'UTF8';"
```

如果数据库已经存在，不要重复创建，直接进行下一步。

### 3. 配置环境变量

在 PowerShell 中复制示例文件：

```powershell
Copy-Item .env.example .env
```

至少填写以下内容：

```dotenv
PORT=4000
PG_HOST=localhost
PG_PORT=5432
PG_DATABASE=guide_zzyz
PG_USER=postgres
PG_PASSWORD=你的PostgreSQL密码

JWT_SECRET=第一段独立的长随机字符串
VERIFICATION_SECRET=第二段独立的长随机字符串
```

两个密钥必须不同。可以在终端分别执行两次下面的命令生成随机值：

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

- `JWT_SECRET`：用于签发和校验登录令牌。修改后，已有登录状态会失效。
- `VERIFICATION_SECRET`：用于保护邮箱验证码、注册核验票据和段长姓名摘要。修改后，未完成的验证码和核验票据会失效；已经保存的段长规则也需要重新录入。
- `.env` 已加入 `.gitignore`，不要把它提交到 Git，也不要把真实密码或密钥写入 `.env.example`。

完整配置项如下：

| 配置项 | 是否必填 | 说明 |
| --- | --- | --- |
| `PORT` | 否 | 后端端口，默认 `4000` |
| `PG_HOST` | 是 | PostgreSQL 地址，本机通常为 `localhost` |
| `PG_PORT` | 是 | PostgreSQL 端口，默认 `5432` |
| `PG_DATABASE` | 是 | 数据库名称，默认 `guide_zzyz` |
| `PG_USER` | 是 | 数据库用户 |
| `PG_PASSWORD` | 是 | 数据库用户密码 |
| `JWT_SECRET` | 生产环境必填 | 登录令牌密钥 |
| `VERIFICATION_SECRET` | 生产环境必填 | 验证码和身份核验密钥 |
| `RESEND_API_KEY` | 生产环境必填 | Resend 邮件服务 API Key |
| `EMAIL_FROM` | 生产环境必填 | 已在邮件服务中验证的发件地址 |
| `APP_BASE_URL` | 否 | 邮件内链接的网站地址，默认 `http://localhost:3000` |
| `SUBMISSION_UPLOAD_DIR` | 否 | 投稿文件私有目录，默认 `local/submissions` |
| `SUBMISSION_MAX_SIZE_MB` | 否 | 单个投稿文件上限，默认 `50` MB |
| `ADMIN_*` | 仅初始化管理员时 | 首个管理员的账号信息 |
| `FORUM_IMPORT_AUTHOR_EMAIL` | 仅迁移旧论坛时 | 旧帖子归属的现有账号邮箱 |

### 4. 初始化数据库结构

```bash
npm run db:init
```

看到下面两条信息表示数据库连接和建表成功：

```text
✓ PostgreSQL 连接成功
PostgreSQL 数据库结构初始化完成
```

该命令是幂等的，可以在结构更新后再次执行，不会清空已有数据。后端启动时也会自动执行同一套结构升级。

可以用下面的命令检查已经创建的表：

```bash
psql -U postgres -d guide_zzyz -c "\dt"
```

### 5. 创建首个管理员

在 `.env` 中临时填写：

```dotenv
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=至少12位的管理员密码
ADMIN_NICKNAME=管理员昵称
ADMIN_REAL_NAME=管理员真实姓名
```

然后执行：

```bash
npm run admin:bootstrap
```

该脚本会创建管理员；如果邮箱对应的账号已经存在，则会把该账号提升为管理员。完成后可以从 `.env` 删除 `ADMIN_PASSWORD` 等 `ADMIN_*` 配置，日常启动不需要它们。

如果不希望把管理员密码写入 `.env`，也可以只在当前 PowerShell 会话中临时设置：

```powershell
$env:ADMIN_EMAIL="admin@example.com"
$env:ADMIN_PASSWORD="至少12位的管理员密码"
$env:ADMIN_NICKNAME="管理员昵称"
$env:ADMIN_REAL_NAME="管理员真实姓名"
npm run admin:bootstrap
```

关闭该终端后，这些临时环境变量不会保留。

### 6. 配置注册身份规则

登录管理员账号，进入管理后台的“段长规则”，为每个允许注册的入学年份添加对应段长姓名，也可以按下面的格式批量导入：

```text
2023, 张老师
2024, 李老师
```

段长姓名只以不可逆摘要保存在数据库中，后台不会回显原姓名。用户只有同时通过邮箱验证码和对应年份的段长姓名核验才能注册。

### 7. 启动后端和前端

终端一：

```bash
npm run server:dev
```

终端二：

```bash
npm run dev
```

默认地址：

- 前端：`http://localhost:3000`
- 后端：`http://localhost:4000`
- 健康检查：`http://localhost:4000/api/health`

Vite 会把前端的 `/api` 请求代理到后端。

## 邮件服务

本地开发可以暂时不配置邮件服务。注册或重置密码时，验证码会打印在运行后端的终端中；投稿审核邮件也会打印在终端中。站内通知仍会正常创建。

要实际发送邮件，需要在 `.env` 中配置：

```dotenv
RESEND_API_KEY=你的Resend_API_Key
EMAIL_FROM=Guide ZZYZ <已验证的发件邮箱>
APP_BASE_URL=http://localhost:3000
```

生产环境会强制检查 `JWT_SECRET`、`VERIFICATION_SECRET`、`RESEND_API_KEY` 和 `EMAIL_FROM`，缺少其中任意一项时后端会拒绝启动。

## 投稿文件存储

投稿支持 `.zip`、`.rar`、`.7z`、`.tar` 和 `.gz`，默认单文件最大 50 MB。文件保存在 `SUBMISSION_UPLOAD_DIR` 指定的私有目录中，不会放入前端公共资源目录。

默认的 `local/` 已加入 `.gitignore`。部署或迁移服务器时，需要单独备份该目录以及 PostgreSQL 数据库；只备份数据库无法恢复投稿文件本体。

## 迁移旧论坛帖子

如果需要将 `public/posts/*.md` 中的旧帖子导入数据库，先在 `.env` 指定一个已经存在的用户或管理员邮箱：

```dotenv
FORUM_IMPORT_AUTHOR_EMAIL=owner@example.com
```

然后执行：

```bash
npm run forum:migrate-static
```

迁移脚本可以重复执行，不会重复导入同一来源的帖子。旧评论 JSON 没有可靠的用户身份，因此不会自动迁移。

## 常用命令

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | 启动前端开发服务器 |
| `npm run server:dev` | 启动后端开发服务器并监听改动 |
| `npm run db:init` | 初始化或升级数据库结构 |
| `npm run admin:bootstrap` | 创建首个管理员或提升已有账号 |
| `npm run forum:migrate-static` | 导入旧 Markdown 论坛帖子 |
| `npm run server:check` | 检查后端 TypeScript 类型 |
| `npm run build` | 构建前端生产文件 |

## 数据库常见问题

- `password authentication failed`：检查 `PG_USER` 和 `PG_PASSWORD` 是否与 PostgreSQL 中的账号一致。
- `ECONNREFUSED`：确认 PostgreSQL 服务已启动，并检查 `PG_HOST` 和 `PG_PORT`。
- `database "guide_zzyz" does not exist`：先通过 pgAdmin 或 `psql` 创建数据库。
- `Set ADMIN_EMAIL...`：说明运行管理员脚本时缺少 `ADMIN_EMAIL`、`ADMIN_PASSWORD`、`ADMIN_NICKNAME` 或 `ADMIN_REAL_NAME`，或者密码不足 12 位。
- 前端请求返回网络错误：确认后端运行在 `4000` 端口，并访问健康检查接口确认服务状态。

## 项目文档

- [阶段计划](docs/PLAN.md)
- [待办事项](docs/TODO.md)
- [帮助手册](docs/HELP.md)
- [功能修改记录](docs/CHANGELOG_FYM.md)
