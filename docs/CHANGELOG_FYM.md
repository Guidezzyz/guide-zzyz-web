# feature/fym 修改记录

## 2026-10-16：用户注册与身份核验

### 新增功能

- 普通用户与管理员角色。
- 邮箱验证码与一次性注册凭证。
- 按高中入学年份和段长姓名核验注册资格。
- 管理员初始化、管理员创建、段长规则维护和审计日志。
- 两阶段注册界面。

### 修改文件

- `.env.example`
- `.gitignore`
- `README.md`
- `package.json`
- `package-lock.json`
- `server/index.ts`
- `server/middleware/auth.ts`
- `server/routes/admin.ts`
- `server/routes/auth.ts`
- `server/schema.sql`
- `server/scripts/bootstrap-admin.ts`
- `server/security/verification.ts`
- `server/services/email.ts`
- `src/components/AuthModal.tsx`
- `src/lib/api.ts`
- `src/types/auth.ts`
- `vite.config.ts`

## 2026-10-16：数据库论坛、永久编号与楼层匿名身份

### 新增功能

- 数据库存储论坛帖子和回复。
- 从 `00000000` 开始且删除后不复用的八位帖子编号。
- 每篇帖子独立、删除后不复用的回复楼层。
- 同帖同用户固定、跨帖不同的匿名身份。
- 帖子和回复软删除、恢复及管理员实名审核。
- 发帖、搜索、分页、编辑、删除、回复和嵌套回复。
- 管理员论坛页面和旧 Markdown 帖子迁移脚本。

### 修改文件

- `.env.example`
- `README.md`
- `package.json`
- `server/index.ts`
- `server/middleware/auth.ts`
- `server/routes/admin.ts`
- `server/routes/forum.ts`
- `server/schema.sql`
- `server/scripts/migrate-static-forum.ts`
- `src/community/comments/CommentBox.tsx`
- `src/community/posts/PostDetail.tsx`
- `src/community/posts/PostList.tsx`
- `src/components/Navbar.tsx`
- `src/lib/api.ts`
- `src/pages/AdminForum.tsx`
- `src/routes.ts`

## 2026-10-16：发帖和回复可选择匿名

### 新增功能

- 用户发布帖子时可以选择匿名或实名。
- 用户每次回复时可以选择匿名或实名。
- 匿名内容显示本帖专属匿名号和匿名头像。
- 实名内容显示用户昵称和头像。
- 匿名与实名模式混用时隐藏可能泄露身份的楼主关联标记。
- 后端启动时自动为已有匿名帖子和回复补齐稳定匿名号。
- 保证同一用户在不同帖子中不会重复使用同一个匿名号，并自动修复历史重复值。

### 修改文件

- `docs/CHANGELOG_FYM.md`
- `server/routes/admin.ts`
- `server/routes/forum.ts`
- `server/schema.sql`
- `server/scripts/migrate-static-forum.ts`
- `server/services/forum-identity.ts`
- `src/community/AuthorAvatar.tsx`
- `src/community/comments/CommentBox.tsx`
- `src/community/posts/PostDetail.tsx`
- `src/community/posts/PostList.tsx`
- `src/lib/api.ts`
- `src/pages/AdminForum.tsx`
