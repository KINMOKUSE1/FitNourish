# 第八组 · FitNourish 交付材料

当前产品已完成三角色业务和双端界面，统一CI源码基线为 `9ab7bd1`。本目录按课程考核整理需求、计划、过程、验证与运行材料。

## 标准存档文档

- [项目考核存档资料 · DOCX](第八组-FitNourish-项目考核存档资料.docx)：沿用学校原模板，项目基本情况从新页开始，包含12张关键界面图和AI技术说明。
- [项目考核存档资料 · PDF](第八组-FitNourish-项目考核存档资料.pdf)：固定版式，便于预览与打印。
- [报告可编辑正文](project-report.md)：需求、十项任务、系统设计、成果、AI协作、验证与交付。

已填写第八组、卢宇轩、240141840、50%。其余成员信息、签名与教师评分保留空白。

## 工程与演示材料

| 材料 | 用途 |
| --- | --- |
| [规格与十项开发任务](spec-and-plan.md) | 23 条 AC、任务依赖、实现与测试对应 |
| [过程与AI协作证据](process-evidence.md) | 提交、真实历史 PR、规格坏点、AI偏差修正与后续使用 |
| [验证记录](validation.md)、[结构化结果](verification.json) | 93 项组件、34 个浏览器用例与补充配色回归的批次和结果 |
| [Issue收口表](issue-audit.md) | 历史任务与当前成果对应 |
| [演示操作稿](demo-runbook.md) | 三分钟链路、失败分支、现场演示和问答索引 |
| [运行与数据交接](operations.md) | 已有环境恢复、新库初始化、固定日期、模型配置和备份 |
| [交付检查表](checklist.md) | 考核要求、材料与最终登记顺序 |
| [当前界面截图](assets/screenshots.json) | 16张双端截图与采集尺寸、颜色检查 |

## 本机私有交接

演示账号和成套快照单独放在仓库忽略目录 `.local/delivery-private/`，最新目录由 `latest.json` 指向。包含数据库转储、私有图片、模拟日期和账号元数据，以及文件 SHA-256 清单。只在本机或受控方式交接，不进入公开仓库或 PBL。

## 复用工具

- `scripts/collect-ci-evidence.py`：从整轮成功的GitHub Actions收集API、组件、浏览器和PWA结果。
- `scripts/capture-delivery.mjs`：通过当前演示账号采集双端截图，检查主色、载入状态与横向溢出。
- `scripts/build-delivery-report.py`：使用学校 DOCX 模板和本目录正文重建存档资料；模板副本随材料保留，可用 `python -m pip install -r scripts/requirements-delivery.txt` 安装生成依赖。PDF由Word排版导出。

PPT与录屏按本次约定单独制作，相关操作稿已准备。正式分支、封版标签和旧历史恢复见[封版说明](../release/README.md)。
