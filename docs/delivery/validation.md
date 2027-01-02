# 统一CI验证记录

[完整运行 53270063046](https://github.com/KINMOKUSE1/FitNourish/actions/runs/53270063046)全部成功，对应源码`9ab7bd130b1d0d9aaf73daf219b6b5b11ea4cba0`。[结构化结果](verification.json)从同一轮运行的附件收集。

## 检查结果

| 任务 | 实际结果 |
| --- | --- |
| CI helper tests | 报告摘要检查通过 |
| Backend | 181项API测试通过；Ruff、格式、Pyright、空库迁移、模型漂移和OpenAPI同步通过 |
| Frontend and client contract | 18个文件、93项组件测试通过；ESLint、TypeScript、生成类型同步和生产构建通过 |
| Browser integration | 34项生产构建浏览器用例全部通过，零跳过、零重试 |
| Container and trusted HTTPS | Compose、可信HTTPS、PWA安装与独立窗口、退出清理、数据库与私有图片备份恢复通过 |
| CI result | 所有任务成功 |

## 覆盖的实际操作

账号与改密、管理员凭据维护；邀请与更换教练；分步档案、私人备注与建议；资源版本和私人模板；训练／营养计划编排、复制、交付与未来变更；逐组保存和刷新续练；按餐份量、加餐与纠错；私聊、记录评论与未读；体测目标、照片比较与逐张分享；AI起草采纳、阶段复盘和结果恢复。

浏览器通过生产构建与真实API运行，使用独立PostgreSQL和跨角色会话，覆盖1440×900、390×844及375×667。导航检查包括带末尾斜杠入口、横向溢出、页面运行错误和学员主题。

## 本轮发现与修复

- 学员末尾斜杠入口统一到当前工作区，避免旧样式进入页面。
- 阶段草稿用确定的开始日期计算结束日期，类型检查通过。
- pending任务到期后，迟到响应沿用任务失败状态，幂等重试继续返回原任务。
- AI流程断言采用当前的可编辑草稿规则，同时核对资源版本、权限、修订号与生成快照。
- PWA验证按照当前个人菜单进入退出操作，继续检查退出后的401与私人缓存。

## 报告与复用

云端保存backend-reports、frontend-reports、browser-reports、runtime-evidence和runtime-reports。API与组件提供JUnit，浏览器提供HTML、JSON、截图与失败trace，PWA提供安装与TLS信息。

```powershell
python scripts/collect-ci-evidence.py 53270063046
```

工具先核对整轮任务全部成功，再提取各层报告。标准执行命令和任务依赖见[持续集成](../ci.md)。当前16张界面截图及采集尺寸见[截图清单](assets/screenshots.json)，本次验证对应的旧版报告嵌入其中 12 张，正式报告选用其中 3 张。
