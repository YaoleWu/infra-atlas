# Infra Atlas

[打开学习站](https://yaolewu.github.io/infra-atlas/) · [学习路径](https://yaolewu.github.io/infra-atlas/#paths) · [InfraTech 文章索引](https://yaolewu.github.io/infra-atlas/#articles) · [Notebook](https://yaolewu.github.io/infra-atlas/#notebooks) · [3D 模型对比](https://yaolewu.github.io/infra-atlas/#viewer)

从一个工程问题出发，把 GPU、通信、训练和推理的原理与代码放在一起读。每条学习路径都有导读、按顺序排列的材料和一道验证题。

| 想弄明白的问题 | 从这里开始 |
| --- | --- |
| [长上下文为什么吃显存？](https://yaolewu.github.io/infra-atlas/#paths/1) | 拆开权重、KV Cache 和临时分配，结合 vLLM 显存快照估算增量。 |
| [前缀命中了，首 token 为什么还慢？](https://yaolewu.github.io/infra-atlas/#paths/2) | 读 SGLang 的 RadixAttention 练习，区分排队、读取缓存和计算耗时。 |
| [跨机传 KV 经过哪些设备？](https://yaolewu.github.io/infra-atlas/#paths/7) | 从 GPU 和 PCIe 拓扑读到 GPUDirect，再沿 RDMA 示例追踪完成通知。 |

按 `⌘ K` 或 `Ctrl K` 搜索。可以按课程、Notebook 或在线文章筛选。收藏、阅读历史和主题偏好保存在当前浏览器。

## 课程与来源

| 站内入口 | 主要内容 | 上游仓库与固定版本 |
| --- | --- | --- |
| [InfraTech](https://yaolewu.github.io/infra-atlas/#course/InfraTech) | 推理框架、模型架构、Notebook 与知乎文章索引 | [CalvinXKY/InfraTech · 3e25963](https://github.com/CalvinXKY/InfraTech/tree/3e259637b01b3bdf0ff8421afe162f173af35cc6) |
| [AIInfra](https://yaolewu.github.io/infra-atlas/#course/AIInfra) | 集群、分布式训练和推理加速 | [Infrasys-AI/AIInfra · b97c038](https://github.com/Infrasys-AI/AIInfra/tree/b97c0385ba07a62a717d82a0e7aed2927f12fc35) |
| [AI System](https://yaolewu.github.io/infra-atlas/#course/aisystem-docs) | 芯片、编译器和框架原理 | [Infrasys-AI/aisystem-docs · 167179d](https://github.com/Infrasys-AI/aisystem-docs/tree/167179d9bb7e8e1fb7d6dd877e40bd6fd623ed16) |
| [ai-infra-hpc](https://yaolewu.github.io/infra-atlas/#course/ai-infra-hpc) | CUDA、互联和集合通信 | [jinbooooom/ai-infra-hpc · c068e3a](https://github.com/jinbooooom/ai-infra-hpc/tree/c068e3a8244775f1c448255b49047aa6cfa7f23b) |

[`sources/`](sources) 下的 Git 子模块记录上游提交。[`data/paths.json`](data/paths.json) 存放本站的学习路径与导读。课程目录和关键词索引随站点发布，第一次搜索时才加载关键词索引。

阅读时，浏览器从 `raw.githubusercontent.com` 读取对应提交的正文和图片。Notebook 展示代码及已保存的静态输出，不执行代码。若网络无法访问原始文件，可从阅读页跳转到 GitHub。知乎文章在原站打开，[3D 对比工具](https://calvinxky.github.io/InfraTech/3d_models/) 由 InfraTech 上游在线提供，内容可能随原站更新。

感谢以上项目的作者和贡献者。课程、代码、插图、文章和交互工具的权利与使用条款以各上游项目为准。每套课程提供原仓库入口，每篇收录文档都可查看原文。

## 本地预览

需要 Git、Node.js 24（含 npm）和 Python 3。常规构建直接使用已提交的索引，无需下载课程子模块。

```sh
git clone https://github.com/YaoleWu/infra-atlas.git
cd infra-atlas
npm ci --ignore-scripts --no-audit --no-fund
npm run build
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

打开 [本地预览](http://127.0.0.1:8080/)。发布流程见 [GitHub Actions](.github/workflows/pages.yml)，推送到 `main` 后会校验索引并将 `dist/` 部署到 GitHub Pages。

## 维护索引

只修改导读时，编辑 [`data/paths.json`](data/paths.json) 并运行 `npm run build` 即可。每项的 `ids` 对应 [课程目录](data/catalog.json) 中的文档 ID。

更新课程版本时，请在区分大小写的文件系统上操作。AI System 包含仅大小写不同的文件名。获取四个直接子模块即可。

```sh
git submodule update --init --depth 1 -- sources/InfraTech sources/AIInfra sources/aisystem-docs sources/ai-infra-hpc
```

在目标子模块中检出选定的提交，再用 `git add sources/InfraTech` 等命令暂存版本指针。随后运行以下命令。

```sh
npm run index
npm run build
git diff --stat
```

[索引脚本](scripts/index.py) 通过 GitHub API 读取暂存版本的文件树，逐份比对 Git blob ID 后生成目录和关键词索引。若文档移动，请同步调整学习路径和上方的版本链接。提交时将子模块指针和更新后的索引一起提交。
