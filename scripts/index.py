"""Refresh public metadata from the pinned upstream trees, never from a directory walk."""
import argparse
from collections import defaultdict
import hashlib
import json
from pathlib import Path
import re
from urllib.parse import unquote
from urllib.request import urlopen

from sources import ROOT, SYSTEM, sources

GROUPS = {
    "InfraTech": {
        "llm_infer": "大模型推理", "models": "模型架构", "deeplearning_framework": "深度学习框架",
        "deepseek_v3": "DeepSeek V3", "multi_lora": "Multi-LoRA", "pytorch_vista": "PyTorch 可视化",
        "rl": "强化学习", "docs": "共享资料",
    },
    "AIInfra": {
        "00Summary": "大模型系统概述", "01AICluster": "AI 计算集群", "02StorComm": "通信与存储",
        "03DockCloud": "容器与云原生", "04Train": "分布式训练", "05Infer": "大模型推理",
        "06AlgoData": "算法与数据", "07Application": "大模型应用", "Others": "扩展阅读", "static": "示例模板",
    },
    SYSTEM: {"01": "AI 系统概述", "02": "硬件体系架构", "03": "AI 编译器",
             "04": "推理系统与引擎", "05": "AI 框架"},
    "ai-infra-hpc": {
        "01chip": "芯片硬件", "02hpc": "高性能计算", "03link": "多机多卡互联", "04storage": "存储",
        "05ccl": "集合通信", "06trainAndInfer": "训练与推理", "07eployment": "模型部署",
        "99industryReport": "行业报告",
    },
}
HPC_SECTIONS = {"01openmp": "OpenMP", "02simd": "SIMD", "05cuda": "CUDA 编程", "01noc": "片上网络",
                "02pcie": "PCIe", "03topo": "拓扑结构", "05gpuDirect": "GPUDirect", "08infiniband": "InfiniBand 与 RDMA",
                "01mpi": "MPI", "02nccl": "NCCL", "llama.cpp": "llama.cpp"}
CODE = {".py": "python", ".cpp": "cpp", ".cu": "cpp", ".c": "c", ".h": "c", ".hpp": "cpp", ".sh": "bash"}
MEDIA = {".jpg", ".jpeg", ".gif", ".png", ".svg", ".webp", ".pdf", ".pptx", ".srt", ".xmind", ".mp4"}
LINK = re.compile(r"\[([^\]]+)\]\(([^)]+)\)")


def heading(text, fallback):
    match = re.search(r"^#{1,3}\s+(.+)", text, re.M)
    if not match:
        return fallback
    title = re.sub(r"\(DONE\)|（DONE）|[*`#]|<[^>]*>", "", match[1], flags=re.I)
    title = LINK.sub(r"\1", title).strip()
    title = re.sub(r"^(?:\d{1,2}(?:[-.]\d+)*[ .、:：]+|🔍|📚)\s*", "", title)
    return title.strip() if 1 < len(title) <= 90 else fallback


def clean_text(text):
    text = re.sub(r"<!--.*?-->|<[^>\n]*>|data:image/[^;]+;base64,\S+", " ", text, flags=re.S)
    return " ".join(LINK.sub(r"\1", text).replace("`", "").replace("**", "").split())


def article_index(text, docs):
    """Use the README's thematic sections, joining links to local exercises by URL."""
    section, lessons, articles = "", {}, {}
    for line in text.splitlines():
        if line.startswith("## "):
            section = re.sub(r"^## [^\w]*", "", line)
        if not line.startswith("|"):
            continue
        links = LINK.findall(line)
        if not links:
            continue
        zhihu = next(((t, u) for t, u in links if u.startswith(("https://zhuanlan.zhihu.com/",
                                                                "https://www.zhihu.com/"))), None)
        if not zhihu:
            continue
        title, url = zhihu
        for label, path in links:
            if not (label.endswith(".ipynb") or path.endswith(".ipynb")):
                continue
            filename = label if label.endswith(".ipynb") else unquote(path).split("/")[-1]
            lesson = next((key for key in docs if key.startswith("InfraTech/") and key.endswith("/" + filename)), None)
            if lesson:
                lessons[url] = lesson
        articles[url] = dict(title=title, url=url, group=section or "配套练习", tag=line.split("|")[2].strip())
    return [dict(item, lesson=lessons.get(url)) for url, item in articles.items()]


def keywords(text):
    # Posting lists have neither the order nor the frequency of the original words.
    clean = clean_text(text).lower()
    english = re.findall(r"[a-z][a-z0-9+#]{1,31}", clean)
    han = re.findall(r"(?=([\u4e00-\u9fff]{2}))", clean)
    return set(english + han)


