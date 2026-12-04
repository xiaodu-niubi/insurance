# 安心保 · 智能保险顾问与保险商城

安心保是一个前后端分离的保险项目，将保险产品浏览、家庭成员管理、模拟投保和 AI 保险咨询放在同一个应用中。

项目基于 React、FastAPI 和 LangGraph 构建。用户可以直接浏览产品，也可以向智能顾问描述年龄、职业、预算等需求，获取候选产品与保障方案，并结合保险条款知识库进行咨询。

> 当前投保、支付、保单及理赔流程用于功能演示：支付不收取保费，保单为模拟保单，理赔功能提供报案登记。正式承保、支付及理赔审核仍需对接保险公司。

## 项目预览

### 智能保险顾问

通过对话收集需求，展示产品卡片、推荐理由和保障方案，支持继续追问与调整。

![智能保险顾问：需求分析、产品推荐与方案说明](README/insurance-advisor.png)

### 保险商城

浏览保险产品，按险种、保险公司和预算筛选，并进入家庭保障、保单和理赔服务。

![保险商城：产品列表、筛选与家庭保障入口](README/insurance-mall.png)

## 主要功能

| 模块 | 功能 |
| --- | --- |
| 用户中心 | 注册、登录、退出及登录状态维护 |
| 保险产品 | 产品列表、分类筛选、详情查看、收藏及对比 |
| 家庭保障 | 维护家庭成员资料，投保时选择被保险人 |
| 智能顾问 | 多轮对话、流式回复、候选产品展示及个性化保障建议 |
| 保障方案 | 保存与确认方案，将方案中的产品衔接至模拟投保流程 |
| 条款知识库 | PDF 条款解析、父子分块、向量与关键词混合检索、检索结果重排 |
| 模拟投保 | 保费试算、创建订单、模拟支付及生成模拟保单 |
| 保单与理赔 | 查看保单、登记理赔报案及查询记录 |
| 保险课堂 | 展示基础保险知识内容 |

## 技术栈

| 层次 | 技术 | 用途 |
| --- | --- | --- |
| 前端 | React 18、TypeScript、Vite 6、Ant Design 5 | 商城及智能顾问界面 |
| 后端 | Python、FastAPI、Pydantic、SQLAlchemy | HTTP 接口、业务处理与参数校验 |
| Agent | LangChain、LangGraph、DeepSeek | 对话编排、工具调用、会话状态与方案生成 |
| 数据库 | PostgreSQL 16 | 用户、产品、订单、保单及对话等数据 |
| 检索 | Milvus、BM25 | 稠密向量与关键词混合检索 |
| 向量化 | Ollama、`qwen3-embedding:0.6b` | 将条款和查询文本转换为 1024 维向量 |
| 重排 | 阿里云百炼 / DashScope、`gte-rerank-v2` | 对召回的条款片段重新排序 |
| 文档解析 | MinerU | 解析保险条款 PDF |
| 基础服务 | Docker Compose、etcd、MinIO、Attu | 启动数据库、Milvus 及其依赖，查看向量数据 |

## 项目结构

```text
insurance/
├── agent-service/              # FastAPI 后端、保险顾问 Agent 与 RAG
│   ├── app/                    # 业务模块、Agent、知识库及基础设施
│   ├── data/raw/kb/            # 保险条款 PDF
│   ├── migrations/             # 数据库基础脚本与增量迁移
│   ├── scripts/                # 知识库构建等脚本
│   └── .env.example            # 后端环境变量模板
├── frontend/                   # React 前端
│   ├── src/                    # 页面、组件及接口调用
│   └── package.json            # npm 依赖、开发启动与构建命令
├── deploy/
│   ├── docker-compose.yml      # PostgreSQL、Milvus 及相关基础服务
│   ├── postgres/init/init.sql  # PostgreSQL 首次启动时的初始化 SQL
│   └── milvus/user.yaml        # Milvus 配置，含阿里云模型凭证配置项
├── README/                     # 本文使用的两张项目截图
└── README.md
```

## 本地运行

克隆仓库后，在项目根目录执行以下步骤。前后端分别在本机运行，基础服务由 `deploy/docker-compose.yml` 启动。

### 1. 准备环境

