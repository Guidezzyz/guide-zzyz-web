# PLAN

## Phase One -- MVP

目标

- [x] 实现内部管理员账号的注册 (不暴露到公共导航中，首次注册需服务端初始化密钥)
- [x] 实现内部管理员上传和编辑帖子 (管理员登录后使用 Markdown 管理界面)
- [x] 实现帖子的分标签和网页端的正常只读显示
- [x] 阅读量简易记录（按浏览器标签页会话去重）

不做

- [x] 普通用户注册
- [x] 普通用户身份认证
- [x] 公网帖子上传功能

> 这个阶段有点像那种学校官网， 只分享， 不互动 (当然我们应该附上简单的联系方式, 也可以附上合理的投稿渠道)

实现说明：前端位于 `src/`；Go API 位于 `zzyz-web-backend-golang/`，采用标准库和 JSON 文件持久化。后端首次启动时从 `public/posts/` 导入旧文章，之后以 `DATA_DIR` 中的状态文件为数据源。运行和 API 详情见 [CONTRIBUTING.md](../CONTRIBUTING.md)。

## Phase Two

目标

- [ ] 安全性保障 (https)
- [ ] 用户短信注册 (集成服务商的 [短信SDK](https://help.aliyun.com/zh/sms/developer-reference/sdk-product-overview/?spm=a2c4g.11186623.0.0.17a42cc7fXQrjs))
- [ ] 普通用户密码登录
- [ ] 点赞
- [ ] 发送评论