def build(source_root):
    pins = sources()
    docs, media, search = {}, [], defaultdict(list)
    downloads = {}
    intro = ""
    for name, pin in pins.items():
        root = source_root / name
        groups = GROUPS[name]
        api = f"https://api.github.com/repos/{pin['repo']}/git/trees/{pin['rev']}?recursive=1"
        with urlopen(api, timeout=90) as response:
            tree = json.load(response)
        if tree["truncated"] or tree["sha"] != pin["rev"]:
            raise RuntimeError(f"Bad upstream file list for {name}")
        paths = {e["path"]: e["sha"] for e in tree["tree"] if e["mode"] in ("100644", "100755")}
        prefix = pin["prefix"]
        sections = {}

        def order(path):
            rel = Path(path[len(prefix):])
            group = rel.parts[0][:2] if name == SYSTEM else rel.parts[0]
            n = list(groups).index(group) if group in groups else -1
            return n, (*rel.parts[:-1], "" if rel.stem.lower() == "readme" else rel.name)

        for path in sorted((p for p in paths if p.startswith(prefix)), key=order):
            rel = Path(path[len(prefix):])
            suffix = rel.suffix.lower()
            key = f"{name}/{rel.as_posix()}"
            if suffix not in {".md", ".ipynb", *CODE} or any(part.startswith(".") for part in rel.parts):
                continue
            if name == "AIInfra" and ((rel.parts[0] == "static" and suffix != ".ipynb") or rel.name == "prompt.md"):
                continue
            if name == "ai-infra-hpc" and rel.name == "toc.py":
                continue
            blob = (root / path).read_bytes()
            object_id = hashlib.sha1(f"blob {len(blob)}\0".encode() + blob).hexdigest()
            if object_id != paths[path]:
                raise ValueError(f"File differs from {pin['repo']} at {pin['rev']}: {path}")
            top = rel.parts[0][:2] if name == SYSTEM else rel.parts[0]
            group = groups.get(top, "课程概览")
            depth = 1 if name == SYSTEM else 2
            sub = "/".join(rel.parts[:depth]) if len(rel.parts) > depth and name != "InfraTech" else ""
            text = blob.decode("utf-8-sig", errors="replace")
            if not text.strip():
                continue
            if suffix == ".ipynb":
                cells = json.loads(text)["cells"]
                text = "\n".join("".join(c["source"]) for c in cells)
                title = heading("\n".join("".join(c["source"]) for c in cells if c["cell_type"] == "markdown"), rel.stem)
                kind = "notebook"
                if rel.stem.endswith(("_test", "_test2")):
                    title += " · " + rel.stem.split("_")[-1]
            else:
                title, kind = (rel.name, "code") if suffix in CODE else (heading(text, rel.stem), "article")
                if rel.stem.lower() in ("readme", "index"):
                    if len(rel.parts) == 1:
                        title = "课程总目录"
                    elif title in ("内容介绍", "readme", "README"):
                        title = group + " · 资料索引"
                    if sub:
                        sections[sub] = title
            section = sections.get(sub, "")
            if name == "ai-infra-hpc" and sub:
                section = HPC_SECTIONS.get(rel.parts[1], section)
                if rel.stem.lower() == "readme" and section:
                    title = section
            if name == "InfraTech" and top == "models" and len(rel.parts) == 3 and rel.stem == "README":
                if any(p.startswith(str(rel.parent)+"/") and p.endswith("_architecture.jpg") for p in paths):
                    kind = "model"
                    title = re.sub(r"\s*模型(简介|介绍)$", "", title)
            # Sphinx exports course slides under _downloads/<hash of relative path>/.
            # Check the full path against the pinned tree: different chapters reuse file names.
            if name == SYSTEM:
                for filename in re.findall(r"\]\(\./([^()/#?]+\.pdf)\)", text, re.I):
                    logical = (rel.parent / filename).as_posix()
                    slug = hashlib.md5(logical.encode(), usedforsecurity=False).hexdigest()
                    pdf = f"_downloads/{slug}/{filename}"
                    if pdf in paths:
                        downloads[f"{name}/{logical}"] = f"{name}/{pdf}"
            if key == "InfraTech/README.md":
                intro = text
            for token in keywords(text):
                search[token].append(len(docs))
            docs[key] = dict(id=key, title=title, source=name, group=group, section=section, kind=kind)
        media.extend(f"{name}/{p}" for p in sorted(paths) if Path(p).suffix.lower() in MEDIA
                     and (name != SYSTEM or p.startswith("images/") or p == "_static/logo-square.svg"))
    catalog = {"sources": pins, "docs": list(docs.values()), "media": media,
               "downloads": downloads, "articles": article_index(intro, docs)}
    for name, data in [("catalog", catalog), ("keywords", dict(sorted(search.items())))]:
        with (ROOT / "data" / f"{name}.json").open("w", encoding="utf8") as out:
            json.dump(data, out, ensure_ascii=False, separators=(",", ":"))
            out.write("\n")
    print(f"{len(docs)} documents, {len(media)} media references, {len(search)} terms")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-root", type=Path, default=ROOT / "sources")
    build(parser.parse_args().source_root)
