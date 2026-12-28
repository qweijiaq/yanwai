# 开发与测试

[返回首页](../README.md) · [使用手册](guide.md)

以下命令均从仓库根目录运行。应用运行在 Apple 芯片的 Mac 上，最低系统版本为 macOS 14。编译需要 Xcode 命令行工具和 Python 3。Node.js 只用于测试。

## 模型校验

先按[构建说明](../README.md#从源码构建)准备本机模型。权重文件约 2.74 GB，仓库不包含权重。上游发布的文件名是 [Qwen3.5-4B-Q4_K_M.gguf](https://huggingface.co/unsloth/Qwen3.5-4B-GGUF/blob/main/Qwen3.5-4B-Q4_K_M.gguf)。

| 位置 | 路径 |
| --- | --- |
| 仓库中的模型输入 | `third_party/q4/potato.gguf` |
| App 内的模型资源 | `言外.app/Contents/Resources/Poteto.gguf` |
| 生成的应用 | `build/言外.app` |

两个模型文件沿用早期版本的不同拼写，内容相同。`./build-local.sh` 优先使用仓库内已有的权重，缺少时才从指定的 App 复制。脚本会自动检查 SHA-256。需要手动核对时可运行以下命令。

```bash
shasum -a 256 third_party/q4/potato.gguf
```

预期值为 `00fe7986ff5f6b463e62455821146049db6f9313603938a70800d1fb69ef11a4`。不一致时请核对量化版本、文件名和下载完整性。只从可信来源取得权重。

## 代码结构

| 目录 | 主要内容 |
| --- | --- |
| [src/mac](../src/mac) | Swift、AppKit 与 WKWebView，负责浮窗、菜单栏、快捷键、SQLite、选区回填、模型连接和导出 |
| [src/web](../src/web) | 自绘界面、意图识别、提示词生成、历史匹配、反馈和方法整理 |
| [src/ai](../src/ai) | 调用 llama.cpp 的本机推理程序 |
| [src/tests](../src/tests) | 核心逻辑、数据库、传输、Mac 浮窗和本机推理测试 |
| [browser-qa](../browser-qa) | 界面交互、输入状态、键盘操作和布局检查 |

## 本机测试

核心逻辑测试使用 Node.js 22，无需模型或在线账号。

```bash
npm test
```

按首页说明完成本机构建后，再编译测试版。下列流程使用独立的测试数据，浮窗测试在未显示的 WebKit 窗口里运行，复制测试只写测试剪贴板。测试记录和截图写入 `build/`。

```bash
src/build.sh audit
bash src/tests/run-mac.sh
bash src/tests/review.sh
bash src/tests/polish.sh
bash src/tests/bulk.sh
bash src/tests/features.sh
python3 src/tests/loopback.py
bash src/tests/engines.sh
npm run test:feedback
npm run test:speed
```

- `bulk.sh` 检查推荐词写入、保留手填词、搜索条件外的批量开关和重开后再次操作。
- `run-mac.sh` 覆盖启动、取消、历史保留和离线推理。`features.sh` 检查方法升级、回退、导出和冲突处理。
- `loopback.py` 使用本机模拟服务。`engines.sh` 不加参数时走离线故障路径。
- `test:feedback` 验证反馈、试写、采纳、重新打开和多条反馈的整理。要单独检查数据库事务，可以运行 `bash src/tests/feedback-store.sh`。
- `test:speed` 生成 16 个和 3,000 个模拟版本，检查历史、搜索和整理等界面操作。原始计时保存在 `build/perf/native.json`，不计入模型推理或网络耗时。

界面测试还需安装 Google Chrome 和锁定版本的 Playwright Core。请先运行 `./build-local.sh`，首组测试会用 `build/MacOS/PotetoInfer` 加载本机权重做真实推理。缺少这两项时，测试可能在等待生成界面时超时。浏览器使用临时配置，测试结束后检查清理结果。

```bash
npm ci
npm run test:web
```

## 可选的在线测试

这些测试会使用本机 OpenCode Go 登录和套餐额度。它们向服务发送通用示例，使用独立的应用数据库。只在明确需要在线验证时，单独运行所需命令。模型输出可能变化。

| 命令 | 验证内容 |
| --- | --- |
| `bash src/tests/engines.sh live` | 查询模型、连接测试、改写、重新生成、防止复发、切换离线和重新打开 |
| `bash src/tests/engines.sh live-once` | 本机整理后进行一次在线改写，重启后检查复用和导出预览 |
| `bash src/tests/feedback.sh live` | 先改写原话，再同句试写，最后换一个说法，共三次在线改写 |
| `bash src/tests/feedback-transfer.sh live` | 先完成 `npm run test:feedback`，再用其中整理出的示例方法验证一次跨模型改写和重启复用 |
| `bash src/tests/polish.sh quick` | 用一条自拟的随笔润色要求和示例方法验证 Go 首稿的快速请求、计时与质量 |
| `bash src/tests/polish.sh live` | 将一条自拟随笔润色要求和测试方法发给 OpenCode Go，验证空触发词、重写、跳过和复制 |
| `bash src/tests/combined.sh live` | 将一条自拟回信要求和两条测试方法发给 OpenCode Go，验证参考项、复制和重启复用 |
