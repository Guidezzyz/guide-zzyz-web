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
- `src/components/Navbar.tsx`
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

## 2026-10-16：全局 CSS 与 Tailwind 构建规范化

### 新增功能

- 接入 Tailwind CSS v4 官方 Vite 插件，根据组件源码动态生成工具类。
- 将全局排版放入 `base` 层、公共容器放入 `components` 层，恢复工具类覆盖能力。
- 移除会覆盖组件间距的全局通配符重置和旧 Tailwind 编译快照。
- 合并为单一 CSS 入口，避免源样式与编译产物长期漂移。
- 调整论坛页面顶部及标题区域的响应式留白。

### 修改文件

- `docs/CHANGELOG_FYM.md`
- `package.json`
- `package-lock.json`
- `src/index.css`
- `src/pages/Community.tsx`
- `src/styles/globals.css`（删除）
- `vite.config.ts`

## 2026-10-16：论坛时间流卡片与纯文字图文详情

### 新增功能

- 论坛列表按发布时间倒序展示帖子卡片。
- 卡片展示标签、最多五行正文摘要、发帖人届别、点赞数、收藏数和总楼数。
- 帖子支持最多 5 个标签和 9 张图片，限制图片类型、单张大小和总大小。
- 帖子详情改为纯文字渲染，不再解析 Markdown，并支持九宫格图片和大图预览。
- 增加真实的帖子点赞和收藏功能，并记录当前用户的点赞、收藏状态。
- 回复区域明确展示楼层、匿名 ID、楼主标记以及“回复 X 楼”。
- 同一用户跨帖子匿名号不重复，并在启动时修复历史重复匿名号。

### 修改文件

- `CONTRIBUTING.md`
- `docs/CHANGELOG_FYM.md`
- `package.json`
- `package-lock.json`
- `server/routes/forum.ts`
- `server/schema.sql`
- `src/community/comments/CommentBox.tsx`
- `src/community/posts/PostDetail.tsx`
- `src/community/posts/PostForm.tsx`
- `src/community/posts/PostList.tsx`
- `src/lib/api.ts`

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

## 2026-10-17：个人中心、自动年级与预设论坛标签

### 新增功能

- 个人中心新增“我的论坛帖子”和“我的收藏”列表。
- 个人中心统计投稿与论坛发布总数、论坛帖子获赞数、收藏数和论坛帖子数。
- 入学年份注册后不可自行修改；当前年级按入学年份计算，并在每年 9 月自动切换。
- 新增“联系管理员”入口，用户留言保存到数据库，管理员接口可查看并标记处理状态。
- 发帖标签改为服务端统一维护的预设标签，并在前端通过标签按钮选择。
- API 请求兼容服务器返回空响应，避免 JSON 空内容解析错误。

### 修改文件

- `docs/CHANGELOG_FYM.md`
- `server/index.ts`
- `server/routes/admin.ts`
- `server/routes/auth.ts`
- `server/routes/forum.ts`
- `server/routes/profile.ts`
- `server/schema.sql`
- `server/utils/grade.ts`
- `src/community/posts/PostForm.tsx`
- `src/context/AuthContext.tsx`
- `src/lib/api.ts`
- `src/pages/Profile.tsx`
- `src/types/auth.ts`

## 2026-10-17：论坛帖子与回复举报

### 新增功能

- 论坛列表卡片、帖子详情和每层回复右上角新增“更多”菜单。
- 登录用户可举报帖子或单条回复，并选择举报原因、填写补充说明。
- 同一用户不能重复举报同一条内容。
- 内容作者可在“更多”菜单中删除自己的帖子或回复；后端继续执行所有权校验和软删除。
- 管理员论坛后台新增举报列表，可查看举报人与内容作者实名，并将举报标记为已处理或驳回。
- 举报状态变更写入管理员审计日志。

### 修改文件

- `docs/CHANGELOG_FYM.md`
- `server/routes/admin.ts`
- `server/routes/forum.ts`
- `server/routes/profile.ts`
- `server/schema.sql`
- `src/community/ContentActions.tsx`
- `src/community/comments/CommentBox.tsx`
- `src/community/posts/PostDetail.tsx`
- `src/community/posts/PostList.tsx`
- `src/lib/api.ts`
- `src/pages/AdminForum.tsx`

## 2026-10-17：管理员后台与用户账号功能完善

### 新增功能

- 管理后台改为多模块页面，集中管理举报、论坛内容、普通用户、段长规则、用户留言、管理员账号和审计日志。
- 管理员可搜索用户、停用或恢复账号；被停用或注销账号的旧登录凭证立即失效。
- 管理员可新增、停用、启用或批量导入“入学年份—段长”核验规则。
- 管理员可回复用户留言并标记处理状态，用户可在个人中心查看回复。
- 管理员可从页面创建其他管理员，并查看最近 300 条管理操作日志。
- 普通用户可在个人中心查看留言与举报处理进度、修改密码和注销账号。
- 登录窗口新增“忘记密码”，支持邮箱验证码重置密码。
- 修复登录/注册弹窗打开时未跟随入口切换标签的问题。

