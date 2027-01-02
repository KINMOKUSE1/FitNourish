# FitNourish 第八组交付材料

## 正式报告

| 文件 | 用途 |
| --- | --- |
| [项目考核存档资料（PDF）](第八组-FitNourish-项目考核存档资料.pdf) | 预览与打印，共 23 页，含学校评分页、九章正文及两份附录 |
| [项目考核存档资料（Word）](第八组-FitNourish-项目考核存档资料.docx) | 维护正式报告、补充小组分工与个人信息 |

附录 A 按验收编号列出 23 条验收条件及测试文件，附录 B 列出历史任务、合并记录和归档路径。打印前按实际情况补齐成员信息及分工，签名和评分栏留作现场填写。

## 演示与运行

- **首次运行**按[仓库首页的容器步骤](../../README.md#运行演示)创建五个虚构账号。首次登录可核对训练完成率 66.7% 和部分完成场次的训练容量 760 kg。
- **答辩演示**使用[演示操作稿](demo-runbook.md)核对讲解顺序、操作前后的数据及失败分支。操作稿中的指定学员与日期来自[28 名学员的固定日期演示库](../student-demo-data.md)。
- **已有环境恢复与移交**见[运行与数据交接](operations.md)和[容器演示指南](../demo.md)。数据库与私有图片需成套备份和恢复。账号、密钥、数据库快照和私有图片仅在本机或受控环境中传递。

## 需求与验证

| 材料 | 可核对的内容 |
| --- | --- |
| [需求规格与开发计划](spec-and-plan.md) | 10 项工作包、23 条验收条件、任务依赖及测试入口 |
| [开发过程与 AI 协作](process-evidence.md) | 技术决策、规格修订、模型偏差与后续回归 |
| [任务与合并记录](issue-audit.md) | 历史 Issue、合并请求及当前实现的对应关系 |
| [集成验收](../implementation/65-acceptance.md) | 五种身份的权限矩阵、跨角色流程、PWA 安装及数据恢复 |
| [截图清单](assets/screenshots.json) | 16 张界面截图的采集尺寸与页面检查结果 |
| [交付检查表](checklist.md) | 材料准备、提交要求和封版登记 |
| [文件校验清单](manifest.json) | 本目录归档文件的字节数和 SHA-256 摘要 |

## 版本与测试记录

正式报告位于 `main` 分支，报告中的封版测试结果对应标签 `v1.0.0`。各阶段使用独立的提交和持续集成记录。

| 阶段 | 提交 | 核验记录 |
| --- | --- | --- |
| 产品回归 | `9ab7bd1` | [运行 53270063046](https://github.com/KINMOKUSE1/FitNourish/actions/runs/53270063046) · [验证摘要](validation.md) · [结构化结果](verification.json) |
| 封版前材料整理 | `dffd53f` | [运行 53271503433](https://github.com/KINMOKUSE1/FitNourish/actions/runs/53271503433) |
| 正式封版 | `b83ea04` | [运行 53274118986](https://github.com/KINMOKUSE1/FitNourish/actions/runs/53274118986) · [封版说明](../release/README.md) |

封版运行通过 181 项后端测试、93 项组件测试和 34 项浏览器测试。后续文档提交及检查结果可在 [GitHub Actions](https://github.com/KINMOKUSE1/FitNourish/actions/workflows/ci.yml) 查看。

## 报告维护

正式报告以 Word 文件为编辑源。修改后检查分页、图表和签名栏，导出同名 PDF，并更新 `manifest.json` 中相应文件的校验记录。

[旧版 Markdown 正文](project-report.md)与 `scripts/build-delivery-report.py` 配套使用。该脚本会覆盖同名 Word 文件，复现旧稿时请在独立副本中运行。采集截图与整理 CI 报告的命令见[运行与数据交接](operations.md)。
