
# Guide-zzyz

## What is Guide-zzyz

这是一个由 zzyz 的毕业生发起的项目
该网页主要通过标签化的文档收录与呈现为 zzyz 的学生提供一些关于学习上的,大学上的,生活上的信息和建议
由团队成员在课余时间自愿推进
是一群大学生为爱发电的证明

## Why Guide-zzyz

很多高中学生学业压力繁重, 对未来感到迷茫, 学习上也经常遇到一些无法独立解决的瓶颈
而我们团队的成员自己也经历过这些, 我们提前踩坑和试错, 对于这些问题产生了自己的理解
而且对于大学生活我们再熟悉不过, 我们希望高中生在迷茫的时候点开这个网站, 可以看到一点 真诚, 热情, 温柔.
你们走过的路, 我们也走过, 所以我们希望提供力所能及的帮助, 就是这样

## Docs

如果你也希望参与这个项目, 请参考下方的

- [贡献指南](/docs/CONTRIBUTION.md)
- [阶段计划](/docs/PLAN.md)
- [待办事项](/docs/TODO.md)
- [帮助手册](/docs/HELP.md)

## 运行网页

```bash
npm i # 安装依赖

npm run dev # 本地运行
```

## 运行数据库与后端

1. 创建 PostgreSQL 数据库 `guide_zzyz`。
2. 复制 `.env.example` 为 `.env`，填写数据库和安全密钥。
3. 运行 `npm run server:dev`。后端启动时会自动执行幂等数据库结构升级。
4. 另开终端运行 `npm run dev`。Vite 会把 `/api` 转发到 `http://localhost:4000`。

首次创建管理员时，先在 `.env` 填写 `ADMIN_EMAIL`、`ADMIN_PASSWORD`、
`ADMIN_NICKNAME` 和 `ADMIN_REAL_NAME`，然后执行：

```bash
npm run admin:bootstrap
```

段长规则由管理员接口维护。批量导入请求示例：

```json
{
  "rules": [
    { "enrollmentYear": 2023, "directorName": "示例姓名" }
  ]
}
```

生产环境需配置 `RESEND_API_KEY` 和 `EMAIL_FROM`。开发环境未配置邮件服务时，
验证码只会输出到后端终端，不会返回给浏览器。

## 初始化论坛

论坛帖子使用从 `00000000` 开始的永久八位编号，回复楼层和编号在删除后都不会复用。
先启动一次后端完成数据库结构初始化，再在 `.env` 配置一个现有账号：

```text
FORUM_IMPORT_AUTHOR_EMAIL=负责旧帖的账号邮箱
```

然后执行以下命令，将 `public/posts/*.md` 幂等导入数据库：

```bash
npm run forum:migrate-static
```

旧评论 JSON 不包含可靠的用户身份，因此不会自动迁移。管理员登录后可以从导航栏进入
`/admin/forum`，查看帖子和回复的实名作者，并执行隐藏、恢复和软删除。

---
