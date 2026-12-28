---
layout: post
title: "16GB AI LAB 本地AI生产力环境搭建指南 V1.0"
date: 2026-12-28 00:00:00 +0800
slug: ep35-local-ai-production-environment
description: "EP35配套技术博客：从DSH安装、Basalt与Qwen4本地模型接入、本地API配置到Skill实战，整理一套可在16GB消费级显卡上复用的本地AI生产力环境，并附可直接交给Codex执行的环境搭建指令。"
categories:
  - AI生产力
  - 技术指南
tags:
  - 16GB AI LAB
  - 本地AI
  - DeepSeek Harness
  - DSH
  - Basalt
  - Qwen4
  - Qwen4-35B-A3B
  - Skill
  - 环境搭建
  - Codex
video_url: "https://youtu.be/oeaPv5v6xqQ"
---

**从模型跑起来，到任务做出来：DeepSeek Harness + Basalt + Qwen4 35B + Skill**

作者：16GB AI LAB  
配套节目：EP35《30万Star的DeepSeek Harness，为什么特别适合16GB显卡上的本地AI？》  
版本：V1.0｜技术资料核对日期：2026年12月28日

很多朋友花了不少时间部署本地大模型，终于能聊天了，却不知道接下来怎么让它真正干活。

过去几个月，我积累了29条本地模型实验与生产记录，其中28条涉及DeepSeek Harness（以下简称DSH）。从早期网页版到桌面版，从不同模型、推理引擎的测试，到让本地AI制作视频、上传和验收，我逐渐形成了一套比较稳定的工作方法。

这篇文章不是工具功能大全，也不是宣称DSH比其他Harness都强的横向评测。我想分享的是：**怎样在普通消费级电脑上，让本地AI能够执行工具、复用工作方法、产出文件，并留下可以独立验收的结果。**

已经部署好本地推理服务的朋友，可以跳到第三节。不熟悉命令行的朋友，也可以把本文交给自己的Codex或其他编程助手，使用文末指令协助配置。

## 一、理解本地AI生产力的五个层次

| 层次 | 实验室采用的方案 | 解决什么问题 |
|---|---|---|
| 硬件层 | RTX 5060 Ti 16GB + 32GB内存 | 计算、显存与内存资源 |
| 模型层 | Qwen4-35B-A3B NVFP4 | 理解任务、推理与生成 |
| 推理引擎 | Basalt | 加载模型、管理显存与KV缓存、提供API |
| 执行框架（Harness） | DeepSeek Harness | 模型接入、会话管理、工具调用与任务执行 |
| 应用层（Skill） | 视频制作、YouTube上传等 | 固化工作方法、脚本、流程与验收 |

```text
用户提出真实任务
        ↓
DSH 管理会话与执行 ←→ Skill 提供工作步骤和验收规则
        ↓
Basalt 本地推理 API ←→ Qwen4 模型理解与判断
        ↓
RTX 5060 Ti 16GB + 系统内存
        ↓
实际交付文件 + 执行记录 + 验收结果
```

DSH不直接加载模型权重，也不会增加显存。16GB显卡能否运行35B模型，取决于模型结构、量化、推理引擎、专家卸载及KV缓存配置。

Harness的价值在于把推理能力接入真实工作的执行过程。Skill则让一次成功的方法有机会稳定复用。

## 二、部署本地推理服务

### 2.1 本频道已经验证过的参考环境

| 项目 | EP35研究与生产基线 |
|---|---|
| 操作系统 | Windows x64（研究机器为Windows 10） |
| CPU | Intel Core i5-14400F |
| 显卡 | NVIDIA GeForce RTX 5060 Ti 16GB |
| 内存 | 32GB |
| 推理引擎 | Basalt 0.7.3 |
| 模型 | Qwen4-35B-A3B NVFP4（.basalt） |
| KV缓存 | INT8 |
| 生产上下文 | 262144 tokens（256K） |
| 本地API地址 | http://127.0.0.1:18098/v1 |
| 本地模型标识 | qwen4-35b-basalt |
| DSH | 0.3.0-rc.2，桌面版 |
| DSH单步最大输出 | 32768 tokens |

