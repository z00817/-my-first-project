# Shopify 订单利润计算器插件

一个功能完整的 Shopify 订单利润计算器插件，帮助商家实时追踪每笔订单的利润和成本结构。

## 功能特性

- 📊 **实时利润计算** - 自动计算每笔订单的采购成本、运费、平台佣金、支付手续费和广告成本
- 💱 **多币种支持** - 支持 30+ 种货币自动换算
- 🛒 **商品成本管理** - 为每个商品/变体配置采购成本和运费
- 📈 **广告花费录入** - 支持录入广告支出，按多种策略分摊成本
- 📋 **利润报表** - 按日/周/月生成利润趋势和成本结构分析
- 📥 **数据导出** - 支持 CSV/JSON 格式导出报表数据

## 快速开始

### 1. 环境要求

- Node.js >= 18.0.0
- MySQL >= 5.7
- Shopify 合作伙伴账户

### 2. 安装与配置

```bash
# 克隆或下载项目
cd shopify-profit-calculator

# 安装依赖
npm install

# 配置环境变量
cp .env.example .env
# 编辑 .env 文件，填入您的 API 凭证和数据库配置

# 初始化数据库
npx prisma generate
npx prisma migrate dev --name init
```

### 3. 创建 Shopify 应用

1. 访问 [Shopify 合作伙伴后台](https://partners.shopify.com/)
2. 创建新应用，获取 API 密钥和密钥密码
3. 配置应用 URL 和重定向 URL
4. 设置权限范围：`read_orders,write_orders,read_products,write_products,read_reports`

### 4. 运行开发服务器

```bash
npm run dev
```

### 5. 部署

详细部署说明请参考 [DEPLOYMENT.md](./DEPLOYMENT.md)

## 项目结构

```
shopify-profit-calculator/
├── app/
│   ├── routes/              # Remix 路由
│   │   ├── app.profit-calculator.jsx   # 利润计算仪表盘
│   │   └── api.profit-calculate.js      # API 端点
│   ├── components/          # React 组件
│   ├── services/            # 业务逻辑服务
│   │   ├── profitCalculator.js          # 利润计算引擎
│   │   ├── currencyConverter.js         # 多币种换算
│   │   └── reportGenerator.js           # 报表生成
│   ├── models/              # 数据模型
│   ├── root.jsx             # 根组件
│   ├── shopify.server.js    # Shopify 应用配置
│   └── db.server.js         # 数据库连接
├── prisma/
│   └── schema.prisma        # Prisma 数据库模式
├── package.json
├── .env.example
├── DEPLOYMENT.md            # 部署指南
├── USAGE.md                 # 使用说明
└── README.md
```

## 主要功能模块

### 利润计算引擎 (`app/services/profitCalculator.js`)

- 采购成本计算（按商品配置）
- 运费成本计算（按件/重量/固定）
- 平台佣金计算（支持自定义规则）
- 广告成本分摊（日均/收入加权/订单均摊）
- 净利润汇总和利润率计算

### 多币种换算 (`app/services/currencyConverter.js`)

- 实时汇率获取（免费 API）
- 内存缓存 + 数据库持久化
- 批量转换支持
- 30+ 种货币支持

### 报表生成器 (`app/services/reportGenerator.js`)

- 利润总览报表（按日/周/月）
- 成本结构分析
- CSV/JSON 导出
- 商品利润排行

## 部署到 Shopify 后台

1. **准备环境**
   - 部署应用到生产服务器（确保使用 HTTPS）
   - 配置生产环境数据库
   - 设置生产环境变量

2. **在 Shopiy 后台安装**
   - 将应用 URL 和重定向 URL 配置到 Shopify 合作伙伴后台
   - 在测试商店中安装应用进行验证
   - 测试所有功能正常后，可以提交应用商店审核

3. **启用与测试**
   - 在 Shopify 后台的「应用」菜单中找到本应用
   - 点击进入应用
   - 配置商品成本、录入广告花费
   - 查看利润报表

详细步骤请查看 [DEPLOYMENT.md](./DEPLOYMENT.md)

## 使用说明

### 1. 配置商品成本

- 进入「成本管理」页面
- 为每个商品设置采购成本和运费
- 支持为不同变体设置不同成本

### 2. 录入广告花费

- 进入「广告管理」页面
- 录入各平台每日广告支出
- 或配置自动同步（高级功能）

### 3. 查看利润报表

- 进入「利润报表」页面
- 选择日期范围和时间维度
- 查看利润趋势和成本分析

详细使用教程请查看 [USAGE.md](./USAGE.md)

## 技术栈

- **框架**: Remix (基于 React)
- **UI 组件**: Shopify Polaris
- **数据库 ORM**: Prisma
- **数据库**: MySQL
- **Shopify API**: Shopify App Remix

## 利润计算公式

```
净利润 = 有效收入 - 总成本

有效收入 = 订单总价 - 退款金额

总成本 = 采购成本
         + 运费成本
         + 平台佣金
         + 支付手续费 (默认 2.9% + $0.30)
         + 广告成本（按日均 / 收入加权分摊）
         + 其他成本

利润率 = (净利润 / 有效收入) × 100%
```

## 常见问题

**Q: 应用支持哪些货币？**  
A: 支持 30+ 种主流货币，包括 USD、EUR、GBP、CNY、JPY 等。

**Q: 广告成本如何分摊？**  
A: 支持三种分摊策略：日均分摊、收入加权分摊、订单均摊。

**Q: 数据安全吗？**  
A: 所有数据存储在您自己的数据库中，应用不会将数据发送到第三方服务器。

## 技术支持

如有问题，请：
1. 查看 [使用说明](./USAGE.md)
2. 查看 [部署指南](./DEPLOYMENT.md)
3. 联系开发团队

## 许可证

本项目仅供学习和个人使用。

---

**版本**: 1.0.0  
**最后更新**: 2024-01-15