- Python 3.13 与 [uv](https://docs.astral.sh/uv/getting-started/installation/)
- Node.js 22 与 npm
- Docker 与 Docker Compose v2
- [Ollama](https://ollama.com/download)（使用条款知识库时需要）

如果已有 PostgreSQL、Milvus 等服务，可以复用，在后端 `.env` 中填写对应地址。

### 2. 配置模型与阿里云 API Key

**使用阿里云重排前，请先修改 [`deploy/milvus/user.yaml`](deploy/milvus/user.yaml) 中的 `credential.dashscope_apikey.apikey`，填入自己的阿里云百炼 / DashScope API Key。** 当前文件扩展名是 `.yaml`，与 Compose 中的挂载路径一致。

对应配置位置如下，`<你的阿里云 API Key>` 需要自行替换：

```yaml
credential:
  dashscope_apikey:
    apikey: "<你的阿里云 API Key>"

function:
  rerank:
    model:
      providers:
        ali:
          credential: dashscope_apikey
```

这里的阿里云 Key 用于 `gte-rerank-v2` **检索结果重排**；文本**向量化**由本地 Ollama 的 `qwen3-embedding:0.6b` 完成。两者都属于知识库检索流程，但承担不同工作。重排失败时，后端会回退到混合检索。

| 配置 | 位置 | 使用场景 |
| --- | --- | --- |
| `DEEPSEEK_API_KEY`、`CHAT_MODEL` | `agent-service/.env` | 智能顾问对话、推荐及构建知识库时的文本整理；模型名需与账号可用模型一致 |
| `MINERU_TOKEN` | `agent-service/.env` | 构建知识库时解析 PDF；查询已构建的知识库不需要重新解析 |
| `credential.dashscope_apikey.apikey` | `deploy/milvus/user.yaml` | 调用阿里云重排模型 |
| `qwen3-embedding:0.6b` | 本地 Ollama | 知识库入库与查询时的文本向量化 |

真实 Key 仅填写在本地配置中。上传 GitHub 前，确认 `user.yaml` 中保留的是占位值；后端 `.env` 已由忽略规则排除，不应提交。

### 3. 启动基础服务

在项目根目录执行：

```bash
docker compose -f deploy/docker-compose.yml up -d
docker compose -f deploy/docker-compose.yml ps
```

Compose 默认创建名为 `insurance` 的 PostgreSQL 数据库，使用其默认的 `public` schema。账号为 `insurance`，本地示例密码为 `insurance123`。

`deploy/postgres/init/` 中的 SQL 仅在 PostgreSQL **首次使用空数据卷**时执行。已有数据卷不会因为修改 SQL 或重启容器而重新初始化。

**数据库准备：** 当前 `init.sql` 已包含 `002_plan_checkout`，但尚未包含知识库使用的 `rag_documents` 表。使用知识库前，请通过数据库客户端连接 `insurance`，执行 [`003_rag_generations.sql`](agent-service/migrations/versions/003_rag_generations.sql) 补齐。已有数据库应按实际结构核对增量脚本，避免重复导入初始化 SQL；后续补充的完整表结构应同步到初始化脚本。

如果修改了 Compose 中的 `POSTGRES_DB`、`POSTGRES_USER` 或 `POSTGRES_PASSWORD`，后端 `.env` 中的 `DB_NAME`、`DB_USER`、`DB_PASSWORD` 也要对应修改。

Milvus 已经启动后再修改阿里云 Key，需要重启 Milvus 使配置生效：

```bash
docker compose -f deploy/docker-compose.yml restart milvus
```

### 4. 配置并启动后端

进入 `agent-service`，将 `.env.example` 复制为 `.env`：

```powershell
cd agent-service
Copy-Item .env.example .env
```

macOS / Linux 使用 `cp .env.example .env`。已有 `.env` 时直接编辑，保留原有配置。

本机使用 Compose 默认配置时，数据库与 Milvus 的连接信息如下：

```dotenv
DB_HOST=127.0.0.1
DB_PORT=5432
DB_NAME=insurance
DB_USER=insurance
DB_PASSWORD=insurance123
MILVUS_HOST=127.0.0.1
MILVUS_PORT=19530
```

按需填写同一文件中的模型 Key，然后安装依赖并启动：

```bash
uv sync
uv run python -m app.main
```

后端默认地址为 [http://127.0.0.1:8001](http://127.0.0.1:8001)，接口调试页面为 [Swagger UI](http://127.0.0.1:8001/docs)。未配置 DeepSeek Key 时，商城业务仍可启动，智能顾问请求会提示服务不可用。

### 5. 启动前端

新开一个终端，从项目根目录进入 `frontend`：

```bash
cd frontend
npm install
npm run dev
```

打开 [http://127.0.0.1:5173](http://127.0.0.1:5173)，注册账号后体验功能。前端默认将 `/api` 请求代理到 `http://127.0.0.1:8001`。

后端地址不同的情况下，创建 `frontend/.env.local` 并填写以下配置，然后重启前端开发服务：

```dotenv
VITE_BACKEND_HOST=127.0.0.1
VITE_BACKEND_PORT=8001
```

### 6. 准备条款知识库（按需）

基础商城功能不依赖条款向量库。需要体验条款问答时，先安装并启动本地 Ollama，拉取代码使用的向量模型：

```bash
ollama pull qwen3-embedding:0.6b
```

代码默认连接本机 Ollama 服务 `http://127.0.0.1:11434`。确认 PostgreSQL 表结构、Milvus 和模型均已就绪，并完成前述 Key 配置后：

1. 将条款 PDF 放入 `agent-service/data/raw/kb/`，文件名与数据库产品的 `clause_name` 对应。
2. 确认后端 `.env` 已填写 `MINERU_TOKEN` 与 `DEEPSEEK_API_KEY`。
3. 在 `agent-service` 目录执行以下命令，解析产品条款并构建知识库：

```bash
uv run python scripts/ingeat_rag.py
```

脚本名以仓库中的 `ingeat_rag.py` 为准。构建过程会调用 MinerU 和 DeepSeek 服务，并将文本与向量分别保存到 PostgreSQL 和 Milvus；仅有 PostgreSQL 数据并不代表 Milvus 向量数据已就绪。

## 本地访问地址

| 服务 | 默认地址 | 说明 |
| --- | --- | --- |
| 保险商城与智能顾问 | [http://127.0.0.1:5173](http://127.0.0.1:5173) | 前端页面 |
| 后端接口文档 | [http://127.0.0.1:8001/docs](http://127.0.0.1:8001/docs) | 查看接口、参数和响应结构 |
| 后端健康检查 | [http://127.0.0.1:8001/api/health](http://127.0.0.1:8001/api/health) | 检查后端及数据库连接 |
| Attu | [http://127.0.0.1:3000](http://127.0.0.1:3000) | Milvus 数据管理界面 |
| MinIO 控制台 | [http://127.0.0.1:9001](http://127.0.0.1:9001) | Compose 示例账号 `minioadmin`，密码 `minioadmin2026` |

上述地址适用于本机默认端口配置。基础服务运行在其他服务器时，后端连接地址应填写对应服务器 IP。