这是我已经积累生产记录的环境，不是所有16GB显卡的通用配置。即使显存容量相同，GPU架构、驱动、CPU、内存、系统负载和具体模型文件也会影响可用上下文与速度。

Basalt 0.7.3主要针对NVIDIA Blackwell平台。RTX 40系、RTX 30系和其他GPU用户，不能仅凭16GB显存就假设能照搬本方案。可以改用适合自己硬件的[llama.cpp](https://github.com/ggml-org/llama.cpp)等推理引擎；只要提供兼容API并通过工具调用测试，一样可以尝试接入DSH。

### 2.2 下载与安装入口

| 资源 | 链接 |
|---|---|
| Basalt官方项目 | [GitHub](https://github.com/jesdga95/basalt) |
| Basalt 0.7.3 | [发布页面与安装包](https://github.com/jesdga95/basalt/releases/tag/v0.7.3) |
| Basalt 0.7.3使用说明 | [对应版本README](https://github.com/jesdga95/basalt/blob/v0.7.3/README.md) |
| Basalt配置参数 | [0.7.3配置参考](https://github.com/jesdga95/basalt/blob/v0.7.3/docs/configuration/index.md) |
| Basalt平台要求 | [Windows/Linux安装说明](https://github.com/jesdga95/basalt/blob/v0.7.3/docs/platforms.md) |
| Qwen4原始模型 | [Qwen/Qwen4-35B-A3B](https://huggingface.co/Qwen/Qwen4-35B-A3B) |
| Basalt量化模型 | [jesdga/Qwen4-35B-A3B-Basalt](https://huggingface.co/jesdga/Qwen4-35B-A3B-Basalt) |
| NVFP4模型文件 | [Qwen4-35B-A3B-NVFP4.basalt](https://huggingface.co/jesdga/Qwen4-35B-A3B-Basalt/blob/main/Qwen4-35B-A3B-NVFP4.basalt) |

Basalt量化包是第三方发布的适配模型，不是Qwen官方原始权重。文件可能持续更新，下载前确认版本兼容性、文件大小和发布方校验信息。核对当日，该NVFP4文件页面显示约34.4GB，请预留充足SSD空间。

### 2.3 安装与启动：Windows参考流程

1. 在Basalt 0.7.3发布页面下载适配Windows x64的预编译包，解压到个人指定目录。
2. 按对应版本安装说明检查NVIDIA驱动、CUDA 13运行库、cuBLAS及Python等所需依赖，不要破坏已经工作的环境。
3. 将模型文件下载到Basalt目录下的 `models` 文件夹。若已安装Hugging Face CLI，可以在PowerShell中执行：

```powershell
hf download jesdga/Qwen4-35B-A3B-Basalt Qwen4-35B-A3B-NVFP4.basalt --local-dir models
```

也可以从上面的模型文件页面手动下载。

4. 检查显卡是否被正常识别：

```powershell
nvidia-smi
```

5. 在Basalt目录中新建独立测试配置 `basalt_config_ep35.json`。

下面是依据0.7.3官方配置格式编写的**短上下文起步示例**，不是原样导出的实验室生产配置。先用8K上下文验证推理，再逐步提高。

```json
{
  "version": 2,
  "models": [
    {
      "model": "models/Qwen4-35B-A3B-NVFP4.basalt",
      "alias": "qwen4-35b-basalt",
      "gpu": 0,
      "kv": "int8",
      "max-context": 8192,
      "max-running": 1
    }
  ],
  "server": {
    "host": "127.0.0.1",
    "port": 18098
  }
}
```

确认文件路径正确、端口未被占用，然后启动：

```powershell
.\bin\basalt.exe serve --config basalt_config_ep35.json
```

如果解压包的执行文件位置不同，按实际目录调整。Basalt 0.7.3支持 `--api-key-file` 参数；需要本地鉴权时，由用户创建受保护的独立密钥文件并在启动时指定路径。不要把真实密钥提交到GitHub、博客或会话日志。示例仅监听回环地址，不对局域网或公网开放服务。

### 2.4 先验证API，再打开Harness

新开PowerShell窗口：

```powershell
Invoke-RestMethod http://127.0.0.1:18098/health
Invoke-RestMethod http://127.0.0.1:18098/v1/models
```

等待健康状态显示模型已加载，并确认模型列表中实际返回的ID。然后发送简单请求：

```powershell
$body = @{
    model = "qwen4-35b-basalt"
    messages = @(
        @{ role = "user"; content = "Reply only with READY." }
    )
    max_tokens = 128
    reasoning_effort = "none"
} | ConvertTo-Json -Depth 6

$params = @{
    Uri = "http://127.0.0.1:18098/v1/chat/completions"
    Method = "Post"
    ContentType = "application/json"
    Body = $body
}

$result = Invoke-RestMethod @params
$result.choices[0].message.content
```

如果启用了本地鉴权，上述 /v1 请求需要使用同一个本地密钥，通过 Authorization: Bearer 请求头传入，不要把密钥写进分享材料。

当模型能正常返回内容，第一阶段通过。接下来可在测试配置中将上下文逐步提高到32768、65536、131072，再尝试262144。每调整一次都要重启测试服务并验证资源占用与实际任务，不只是看启动成功。

**特别提醒：** EP26整期视频生产的显存峰值为15.3GB、系统内存峰值29GB。16GB显卡与32GB内存的实际余量很小，优先单并发、短上下文、纯文本任务；避免同时运行其他大模型或大型视频生成任务。更大的上下文并不是每个任务都需要。

## 三、安装DeepSeek Harness，接入本地模型

### 3.1 官方入口

- [DeepSeek Harness官方主页](https://www.deepseek.com/harness/)
- [GitHub官方仓库](https://github.com/deepseek-ai/deepseek-harness)
- [官方文档](https://deepseek-harness.github.io/deepseek-harness/)
- [官方发布页面](https://github.com/deepseek-ai/deepseek-harness/releases)
- [自定义模型API配置指南](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/guide/providers.md)
- [Node.js官方下载](https://nodejs.org/)

我从DSH网页版开始使用，后来逐步转到桌面版。普通用户可以优先在官方主页或发布页面选择适合自己系统的桌面安装包；没有合适的桌面包，也可以使用官方README介绍的Web版。

已经安装Node.js的用户，可在PowerShell中执行：

```powershell
npx @deepseek-ai/dsh web
```

默认本地Web地址为 `http://127.0.0.1:3080`。此命令按npm解析的版本启动，不保证是本频道已验证的0.3.0-rc.2，已有稳定环境不必重新安装或覆盖。

DSH仍处于开发者预览阶段。我的生产基线是0.3.0-rc.2；EP35研究时官方0.4.0-rc.1已经发布，但尚未在本机完成生产验证。有任务要交付时，优先保留已验证版本。

### 3.2 本地模型设置

打开DSH的 **设置 → 模型 → 自定义模型API**（不同版本界面名称可能略有变化），创建本地提供商。

| 设置项 | 入门示例 | 本频道实际生产参考 |
|---|---|---|
| Provider ID | local_basalt_ep35 | local_basalt_128 |
| Base URL | http://127.0.0.1:18098/v1 | 相同 |
| API协议 | OpenAI Chat Completions | 相同 |
| Model ID | qwen4-35b-basalt | 相同 |
| 显示名称 | Qwen4 Local | Qwen4 35B Basalt |
| 上下文窗口 | 后端稳定支持32768后填写32768 | 262144 |
| 最大输出Token | 2048（起步示例） | 32768 |
| 输入类型 | 先只选择文本 | 文本、图片 |
| API凭据 | 按本地服务鉴权要求填写 | 本机使用凭据引用 |

注意三个关键点：

- 模型ID必须与 `/v1/models` 返回一致；Base URL通常包含 `/v1`，不要重复拼接完整的 `/chat/completions`。
- DSH上下文和输出上限必须与后端匹配。8K API测试完成后，建议先让后端稳定支持32K，再填上表中的入门值。系统提示、工具定义、历史消息与输出都会占用上下文。
- 若本地端点未鉴权但DSH要求凭据，核查该版本是否允许无鉴权或本地占位值；不确定时给Basalt配置独立本地密钥，再在DSH中录入同一密钥。**不要使用真实DeepSeek云端API Key充当本地凭据。**

保存后新建专用测试会话，从模型选择器明确选择Qwen4 Local。先发一个简单问题，再结合DSH日志或Basalt控制台确认请求确实经过本地服务，不能只看模型名称或AI自己的说法。

## 四、完成第一个真正可验收的任务

模型会聊天并不等于能干活。第一个任务无需视频制作，先做一个可以独立验证的文件统计任务即可。

### 4.1 准备测试数据

在自行选定的空目录（不要使用包含私人文件的目录）创建input和output两个子目录。在PowerShell进入该空目录后执行：

```powershell
New-Item -ItemType Directory -Path input,output
@'
项目,数量,单价
A,2,15
B,3,10
C,1,40
'@ | Set-Content -Encoding UTF8 input/orders.csv
```

用DSH打开该测试目录，选择本地模型，交代任务：

```text
读取当前工作区 input/orders.csv 中的全部订单。
计算每个项目的金额（数量×单价）、总数量和总金额，
在 output/report.md 中生成中文统计报告，列出计算明细和总计。

只允许读取 input/orders.csv、创建 output/report.md。
不修改输入，不访问工作区之外的文件，不联网。
完成写入后重新读取报告进行检查。
返回实际交付路径和验收结果；失败则停止说明原因，
不要用一句“已完成”代替真实文件。
```

### 4.2 独立验收

打开 `output/report.md`，对照：

| 项目 | 正确结果 |
|---|---:|
| A金额 | 30 |
| B金额 | 30 |
| C金额 | 40 |
| 总数量 | 6 |
| 总金额 | 100 |

另检查：

- [ ] 报告文件确实存在，计算正确。
- [ ] 输入CSV未被修改。
- [ ] DSH会话留下实际读取、写入和复查工具记录。
- [ ] Basalt收到本地推理请求。
- [ ] 未出现未经授权的网络访问或文件操作。

如果只在聊天窗口回答了正确数字却没有创建文件，不算工作任务通过。如果工具调用失败，先检查工作区权限、API协议与上下文，再决定是否换模型。

## 五、把成功的方法固化为自己的Skill

我不建议一开始就大量下载别人的Skill，也不建议马上搭建复杂多智能体系统。

一个能重复完成的单智能体任务，往往就是很好的Skill起点。将成熟方法拆成明确的输入、执行步骤、禁止操作、输出与验收规则，然后让AI在新会话中独立复用。

上面的统计任务，可以在测试项目目录创建：

```text
.dsh/
└── skills/
    └── order-report/
        └── SKILL.md
```

下面是原创最小教学示例。它不是我频道的正式视频制作或YouTube上传Skill，也未在所有DSH版本中独立实测。

```markdown
---
name: order-report
description: 读取测试工作区的订单CSV，生成经过验收的统计报告。
---

# 订单统计报告

## 输入
input/orders.csv（列：项目、数量、单价）

## 输出
output/report.md

## 步骤
1. 检查输入是否存在、列名是否符合要求。
2. 逐行计算数量乘单价，计算总数量与总金额。
3. 写入中文Markdown报告。
4. 重新读取报告，独立复算并核验输入未修改。
5. 返回文件路径、检查结果和异常；存在错误则停止。

## 约束
只在当前测试目录内读写，不联网、不覆盖输入，
不执行删除或未经授权的外部操作。
已有输出时先确认是否覆盖。
```

根据DSH版本刷新或重新打开工作区，确认Skill被发现。另开新会话，明确要求加载 `order-report` Skill，使用同一份测试输入重新执行。为避免覆盖，先自己备份并清理第一轮测试输出，或使用另一份相同输入的独立测试目录。

只有新会话独立复用也成功、验收全部通过，才说明这一Skill具备初步复用能力。更复杂的生产Skill还需要版本管理、不同样例回归、失败退出、人工授权和独立验收。

**安全提醒：** Skill可能包含脚本和操作要求。安装其他人发布的Skill前，必须审查网络请求、文件写入、凭据访问和Shell命令，不要开放整个硬盘或账号权限。

## 六、真实生产案例：16GB本地AI能干什么？

以下来自16GB AI LAB截至2026年12月27日的研究与历史任务记录。

| 案例 | 使用环境 | 实际结果 |
|---|---|---|
| [EP25：真实YouTube上传](https://www.youtube.com/watch?v=mk1oCR6IZw8) | DSH + 本地Qwen + youtube-publish | Skill执行416.1秒，完整任务约11分05秒，完成私享上传与核验 |
| [EP26：完整视频生产](https://www.youtube.com/watch?v=qu9SiA32bJI) | DSH + 本地Qwen + 制作及上传Skill | 12分17秒成片，制作约28分钟，另用约10分钟完成上传 |
| EP29：云端/本地上传复盘 | 同一DSH、同一上传Skill | DeepSeek约30分43秒，本地Qwen约18分钟，均完成私享上传 |
| V3.1.0视频制作Skill验收 | DSH + 本地Qwen | 通过有条件验收，保留人工审片 |
| EP34：3D沙漏 | DSH + 本地Qwen | 完成3D动态网页V0，保留质量改进空间 |

EP25的416.1秒是Skill阶段，不是完整总耗时；技术执行零人工干预不包括人的审片、账号授权和最终发布决策。

EP26的机器质量验收为11项PASS、0项FAIL、1项REVIEW_REQUIRED。不能把仍需复核的语音内容直接记为全部通过。

EP29两条历史任务使用同一上传Skill及相同视频、发布素材：

| 项目 | 云端DeepSeek API | 本地Qwen |
|---|---:|---:|
| 完整任务耗时 | 1843秒 | 1080.143秒 |
| 外部大模型API费用 | 估算约¥1.30 | ¥0 |

**这不是严格控制实验。** 本地任务复用了部分准备工作和此前会话，不能据此得出本地模型比云端更快的结论。费用为历史任务记录，云端估算未与官方账单逐笔核对；本地外部大模型API费为零，不等于没有电费、硬件折旧、网络服务费和人工成本。

## 七、为什么我仍保留云端AI？

DSH不会自动弥补本地模型的推理不足。实际遇到过工具调用格式异常、反复读文件、长输出截断、上传界面状态异常，以及AI自称成功但真实结果还需要整改。

所以我采用的是混合生产体系，而不是追求所有任务都由本地模型完成：

| 资源 | 我的主要使用方式 |
|---|---|
| Codex（我目前采用20美元/月订阅方案） | 研究、策划、复杂判断、工程支持与审查 |
| DeepSeek API + DSH | Skill开发、复杂工程、排错及困难任务 |
| 本地Qwen + DSH | 已验证的成熟Skill、重复性生产任务 |

这只是个人工作分工，不是工具能力排名或订阅价格、额度承诺。

本地模型也不意味着整个工作流完全离线。DSH辅助模型路由、自动标题等功能及日志设置都要复核；语音服务、YouTube和联网工具可能使用外部服务。如需离线处理敏感资料，应关闭未授权的辅助云端调用、网络工具和日志上传配置，并验证实际网络行为，不确定时先不要处理敏感文件。

## 八、常见问题与排错

| 现象 | 优先检查 |
|---|---|
| Basalt启动失败 | GPU架构、驱动、CUDA/cuBLAS运行库、模型格式及版本兼容性 |
| 显存或内存不足 | 关闭其他大模型，单并发，缩短上下文；必要时换更小的模型或量化 |
| DSH找不到模型 | 先访问 /v1/models；检查端口、Base URL、模型ID、凭据 |
| 401/403 | 确认本地API鉴权一致，不混用云端Key |
| 能聊天但不能调用工具 | 检查端点tool calling支持、模型模板和协议、工作区授权；用小任务测试 |
| 对话过长、反复循环 | 缩小任务范围，分阶段验收，新开会话；核查上下文压缩与输出限制 |
| 找不到Skill | 确认工作区、目录名、SKILL.md及版本对应的发现规则 |
| AI说完成但没有文件 | 按实际输出路径检查，未交付不算成功 |
| 更换版本后生产失败 | 对照旧版本与配置，在测试环境排查，必要时返回已验证版本 |

不要在无法通过验收的任务上无限消耗时间和Token。明确失败条件，保留日志，再决定修复、换模型或人工接管。

## 九、把本文交给自己的Codex：配置任务指令

不熟悉上述操作的朋友，可以将本文保存为Markdown文件，再连同以下指令交给自己的AI助手。先做环境勘察，确认方案后才安装。

```text
你是我的本地AI生产环境配置助手。

请阅读《16GB AI LAB 本地AI生产力环境搭建指南 V1.0》，
根据我的真实电脑环境制定并执行最小可行方案。

目标：实现通过Harness调用本地模型、读取文件、
生成实际文件并独立验收的工作环境，而不仅是聊天测试。

第一阶段：仅勘察，不修改环境。
1. 检测操作系统、CPU、GPU架构、显存、可用内存、SSD空间、
   NVIDIA驱动、现有推理服务与Harness。
2. 核查官方文档、安装包与模型兼容性，给出安装方案、
   下载大小、预计资源需求、需修改的文件与回退方式。
3. 已有可用推理服务优先复用。非Blackwell显卡不要强行
   照搬Basalt方案，选择适合现有硬件的替代引擎。
4. 等我确认后进入第二阶段。

第二阶段：最小化部署。
1. 只用官方项目、经过核实的模型来源。
2. 固定并记录软件及模型版本，不盲目升级现有环境。
3. 不覆盖已有配置，使用独立测试目录；默认只监听127.0.0.1。
4. 启动服务，验证health、models及chat/completions。
5. 通过兼容API接入DSH，确认模型请求真正走本地服务。
6. 检查辅助模型、网络与权限，不读取或输出真实密钥。

第三阶段：验证真实任务。
按本文订单CSV统计任务创建测试输入，使本地AI生成
实际report.md，独立检查计算与输入文件完整性。
再创建最小Skill，在新会话中独立复用一次。
保留执行日志和资源占用记录。

禁止：未经授权安装系统软件、删除或覆盖生产文件、
将服务暴露公网、发布内容、调用付费云端模型或读取私人资料。
需要上述操作时先询问我。

最终交付：硬件与版本清单、脱敏配置、测试输入与实际产物、
验收报告、资源占用与费用说明、常见问题及回退方法。
不可解决的兼容性问题或验收错误出现时停止，不无限重试。
```

## 十、结语：从部署模型，到建立自己的生产环境

部署成功只是第一步。真正产生价值的，是逐步建立自己的工作方法，让本地模型可以调用工具、完成任务、留下可验收成果，再把经过验证的经验固化成Skill。

我会继续在16GB AI LAB记录真实的成功与失败，不只研究本地AI每秒能生成多少Token，更研究它在普通电脑上究竟能解决哪些实际问题。

**不堆硬件，不迷信跑分，用普通电脑探索AI能力极限。**

---

## 资料来源与版本说明

- 热度数据：EP35研究于2026年12月27日19:46（北京时间）记录的[GitHub仓库API](https://api.github.com/repos/deepseek-ai/deepseek-harness)快照为300,965 Star、37,940 Fork。该数据是时点记录，不代表性能排名或现在的精确值。
- DSH架构、模型接入与开发者预览说明：[官方仓库](https://github.com/deepseek-ai/deepseek-harness)、[模型配置指南](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/guide/providers.md)。
- Basalt参考：[0.7.3发布说明](https://github.com/jesdga95/basalt/releases/tag/v0.7.3)、[对应版本使用说明](https://github.com/jesdga95/basalt/blob/v0.7.3/README.md)、[配置参考](https://github.com/jesdga95/basalt/blob/v0.7.3/docs/configuration/index.md)。
- 模型包：[Hugging Face模型卡及下载文件](https://huggingface.co/jesdga/Qwen4-35B-A3B-Basalt)。
- 生产案例：16GB AI LAB EP35历史研究资料、EP25/26/29/34实验与验收记录。公开视频链接与实验当时的私享上传状态属于不同时间点。
- 本文新手配置、PowerShell示例与订单统计Skill是依据官方文档设计的教学方案，未在读者硬件上执行，不宣称一键安装或全平台实测。本频道既有生产记录与本文新增教学样例须分别理解。

