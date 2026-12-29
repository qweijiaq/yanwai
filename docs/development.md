# 开发与测试

[返回首页](../README.md) · [使用手册](guide.md)

## 构建

在 Apple 芯片 Mac 上安装 Xcode 命令行工具，在仓库根目录运行 `./build-local.sh`。产物为 `build/言外.app`，最低系统版本 macOS 14。脚本在新目录组装并校验签名，避免旧版模型文件混入安装包。正式版不编译本地推理入口，不需要模型权重、llama.cpp 或 Node.js。

## 测试

需要 Python 3 和 Node.js 22。浏览器测试还需要 Google Chrome，Playwright 使用独立的无头会话。测试数据和截图位于 build 或浏览器测试目录，不提交到仓库。

```bash
npm ci
npm test
npm run test:web
bash src/tests/feedback-store.sh
python3 src/tests/loopback.py
src/build.sh service-audit
python3 src/tests/service.py
python3 src/tests/studio.py
python3 src/tests/intelligence.py
npm run test:speed
```

- 核心规则测试覆盖意图识别、提示词生成、方法匹配、反馈和合并候选。浏览器测试使用模拟回复。
- 数据库测试使用独立目录，检查写入、冲突、撤销和重开。传输测试只访问本机模拟接口。
- `service-audit` 生成独立的隐藏 WebKit 测试应用。`service.py` 启动本机回环服务，检查首次连接、改写、取消授权、整理历史、审核合并和重启后撤销。不会发起真实计费请求。
- `studio.py` 使用独立测试库，覆盖批量导入、失败后手动重试、指定第二条方法、历史试跑、纠正与撤回、拆解、跨项目隔离、备份恢复、AI 帮选及记住组合后重新匹配。测试显式比较重试前后的请求体，并检查模型请求数。它不操作当前用户的剪贴板。
- `intelligence.py` 复现旧自动稿被复用的路径，检查模型授权、切换连接、候选预览、仅一次改写、重启后的同类匹配、直接复制原话和无效改写。独立数据库用完清除，截图保留在 `build/smart-qa`。浏览器测试另覆盖取消、禁用、输入法、焦点和窄窗口。
- `npm run test:speed` 在隐藏窗口测 16 版和 3,000 版模拟记录，另用 44 条与 1,000 条模拟方法分别测普通输入和开启候选预览后的输入。计时含同步布局，不含模型请求和屏幕合成。可用 `python3 src/tests/speed.py /path/to/old "$PWD" "$PWD" /path/to/old` 交替测两个源码目录。
- `src/tests/routing.cjs` 含 127 条合成回归样例及额外边界检查。回归数据参与过规则调试，不能作为真实用户准确率。
- `src/build.sh audit` 仅供旧版本兼容回归，依赖另备的旧权重，不参与正式构建或发布。

## 可选的真实服务测试

仅在获准使用本机 OpenCode Go 和相应额度时执行。先编译 `service-audit`，下面的测试只用新目录和合成示例。第一组测试两条方法组合后的在线改写及重开复用。第二组测试历史提炼和全局总结，会产生多次模型请求。第三组通常使用四次合成数据请求，遇到模型假定材料已提供时会再模拟一次手动重新试写，覆盖多方法反馈、试写、拆解、AI 推荐和重开后的本机匹配。

```bash
app="$PWD/build/ServiceAudit.app/Contents/MacOS/Yanwai"
d=$(mktemp -d "$PWD/build/combined.XXXXXX")
for stage in combined combined-reopen; do
  POTETO_DATA_DIR="$d" POTETO_AUDIT="$stage" "$app" || break
done
d=$(mktemp -d "$PWD/build/service-live.XXXXXX")
ALLOW_GO_FIXTURES=yes POTETO_DATA_DIR="$d" POTETO_AUDIT=service-live "$app"
python3 src/tests/studio.py --live
# 最后一组发一次合成的项目去留问题，重开测试不再请求模型
python3 src/tests/intelligence.py --live
```
