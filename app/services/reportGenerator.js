/**
 * 利润报表生成器
 * 支持日报、周报、月报，以及CSV/JSON导出
 */

import prisma from "../db.server.js";

class ReportGenerator {
  constructor(shopDomain) {
    this.shopDomain = shopDomain;
  }

  /**
   * 生成利润总览报表
   */
  async generateProfitReport(startDate, endDate, options = {}) {
    const { groupBy = "day", currency = "USD" } = options;

    const orders = await prisma.orderProfit.findMany({
      where: {
        shopDomain: this.shopDomain,
        orderDate: {
          gte: new Date(startDate),
          lte: new Date(endDate),
        },
      },
      orderBy: { orderDate: "asc" },
    });

    // 按时间分组
    const grouped = this.groupByPeriod(orders, groupBy);

    // 计算每个时间段的汇总
    const periods = Object.entries(grouped).map(([period, periodOrders]) => {
      const totalRevenue = sum(periodOrders, "revenue");
      const totalProductCost = sum(periodOrders, "productCost");
      const totalShippingCost = sum(periodOrders, "shippingCost");
      const totalPlatformFee = sum(periodOrders, "platformFee");
      const totalPaymentFee = sum(periodOrders, "paymentFee");
      const totalAdCost = sum(periodOrders, "adCost");
      const totalOtherCost = sum(periodOrders, "otherCost");
      const totalRefunds = sum(periodOrders, "refunds");

      const totalCost =
        totalProductCost +
        totalShippingCost +
        totalPlatformFee +
        totalPaymentFee +
        totalAdCost +
        totalOtherCost;

      const netProfit = totalRevenue - totalCost;
      const profitMargin = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;

      return {
        period,
        orderCount: periodOrders.length,
        revenue: round(totalRevenue),
        refunds: round(totalRefunds),
        productCost: round(totalProductCost),
        shippingCost: round(totalShippingCost),
        platformFees: round(totalPlatformFee + totalPaymentFee),
        adCost: round(totalAdCost),
        otherCost: round(totalOtherCost),
        totalCost: round(totalCost),
        netProfit: round(netProfit),
        profitMargin: round(profitMargin),
        avgOrderValue: round(totalRevenue / (periodOrders.length || 1)),
        avgOrderProfit: round(netProfit / (periodOrders.length || 1)),
      };
    });

    // 全局汇总
    const totalSummary = {
      totalOrders: orders.length,
      totalRevenue: round(sum(orders, "revenue")),
      totalCost: round(
        sum(orders, "productCost") +
        sum(orders, "shippingCost") +
        sum(orders, "platformFee") +
        sum(orders, "paymentFee") +
        sum(orders, "adCost") +
        sum(orders, "otherCost")
      ),
      totalProfit: round(sum(orders, "netProfit")),
      avgProfitMargin: round(
        orders.length > 0
          ? (sum(orders, "netProfit") / sum(orders, "revenue")) * 100
          : 0
      ),
      currency,
    };

    // 成本结构占比分析
    const costStructure = {
      productCost: {
        amount: round(sum(orders, "productCost")),
        percentage: round(
          (sum(orders, "productCost") / (totalSummary.totalCost || 1)) * 100
        ),
      },
      shippingCost: {
        amount: round(sum(orders, "shippingCost")),
        percentage: round(
          (sum(orders, "shippingCost") / (totalSummary.totalCost || 1)) * 100
        ),
      },
      platformFees: {
        amount: round(sum(orders, "platformFee") + sum(orders, "paymentFee")),
        percentage: round(
          ((sum(orders, "platformFee") + sum(orders, "paymentFee")) /
            (totalSummary.totalCost || 1)) *
            100
        ),
      },
      adCost: {
        amount: round(sum(orders, "adCost")),
        percentage: round(
          (sum(orders, "adCost") / (totalSummary.totalCost || 1)) * 100
        ),
      },
    };

    return {
      reportType: "profit_report",
      dateRange: { startDate, endDate },
      groupBy,
      currency,
      summary: totalSummary,
      costStructure,
      periods,
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * 生成商品利润排行
   */
  async generateProductProfitRanking(startDate, endDate, limit = 20) {
    const orders = await prisma.orderProfit.findMany({
      where: {
        shopDomain: this.shopDomain,
        orderDate: {
          gte: new Date(startDate),
          lte: new Date(endDate),
        },
      },
    });

    // 从订单明细中聚合商品级别利润
    // 这里简化处理，实际可以存储line item级别利润
    const productCosts = await prisma.productCost.findMany({
      where: { shopDomain: this.shopDomain },
    });

    const productMap = new Map();
    productCosts.forEach((pc) => {
      productMap.set(pc.productId, {
        title: pc.productTitle,
        purchaseCost: pc.purchaseCost,
        shippingCost: pc.shippingCost,
        currency: pc.costCurrency,
        totalSold: 0,
        totalRevenue: 0,
        totalCost: 0,
        totalProfit: 0,
      });
    });

    return {
      reportType: "product_ranking",
      dateRange: { startDate, endDate },
      products: Array.from(productMap.values())
        .sort((a, b) => b.totalProfit - a.totalProfit)
        .slice(0, limit),
    };
  }

  /**
   * 导出为CSV格式
   */
  async exportToCSV(startDate, endDate) {
    const orders = await prisma.orderProfit.findMany({
      where: {
        shopDomain: this.shopDomain,
        orderDate: {
          gte: new Date(startDate),
          lte: new Date(endDate),
        },
      },
      orderBy: { orderDate: "asc" },
    });

    const headers = [
      "订单号",
      "日期",
      "收入",
      "退款",
      "采购成本",
      "运费成本",
      "平台佣金",
      "支付手续费",
      "广告成本",
      "其他成本",
      "总成本",
      "净利润",
      "利润率(%)",
      "币种",
    ];

    const rows = orders.map((o) => [
      o.orderNumber,
      o.orderDate.toISOString().split("T")[0],
      o.revenue,
      o.refunds,
      o.productCost,
      o.shippingCost,
      o.platformFee,
      o.paymentFee,
      o.adCost,
      o.otherCost,
      round(
        o.productCost +
          o.shippingCost +
          o.platformFee +
          o.paymentFee +
          o.adCost +
          o.otherCost
      ),
      o.netProfit,
      o.profitMargin,
      o.currency,
    ]);

    // BOM + CSV内容
    const csvContent =
      "\uFEFF" +
      headers.join(",") +
      "\n" +
      rows.map((row) => row.join(",")).join("\n");

    return csvContent;
  }

  /**
   * 导出为JSON格式
   */
  async exportToJSON(startDate, endDate) {
    const report = await this.generateProfitReport(startDate, endDate);
    return JSON.stringify(report, null, 2);
  }

  /**
   * 按时间段分组
   */
  groupByPeriod(orders, groupBy) {
    const grouped = {};

    orders.forEach((order) => {
      let key;
      const date = new Date(order.orderDate);

      switch (groupBy) {
        case "day":
          key = date.toISOString().split("T")[0];
          break;
        case "week": {
          const weekStart = new Date(date);
          weekStart.setDate(date.getDate() - date.getDay());
          key = weekStart.toISOString().split("T")[0];
          break;
        }
        case "month":
          key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
          break;
        case "year":
          key = String(date.getFullYear());
          break;
        default:
          key = date.toISOString().split("T")[0];
      }

      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(order);
    });

    return grouped;
  }
}

function sum(arr, field) {
  return arr.reduce((s, item) => s + (item[field] || 0), 0);
}

function round(num) {
  return parseFloat(num.toFixed(2));
}

export default ReportGenerator;