### 修改文件

- `docs/CHANGELOG_FYM.md`
- `server/middleware/auth.ts`
- `server/routes/admin.ts`
- `server/routes/auth.ts`
- `server/routes/profile.ts`
- `server/schema.sql`
- `server/services/email.ts`
- `src/components/AuthModal.tsx`
- `src/lib/api.ts`
- `src/pages/AdminForum.tsx`
- `src/pages/Profile.tsx`

## 2026-10-17：站内通知、全站公告与管理员独立中心

### 新增功能

- 新增统一站内通知中心，导航栏铃铛显示未读数量，并支持最近消息、单条已读和全部已读。
- 新增完整消息页面，统一展示回复提醒、管理员处理结果、安全提醒和公告。
- 用户回复帖子时通知楼主，回复楼层时通知该楼作者；自己的操作不会通知自己。
- 管理员回复留言、处理举报、处理帖子或回复、停用或恢复账号时自动生成相应通知。
- 新增管理员公告系统，支持草稿、立即或定时发布、撤回、置顶、过期时间以及按全部用户或指定入学年份投放。
- 公告本体与用户已读状态分离存储，避免为每个账号复制公告内容。
- 管理员个人入口改为独立管理员中心，首页展示有效用户、待处理举报、待回复留言和公开帖子统计，并提供快捷管理入口、账号信息与最近审计记录。
- 普通用户访问个人中心时保持原有界面，管理员访问个人中心时自动进入管理员中心。

### 修改文件

- `docs/CHANGELOG_FYM.md`
- `server/index.ts`
- `server/routes/admin.ts`
- `server/routes/auth.ts`
- `server/routes/forum.ts`
- `server/routes/notifications.ts`
- `server/schema.sql`
- `server/services/notifications.ts`
- `src/components/Navbar.tsx`
- `src/components/NotificationBell.tsx`
- `src/lib/api.ts`
- `src/pages/AdminForum.tsx`
- `src/pages/Notifications.tsx`
- `src/pages/Profile.tsx`
- `src/routes.ts`

## 2026-10-17：投稿文件上传与管理员审核

### 新增功能

- 投稿页面由仅记录文件名升级为真实文件上传，并显示上传进度、格式、大小及服务端错误提示。
- 投稿文件默认私有保存，采用随机存储名；服务端限制压缩文件格式、50 MB 大小并核验常见压缩格式文件头。
- 投稿记录新增存储信息、审核状态、审核人、审核时间和审核意见。
- 新投稿会向所有启用状态的管理员发送站内通知，并通过现有邮件服务发送审核提醒；邮件失败不影响投稿保存。
- 管理后台新增“投稿审核”，管理员可查看投稿人实名资料、下载文件、通过、驳回或重新审核投稿。
- 用户可在个人中心查看投稿审核状态和管理员意见，审核结果同时发送站内通知。
- 新增可配置的投稿存储目录、文件大小上限和站点基础地址。

### 修改文件

- `.env.example`
- `.gitignore`
- `docs/CHANGELOG_FYM.md`
- `package.json`
- `package-lock.json`
- `server/routes/admin.ts`
- `server/routes/posts.ts`
- `server/scripts/init-db.ts`
- `server/schema.sql`
- `server/services/email.ts`
- `server/services/submission-storage.ts`
- `src/context/AuthContext.tsx`
- `src/lib/api.ts`
- `src/pages/AdminForum.tsx`
- `src/pages/Profile.tsx`
- `src/pages/Submit.tsx`
- `src/types/auth.ts`

## 2026-10-17：首页图片与响应式布局修复

### 修改功能

- 缩小全局标题和段落样式的作用范围，避免覆盖已有页面组件的排版。
- 修复首页成员卡片中的无效 CSS、固定空白高度和中小屏内容挤压。
- 调整成员头像、标签、引言区和响应式字号，长文本不再撑破卡片。
- 平台展示图片改为完整显示，并统一图片区域比例，切换平台时不再明显跳动或裁切内容。
- 优化统计卡片和联系区域在平板、手机宽度下的排列，避免横向溢出。

### 修改文件

- `docs/CHANGELOG_FYM.md`
- `src/index.css`
- `src/pages/Home.tsx`

## 2026-10-17：README 与数据库配置文档更新

### 修改功能

- README 更新为当前功能清单，补充论坛、通知、管理员后台和投稿审核能力。
- 增加 PostgreSQL 数据库创建、环境变量、结构初始化、连接验证和常见错误说明。
- 补充首个管理员、段长规则、邮件服务、投稿文件存储和旧论坛迁移的配置流程。
- 明确敏感配置的安全要求，并提供仅在当前 PowerShell 会话中设置管理员信息的方法。
- 将邮件审核链接的默认前端地址与 Vite 开发端口统一为 `http://localhost:3000`。

### 修改文件

- `.env.example`
- `README.md`
- `docs/CHANGELOG_FYM.md`
- `server/services/email.ts`
