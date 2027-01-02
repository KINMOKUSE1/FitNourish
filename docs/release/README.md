# v1.0.0 封版与历史归档

正式交付使用 `main`。封版标签 `v1.0.0` 在该提交的完整GitHub Actions全部成功后创建，标签附注保存实际测试链接、提交和通过数量。

## 代码与历史

当前产品来自 `dffd53f`；整合提交 `1592ac2` 的第一父提交为原main `d0b3f43`，第二父提交为当前成果 `dffd53f`，文件树与当前成果逐项一致。随后只同步正式分支、CI触发规则及封版说明，应用源码保持一致。

旧分支引用、原始提交和恢复标签记在[分支映射](branch-consolidation.json)。已包含在main的历史由main保留，独立旧历史由21个 `archive/20270102/*` 附注标签保留；其中 `archive/20270102/legacy-main` 直接指向原main。完成封版后，本地和远程的活动分支均收敛到main。

```powershell
git fetch origin --tags
git show v1.0.0 --no-patch
git rev-parse v1.0.0^{commit}
git log -1 --format='%H %P' 1592ac2
# 从某个旧版本另开分支，不改变main
git switch -c inspect-legacy archive/20270102/legacy-main
```

## 验证入口

每次main推送均运行CI助手、完整后端、完整组件、生产构建浏览器、容器与可信HTTPS/PWA六项任务。浏览器重试为0，容器流程包含数据库与私有图片备份恢复。实际封版运行链接见标签附注，也可按提交查询：

```powershell
$releaseCommit = git rev-parse v1.0.0^{commit}
gh run list --repo KINMOKUSE1/FitNourish --workflow ci.yml --branch main --commit $releaseCommit
gh run view <运行编号> --repo KINMOKUSE1/FitNourish
```

## 本机备份与工作区

分支整理前已创建完整Git bundle、8个工作区文件快照、补丁与SHA-256清单，并从备份实际恢复3个有未提交修改的工作区，比较文件状态和补丁。当前演示库已恢复到独立数据库验证，共42张表、25,081条记录。安装依赖、构建产物和工具缓存可通过锁文件重新生成。

本机备份位置由当前目录 `.local/branch-archive-latest.json` 指向；完整备份含本地账号配置和私有图片，只用于本机恢复。8个原工作目录保留，旧工作区转为detached HEAD，未提交文件保持原位。原始仓库目录仍承载公共Git对象库，继续保留。

恢复全部原引用时，使用备份中的 `all-history.bundle` 建立新仓库；原工作区快照、staged/unstaged补丁及文件清单在 `worktrees/`。`dirty-restore-check.json`、`database-restore-check.json` 和 `bundle-verify.txt` 记录恢复校验结果。
