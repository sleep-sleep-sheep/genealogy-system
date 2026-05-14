# PostgreSQL 初始化说明

当前程序只连接 PostgreSQL，不再使用内存模拟数据。

## 1. 确认连接信息

你提供的服务地址是：

```text
172.20.53.66:5432
```

默认脚本会使用：

```text
数据库：genealogy_db
用户：postgres
```

如果你的用户名不是 `postgres`，运行脚本时传入 `-User`。

## 2. 安装 psql 客户端

Windows 需要能在 PowerShell 中执行：

```powershell
psql --version
```

如果提示找不到命令，请安装 PostgreSQL 客户端，或把 PostgreSQL 的 `bin` 目录加入 PATH。

## 3. 初始化数据库

在项目根目录运行：

```powershell
powershell -ExecutionPolicy Bypass -File scripts/init-postgres.ps1
```

如果用户名不是默认值：

```powershell
powershell -ExecutionPolicy Bypass -File scripts/init-postgres.ps1 -User 你的用户名
```

如果密码不想交互输入：

```powershell
powershell -ExecutionPolicy Bypass -File scripts/init-postgres.ps1 -Password 你的密码
```

脚本会自动完成：

- 连接 PostgreSQL 服务
- 创建 `genealogy_db` 数据库
- 执行 `sql/schema.sql`
- 生成 `.env`

## 4. 启动程序

```powershell
scripts/run-app.bat
```

打开：

```text
http://localhost:5173
```

然后先注册账号，再创建族谱和成员。
