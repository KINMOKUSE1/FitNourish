# 持续集成与统一测试入口

[GitHub Actions工作流](../.github/workflows/ci.yml)统一运行当前源码的全部测试。`main`、`design/shadcn`、`Reconstruct`与`codex/**`推送，以及目标为前三者的PR触发检查；也支持手动运行。

## 完整门禁

每次运行都执行完整检查，不按文件路径省略应用测试。CI助手测试通过后，后端、前端和容器验证并行；生产构建的浏览器回归等待前后端检查完成，最终由`CI result`汇总。

| 任务 | 执行内容 | 报告 |
| --- | --- | --- |
| CI helper tests | 报告摘要与失败日志边界 | 任务日志 |
| Backend | Ruff、格式、Pyright、空库迁移、模型漂移、完整pytest、OpenAPI同步 | backend-reports：JUnit与检查日志 |
| Frontend and client contract | ESLint、TypeScript、生成类型同步、完整Vitest、生产构建 | frontend-reports：JUnit与检查日志 |
| Browser integration | 独立PostgreSQL、真实API、生产前端预览、完整Playwright | browser-reports：HTML、JSON、截图和失败trace |
| Container and trusted HTTPS | Compose生产镜像、可信HTTPS、PWA安装、数据库和私有文件备份恢复 | runtime-evidence与runtime-reports |
| CI result | 汇总所有任务状态 | Actions摘要 |

## 环境一致性

依赖以`uv.lock`和两个`pnpm-lock.yaml`安装。运行器为Ubuntu 24.04；Python、Node、pnpm和uv版本集中在工作流环境变量。API测试与浏览器测试使用各自的PostgreSQL服务，测试账号每次独立创建。

浏览器任务先构建`frontend/dist`，再启动Vite preview和真实Uvicorn；代理路径统一为`/api/v1`。测试采用Chrome、桌面1440×900、学员390×844及小屏375×667，并检查页面错误、横向溢出和学员主题。重试次数为0。

AI供应商契约测试使用本地HTTP服务和真实SDK验证请求、结构化输出、超时、并发及失效恢复；业务回归使用明确标识的样例。云端CI无需配置外部模型密钥。

## 报告与排查

后端、前端和浏览器报告在成功或失败时均保存，保留14天。先读`CI result`与对应任务摘要，再查看失败步骤、JUnit、截图或trace。日志摘要限制长度，数据库、账号文件和私有原图保留在任务工作目录中。

当前集成结果与运行链接见[交付验证](delivery/validation.md)。
