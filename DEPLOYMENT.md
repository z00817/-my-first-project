# Shopify 订单利润计算器插件 - 部署指南

## 项目概述

这是一个完整的 Shopify 订单利润计算器插件，支持实时利润计算、多币种换算、成本分析和报表导出功能。

## 系统要求

- Node.js 18.0 或更高版本
- MySQL 数据库 5.7 或更高版本
- Shopify 合作伙伴账户
- 有效的 Shopify 开发商店

## 1. 项目初始化

### 1.1 安装依赖

```bash
cd shopify-profit-calculator
npm install
```

### 1.2 配置环境变量

复制 `.env.example` 文件并创建 `.env` 文件：

```bash
cp .env.example .env
```

编辑 `.env` 文件，填入以下信息：

```env
# Shopify App Configuration
SHOPIFY_API_KEY=your_api_key
SHOPIFY_API_SECRET=your_api_secret
SCOPES=read_orders,write_orders,read_products,write_products,read_reports
HOST=https://your-app-domain.myshopify.io
PORT=3000

# Database Configuration
DATABASE_URL=mysql://username:password@localhost:3306/shopify_profit_calculator

# Environment
NODE_ENV=development
```

### 1.3 配置数据库

1. 创建 MySQL 数据库：

```sql
CREATE DATABASE shopify_profit_calculator CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

2. 生成 Prisma 客户端：

```bash
npx prisma generate
```

3. 运行数据库迁移：

```bash
npx prisma migrate dev --name init
```

## 2. 创建 Shopify 应用

### 2.1 登录 Shopify 合作伙伴后台

1. 访问 [Shopify 合作伙伴后台](https://partners.shopify.com/)
2. 登录您的账户
3. 在 "应用" 页面点击 "创建应用"

### 2.2 配置应用

1. **应用类型**：选择 "公共应用" 或 "自定义应用"（根据您的需求）
2. **应用名称**：输入 "订单利润计算器"
3. **应用 URL**：输入您的应用访问地址（例如：`https://your-domain.com`）
4. **重定向 URL**：添加 `https://your-domain.com/auth/callback`

### 2.3 配置权限范围

在 "应用设置" > "权限" 页面，配置以下访问范围：

- 订单：`read_orders`, `write_orders`
- 产品：`read_products`, `write_products`
- 报表：`read_reports`
- 其他：根据需要添加

### 2.4 获取 API 凭证

在 "应用设置" > "API 凭证" 页面，获取：

- API 密钥 (SHOPIFY_API_KEY)
- API 密钥密码 (SHOPIFY_API_SECRET)

将这些信息填入 `.env` 文件中。

## 3. 开发测试

### 3.1 启动开发服务器

```bash
npm run dev
```

### 3.2 在开发商店中测试

1. 在浏览器中访问 `https://localhost:3000`
2. 点击 "登录 Shopify"
3. 选择您的开发商店
4. 安装应用
5. 在 Shopify 后台的 "应用" 菜单中找到并打开 "订单利润计算器"

### 3.3 功能测试

1. **配置商品成本**：
   - 进入 "成本配置" 页面
   - 为每个商品设置采购成本、运费等信息

2. **录入广告花费**：
   - 进入 "广告管理" 页面
   - 录入每日广告支出

3. **计算利润**：
   - 进入 "利润计算" 页面
   - 选择日期范围，点击 "计算"
   - 查看利润报表和成本分析

4. **导出数据**：
   - 在报表页面点击 "导出 CSV"
   - 下载数据进行进一步分析

## 4. 部署到生产环境

### 4.1 构建应用

```bash
npm run build
```

### 4.2 部署到服务器

您可以将应用部署到任何支持 Node.js 的托管平台，如：

- Shopify App Platform
- Vercel
- Heroku
- AWS EC2

### 4.3 配置生产环境

1. 更新 `.env` 文件，使用生产环境配置
2. 确保数据库连接正常
3. 配置 HTTPS 证书
4. 设置域名解析

### 4.4 提交应用审核（可选）

如果您希望将应用发布到 Shopify App Store，需要提交审核：

1. 准备应用截图和说明
2. 配置应用定价（免费/付费）
3. 提交审核申请
4. 等待 Shopify 审核通过

## 5. 常见问题

### 5.1 应用无法安装

- 检查域名是否正确配置
- 确保重定向 URL 正确
- 检查权限范围是否完整

### 5.2 利润计算不正确

- 检查商品成本配置是否正确
- 确认广告花费是否已录入
- 检查汇率设置是否准确

### 5.3 数据同步问题

- 检查网络连接
- 确认 Shopify API 权限是否完整
- 查看应用日志排查错误

### 5.4 性能问题

- 优化数据库查询
- 调整报表查询时间范围
- 考虑使用缓存机制

## 6. 技术支持

如果您在使用过程中遇到问题，请：

1. 查看应用日志
2. 检查 Shopify API 状态
3. 联系开发团队

## 版本历史

- 1.0.0 初始版本
  - 基础利润计算功能
  - 商品成本配置
  - 广告花费管理
  - 利润报表生成
  - CSV 数据导出
