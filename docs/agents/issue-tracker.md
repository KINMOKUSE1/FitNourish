# Issue tracker: GitHub

## Repository

- Repository: `KINMOKUSE1/FitNourish`
- CLI: `gh`
- Development branch: `Reconstruct`

## Scope

- 保留重构前的所有历史 Issue，不读取或修改。
- 仅管理本次重构新建的 Issue。
- 重构相关 Issue 标题统一使用 `[Reconstruct]` 前缀。
- 查询任务时限定在本次重构范围内。

## Conventions

- 需求规格使用 `spec` 标签。
- 规格 Issue 不使用 `ready-for-agent` 标签。
- 开发任务作为所属规格的 Sub-issue。
- 使用 GitHub 原生 Issue Dependencies 表达依赖。
- 所有阻塞任务关闭后，任务才视为可执行。
- 使用 `gh` CLI 创建、查询和更新 Issue。
- 关闭 Issue 前记录解决方案和验证结果。
- 创建 Issue 前使用 `gh repo view --json nameWithOwner` 核对目标仓库。

## Pull requests as a triage surface

PRs as a request surface: no.

## When a skill says "publish to the issue tracker"

在目标仓库创建带有 `[Reconstruct]` 前缀的 GitHub Issue。

## When a skill says "fetch the relevant ticket"

使用 `gh issue view` 读取已确认属于本次重构的 Issue。

## Wayfinding operations

- 决策地图使用 `wayfinder:map`。
- 决策问题作为地图的 Sub-issue。
- 调研使用 `wayfinder:research`。
- 原型验证使用 `wayfinder:prototype`。
- 需求访谈使用 `wayfinder:grilling`。
- 前置操作使用 `wayfinder:task`。
- 决策问题不使用开发任务的 Triage 标签。
- 从地图的子任务中按顺序选择尚未关闭、无人认领且没有未完成前置依赖的问题。
- 认领问题时设置 Assignee。
- 解决问题后在评论中记录结论、关闭问题并更新地图中的结论索引和链接。
