# 快速入门指南

## 项目已创建完成！

您的 Shopify 订单利润计算器插件已经整理完毕，位于 `C:\Users\29561\Desktop\shopify-profit-calculator` 目录。

## 📁 项目结构概览

```
shopify-profit-calculator/
├── 📄 README.md              # 项目说明文档
├── 📄 QUICKSTART.md          # 本文档 - 快速入门
├── 📄 DEPLOYMENT.md          # 详细部署指南
├── 📄 USAGE.md               # 详细使用说明
├── 📄 package.json           # 项目依赖配置
├── 📄 .env.example           # 环境变量模板
├── 📄 prisma/schema.prisma   # 数据库模型
└── 📄 app/                   # 应用源代码
    ├── routes/               # 页面和API路由
    ├── services/             # 核心业务逻辑
    ├── root.jsx              # 根组件
    ├── shopify.server.js     # Shopify配置
    └── db.server.js          # 数据库连接
```

## 🚀 快速开始（3步走）

### 第1步：安装依赖和初始化

```bash
# 进入项目目录
cd C:\Users\29561\Desktop\shopify-profit-calculator

# 安装依赖
npm install

# 复制环境变量模板
copy .env.example .env
```

### 第2步：配置环境变量

编辑 `.env` 文件，填入您的信息：

```env
# Shopify 应用凭证（从合作伙伴后台获取）
SHOPIFY_API_KEY=your_api_key
SHOPIFY_API_SECRET=your_api_secret
SCOPES=read_orders,write_orders,read_products,write_products,read_reports
HOST=https://your-app-domain.myshopify.io

# 数据库配置
DATABASE_URL=mysql://用户名:密码@localhost:3306/shopify_profit_calculator
```

### 第3步：启动开发服务器

```bash
# 初始化数据库
npx prisma generate
npx prisma migrate dev --name init

# 启动开发服务器
npm run dev
```

## 🛠️ 获取 Shopify API 凭证

1. 访问 [Shopify 合作伙伴后台](https://partners.shopify.com/)
2. 登录或注册账户
3. 点击「应用」→「创建应用」
4. 选择「公共应用」或「自定义应用」
5. 填写应用信息：
   - 应用名称：订单利润计算器
   - 应用 URL：`https://localhost:3000`（开发时）
   - 重定向 URL：`https://localhost:3000/auth/callback`
6. 保存后，在「API 凭证」页面获取 API 密钥和密钥密码

## 🔗 如何上传到 Shopify 后台

### 方式1：开发测试模式（本地）

1. 确保本地开发服务器正在运行（`npm run dev`）
2. 在浏览器访问 `https://localhost:3000`
3. 点击「登录 Shopify」
4. 选择您的开发商店
5. 安装应用

### 方式2：生产部署（正式使用）

1. 将代码部署到支持 Node.js 的服务器（如 Shopify App Platform、Vercel、Heroku 等）
2. 在 Shopify 合作伙伴后台更新应用 URL 和重定向 URL
3. 访问生产环境的应用 URL
4. 在您的正式商店中安装应用

详细部署步骤请参考 [DEPLOYMENT.md](./DEPLOYMENT.md)

## 🧪 如何测试

1. **安装应用后**，在 Shopify 后台的「应用」菜单中找到「订单利润计算器」
2. **配置商品成本**：
   - 进入「成本管理」页面
   - 为商品设置采购成本和运费
3. **录入广告花费**（可选）：
   - 进入「广告管理」页面
   - 添加广告支出记录
4. **查看利润报表**：
   - 进入「利润报表」页面
   - 选择日期范围
   - 点击「计算」查看结果
5. **导出数据**：点击「导出 CSV」下载报表数据

## ✅ 如何启用

### 在 Shopify 后台启用

1. 登录 Shopify 后台
2. 点击左侧菜单的「应用」
3. 找到「订单利润计算器」并点击
4. 应用打开后，就可以正常使用了

### 设置权限（首次安装时）

首次安装时，需要授权应用访问以下权限：
- 读取订单
- 写入订单
- 读取商品
- 写入商品
- 读取报表

## 📚 更多文档

- **[README.md](./README.md)** - 完整的项目介绍
- **[DEPLOYMENT.md](./DEPLOYMENT.md)** - 详细的部署指南
- **[USAGE.md](./USAGE.md)** - 详细的使用说明和功能介绍

## 💡 核心功能速览

| 功能 | 说明 |
|------|------|
| 利润计算 | 自动计算每笔订单的采购成本、运费、佣金、广告成本等 |
| 多币种 | 支持30+种货币，自动汇率换算 |
| 成本管理 | 为每个商品配置采购成本和运费 |
| 广告分摊 | 支持多种广告成本分摊策略 |
| 报表分析 | 利润趋势、成本结构分析、商品利润排行 |
| 数据导出 | 支持 CSV/JSON 格式导出 |

## ❓ 常见问题

**Q: 数据库用什么？**  
A: 项目配置使用 MySQL，您可以在 `.env` 中修改为其他数据库（如 PostgreSQL）。

**Q: 需要 Shopify Plus 吗？**  
A: 不需要，标准 Shopify 商店即可使用。

**Q: 数据会上传到第三方吗？**  
A: 不会，所有数据存储在您自己的数据库中。

**Q: 可以免费使用吗？**  
A: 这是开源代码，您可以免费使用，但需要自己部署和维护。

## 📞 需要帮助？

如果遇到问题：
1. 查看 [DEPLOYMENT.md](./DEPLOYMENT.md) 详细部署指南
2. 查看 [USAGE.md](./USAGE.md) 详细使用说明
3. 检查应用日志排查错误

---

**祝您使用愉快！如有问题，请参考详细文档。**
