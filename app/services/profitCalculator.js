/**
 * 利润计算核心引擎
 * 处理订单成本拆解、佣金计算、利润汇总
 */

import prisma from "../db.server.js";
import CurrencyConverter from "./currencyConverter.js";

class ProfitCalculator {
  constructor(shopDomain, baseCurrency = "USD") {
    this.shopDomain = shopDomain;
    this.baseCurrency = baseCurrency;
    this.converter = new CurrencyConverter(baseCurrency);
  }

  // =============== 采购成本计算 ===============

  /**
   * 获取订单中所有商品的采购成本
   */
  async calculateProductCost(orderLineItems) {
    let totalCost = 0;
    const costBreakdown = [];

    for (const item of orderLineItems) {
      const productCost = await prisma.productCost.findUnique({
        where: {
          shopDomain_productId_variantId: {
            shopDomain: this.shopDomain,
            productId: String(item.product_id),
            variantId: item.variant_id ? String(item.variant_id) : "",
          },
        },
      });

      let unitCost = 0;
      let costCurrency = this.baseCurrency;

      if (productCost) {
        unitCost = productCost.purchaseCost;
        costCurrency = productCost.costCurrency;
      }

      // 币种转换
      let convertedUnitCost = unitCost;
      if (costCurrency !== this.baseCurrency) {
        const result = await this.converter.convert(
          unitCost,
          costCurrency,
          this.baseCurrency
        );
        convertedUnitCost = result.convertedAmount;
      }

      const lineCost = convertedUnitCost * item.quantity;
      totalCost += lineCost;

      costBreakdown.push({
        productId: item.product_id,
        variantId: item.variant_id,
        title: item.title,
        quantity: item.quantity,
        unitCost: convertedUnitCost,
        totalCost: parseFloat(lineCost.toFixed(2)),
        originalCurrency: costCurrency,
        originalUnitCost: unitCost,
      });
    }

    return {
      totalProductCost: parseFloat(totalCost.toFixed(2)),
      breakdown: costBreakdown,
    };
  }

  // =============== 运费成本计算 ===============

  /**
   * 计算订单运费成本
   * 支持多种计算方式：固定运费、按重量、按件数
   */
  async calculateShippingCost(order, shippingConfig = null) {
    // 方式1: 使用商品级别运费累加
    let totalShippingCost = 0;

    if (!shippingConfig || shippingConfig.method === "per_item") {
      for (const item of order.line_items) {
        const productCost = await prisma.productCost.findUnique({
          where: {
            shopDomain_productId_variantId: {
              shopDomain: this.shopDomain,
              productId: String(item.product_id),
              variantId: item.variant_id ? String(item.variant_id) : "",
            },
          },
        });

        if (productCost) {
          let shippingCost = productCost.shippingCost * item.quantity;

          // 币种转换
          if (productCost.costCurrency !== this.baseCurrency) {
            const result = await this.converter.convert(
              shippingCost,
              productCost.costCurrency,
              this.baseCurrency
            );
            shippingCost = result.convertedAmount;
          }

          totalShippingCost += shippingCost;
        }
      }
    }

    // 方式2: 按重量计费
    if (shippingConfig?.method === "by_weight") {
      const totalWeight = order.line_items.reduce((sum, item) => {
        return sum + (item.grams || 0) * item.quantity;
      }, 0);

      const weightKg = totalWeight / 1000;
      totalShippingCost = this.calculateWeightBasedShipping(
        weightKg,
        shippingConfig.weightRates,
        order.shipping_address?.country_code
      );
    }

    // 方式3: 固定运费
    if (shippingConfig?.method === "fixed") {
      totalShippingCost = shippingConfig.fixedAmount || 0;
    }

    return parseFloat(totalShippingCost.toFixed(2));
  }

  /**
   * 按重量阶梯计算运费
   */
  calculateWeightBasedShipping(weightKg, weightRates, countryCode) {
    if (!weightRates || weightRates.length === 0) return 0;

    // 根据目的国选择费率表
    const applicableRates = weightRates.filter(
      (r) => !r.countries || r.countries.includes(countryCode)
    );

    if (applicableRates.length === 0) return 0;

    const rate = applicableRates[0];
    let cost = rate.basePrice || 0;

    if (weightKg > (rate.baseWeight || 0)) {
      const extraWeight = weightKg - (rate.baseWeight || 0);
      cost += extraWeight * (rate.pricePerKg || 0);
    }

    return cost;
  }

  // =============== 平台佣金计算 ===============

  /**
   * 计算Shopify平台各项费用
   */
  async calculatePlatformFees(order) {
    const orderTotal = parseFloat(order.total_price || 0);
    const currency = order.currency || this.baseCurrency;

    // 转换到基础币种
    let orderTotalBase = orderTotal;
    let exchangeRate = 1;

    if (currency !== this.baseCurrency) {
      const result = await this.converter.convert(
        orderTotal,
        currency,
        this.baseCurrency
      );
      orderTotalBase = result.convertedAmount;
      exchangeRate = result.exchangeRate;
    }

    // 获取自定义佣金规则
    const customRules = await prisma.commissionRule.findMany({
      where: { shopDomain: this.shopDomain, isActive: true },
    });

    let platformFee = 0;
    let paymentFee = 0;
    const feeBreakdown = [];

    // Shopify交易佣金（非Shopify Payments时收取）
    const shopifyTransactionRule = customRules.find(
      (r) => r.ruleName === "shopify_transaction"
    );
    if (shopifyTransactionRule) {
      const txFee = this.applyFeeRule(shopifyTransactionRule, orderTotalBase);
      platformFee += txFee;
      feeBreakdown.push({
        name: "Shopify交易佣金",
        amount: txFee,
      });
    }

    // 支付手续费 (Shopify Payments / Stripe等)
    const paymentRule = customRules.find((r) => r.ruleName === "payment_processing");
    if (paymentRule) {
      paymentFee = this.applyFeeRule(paymentRule, orderTotalBase);
    } else {
      // 默认: Shopify Payments标准费率 2.9% + $0.30
      paymentFee = orderTotalBase * 0.029 + 0.3;
    }

    feeBreakdown.push({
      name: "支付手续费",
      amount: parseFloat(paymentFee.toFixed(2)),
    });

    // 其他自定义费用规则
    for (const rule of customRules) {
      if (["shopify_transaction", "payment_processing"].includes(rule.ruleName)) {
        continue;
      }
      const fee = this.applyFeeRule(rule, orderTotalBase);
      platformFee += fee;
      feeBreakdown.push({
        name: rule.ruleName,
        amount: parseFloat(fee.toFixed(2)),
      });
    }

    return {
      platformFee: parseFloat(platformFee.toFixed(2)),
      paymentFee: parseFloat(paymentFee.toFixed(2)),
      totalFees: parseFloat((platformFee + paymentFee).toFixed(2)),
      breakdown: feeBreakdown,
      exchangeRate,
    };
  }

  /**
   * 应用费率规则
   */
  applyFeeRule(rule, amount) {
    switch (rule.feeType) {
      case "percentage":
        return amount * (rule.percentageRate / 100);

      case "fixed":
        return rule.fixedAmount || 0;

      case "percentage_plus_fixed":
        return amount * (rule.percentageRate / 100) + (rule.fixedAmount || 0);

      case "tiered": {
        const tiers = rule.tieredRules || [];
        let fee = 0;
        for (const tier of tiers) {
          if (amount >= tier.min && amount <= (tier.max || Infinity)) {
            fee = amount * (tier.rate / 100) + (tier.fixed || 0);
            break;
          }
        }
        return fee;
      }

      default:
        return 0;
    }
  }

  // =============== 广告成本分摊 ===============

  /**
   * 计算单个订单的广告成本分摊
   * 支持多种分摊策略
   */
  async calculateAdCost(order, strategy = "daily_average") {
    const orderDate = new Date(order.created_at);
    const dateStr = orderDate.toISOString().split("T")[0];

    switch (strategy) {
      case "daily_average":
        return await this.adCostDailyAverage(dateStr);

      case "revenue_weighted":
        return await this.adCostRevenueWeighted(order, dateStr);

      case "per_order":
        return await this.adCostPerOrder(dateStr);

      default:
        return 0;
    }
  }

  /**
   * 日均分摊法: 当日广告总花费 / 当日订单数
   */
  async adCostDailyAverage(dateStr) {
    const startOfDay = new Date(dateStr + "T00:00:00Z");
    const endOfDay = new Date(dateStr + "T23:59:59Z");

    // 获取当日广告总花费
    const adSpends = await prisma.adSpend.findMany({
      where: {
        shopDomain: this.shopDomain,
        date: { gte: startOfDay, lte: endOfDay },
      },
    });

    let totalAdSpend = 0;
    for (const ad of adSpends) {
      let spend = ad.spend;
      if (ad.currency !== this.baseCurrency) {
        const result = await this.converter.convert(
          spend,
          ad.currency,
          this.baseCurrency
        );
        spend = result.convertedAmount;
      }
      totalAdSpend += spend;
    }

    // 获取当日订单数
    const orderCount = await prisma.orderProfit.count({
      where: {
        shopDomain: this.shopDomain,
        orderDate: { gte: startOfDay, lte: endOfDay },
      },
    });

    const effectiveCount = Math.max(orderCount, 1);
    return parseFloat((totalAdSpend / effectiveCount).toFixed(2));
  }

  /**
   * 收入加权分摊法
   */
  async adCostRevenueWeighted(order, dateStr) {
    const startOfDay = new Date(dateStr + "T00:00:00Z");
    const endOfDay = new Date(dateStr + "T23:59:59Z");

    const adSpends = await prisma.adSpend.findMany({
      where: {
        shopDomain: this.shopDomain,
        date: { gte: startOfDay, lte: endOfDay },
      },
    });

    let totalAdSpend = 0;
    for (const ad of adSpends) {
      let spend = ad.spend;
      if (ad.currency !== this.baseCurrency) {
        const result = await this.converter.convert(spend, ad.currency, this.baseCurrency);
        spend = result.convertedAmount;
      }
      totalAdSpend += spend;
    }

    // 获取当日总收入
    const dailyOrders = await prisma.orderProfit.findMany({
      where: {
        shopDomain: this.shopDomain,
        orderDate: { gte: startOfDay, lte: endOfDay },
      },
      select: { revenue: true },
    });

    const totalRevenue = dailyOrders.reduce((sum, o) => sum + o.revenue, 0);

    if (totalRevenue === 0) return 0;

    const orderRevenue = parseFloat(order.total_price || 0);
    const weight = orderRevenue / totalRevenue;

    return parseFloat((totalAdSpend * weight).toFixed(2));
  }

  /**
   * 按订单均摊法
   */
  async adCostPerOrder(dateStr) {
    return await this.adCostDailyAverage(dateStr);
  }

  // =============== 净利润汇总计算 ===============

  /**
   * 计算单个订单的完整利润
   */
  async calculateOrderProfit(order, options = {}) {
    const {
      shippingConfig = null,
      adCostStrategy = "daily_average",
      otherCosts = 0,
    } = options;

    const currency = order.currency || this.baseCurrency;
    let exchangeRate = 1;

    // === 收入部分 ===
    let revenue = parseFloat(order.total_price || 0);
    let subtotal = parseFloat(order.subtotal_price || 0);
    let shippingRevenue = order.shipping_lines?.reduce(
      (sum, s) => sum + parseFloat(s.price || 0),
      0
    ) || 0;
    let discounts = parseFloat(order.total_discounts || 0);
    let taxes = parseFloat(order.total_tax || 0);

    // 处理退款
    let refunds = 0;
    if (order.refunds && order.refunds.length > 0) {
      refunds = order.refunds.reduce((sum, refund) => {
        return (
          sum +
          refund.refund_line_items?.reduce(
            (s, item) => s + parseFloat(item.subtotal || 0),
            0
          ) || 0
        );
      }, 0);
    }

    // 币种转换到基础币种
    if (currency !== this.baseCurrency) {
      const rateResult = await this.converter.convert(1, currency, this.baseCurrency);
      exchangeRate = rateResult.exchangeRate;

      revenue *= exchangeRate;
      subtotal *= exchangeRate;
      shippingRevenue *= exchangeRate;
      discounts *= exchangeRate;
      taxes *= exchangeRate;
      refunds *= exchangeRate;
    }

    // === 成本部分 ===
    const productCostResult = await this.calculateProductCost(
      order.line_items || []
    );
    const productCost = productCostResult.totalProductCost;

    const shippingCost = await this.calculateShippingCost(order, shippingConfig);

    const platformFeeResult = await this.calculatePlatformFees(order);
    const platformFee = platformFeeResult.platformFee;
    const paymentFee = platformFeeResult.paymentFee;

    const adCost = await this.calculateAdCost(order, adCostStrategy);

    // === 净利润计算 ===
    const totalRevenue = revenue - refunds;
    const totalCost =
      productCost + shippingCost + platformFee + paymentFee + adCost + otherCosts;
    const netProfit = totalRevenue - totalCost;
    const profitMargin =
      totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;

    const result = {
      orderId: String(order.id),
      orderNumber: order.name || order.order_number,
      orderDate: new Date(order.created_at),
      currency: this.baseCurrency,
      originalCurrency: currency,
      exchangeRate,

      // 收入
      revenue: round(totalRevenue),
      subtotal: round(subtotal),
      shippingRevenue: round(shippingRevenue),
      discounts: round(discounts),
      refunds: round(refunds),
      taxes: round(taxes),

      // 成本
      productCost: round(productCost),
      shippingCost: round(shippingCost),
      platformFee: round(platformFee),
      paymentFee: round(paymentFee),
      adCost: round(adCost),
      otherCost: round(otherCosts),
      totalCost: round(totalCost),

      // 利润
      netProfit: round(netProfit),
      profitMargin: round(profitMargin),

      // 明细
      costBreakdown: productCostResult.breakdown,
      feeBreakdown: platformFeeResult.breakdown,
    };

    // 持久化到数据库
    await this.saveOrderProfit(result);

    return result;
  }

  /**
   * 批量计算订单利润
   */
  async batchCalculate(orders, options = {}) {
    const results = [];
    const errors = [];

    for (const order of orders) {
      try {
        const profit = await this.calculateOrderProfit(order, options);
        results.push(profit);
      } catch (error) {
        errors.push({
          orderId: order.id,
          orderNumber: order.name,
          error: error.message,
        });
      }
    }

    // 计算汇总统计
    const summary = this.calculateSummary(results);

    return { results, errors, summary };
  }

  /**
   * 汇总统计
   */
  calculateSummary(profitResults) {
    if (profitResults.length === 0) {
      return {
        totalOrders: 0,
        totalRevenue: 0,
        totalCost: 0,
        totalProfit: 0,
        avgProfitMargin: 0,
        avgOrderProfit: 0,
        profitableOrders: 0,
        unprofitableOrders: 0,
      };
    }

    const totalRevenue = profitResults.reduce((sum, r) => sum + r.revenue, 0);
    const totalCost = profitResults.reduce((sum, r) => sum + r.totalCost, 0);
    const totalProfit = profitResults.reduce((sum, r) => sum + r.netProfit, 0);
    const profitableOrders = profitResults.filter((r) => r.netProfit > 0).length;

    return {
      totalOrders: profitResults.length,
      totalRevenue: round(totalRevenue),
      totalProductCost: round(
        profitResults.reduce((sum, r) => sum + r.productCost, 0)
      ),
      totalShippingCost: round(
        profitResults.reduce((sum, r) => sum + r.shippingCost, 0)
      ),
      totalPlatformFees: round(
        profitResults.reduce((sum, r) => sum + r.platformFee + r.paymentFee, 0)
      ),
      totalAdCost: round(
        profitResults.reduce((sum, r) => sum + r.adCost, 0)
      ),
      totalCost: round(totalCost),
      totalProfit: round(totalProfit),
      avgProfitMargin: round(
        totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0
      ),
      avgOrderProfit: round(totalProfit / profitResults.length),
      profitableOrders,
      unprofitableOrders: profitResults.length - profitableOrders,
      currency: profitResults[0]?.currency || "USD",
    };
  }

  /**
   * 保存订单利润到数据库
   */
  async saveOrderProfit(result) {
    await prisma.orderProfit.upsert({
      where: {
        shopDomain_orderId: {
          shopDomain: this.shopDomain,
          orderId: result.orderId,
        },
      },
      update: {
        revenue: result.revenue,
        subtotal: result.subtotal,
        shippingRevenue: result.shippingRevenue,
        discounts: result.discounts,
        refunds: result.refunds,
        taxes: result.taxes,
        productCost: result.productCost,
        shippingCost: result.shippingCost,
        platformFee: result.platformFee,
        paymentFee: result.paymentFee,
        adCost: result.adCost,
        otherCost: result.otherCost,
        netProfit: result.netProfit,
        profitMargin: result.profitMargin,
        currency: result.currency,
        exchangeRate: result.exchangeRate,
      },
      create: {
        shopDomain: this.shopDomain,
        orderId: result.orderId,
        orderNumber: result.orderNumber,
        orderDate: result.orderDate,
        revenue: result.revenue,
        subtotal: result.subtotal,
        shippingRevenue: result.shippingRevenue,
        discounts: result.discounts,
        refunds: result.refunds,
        taxes: result.taxes,
        productCost: result.productCost,
        shippingCost: result.shippingCost,
        platformFee: result.platformFee,
        paymentFee: result.paymentFee,
        adCost: result.adCost,
        otherCost: result.otherCost,
        netProfit: result.netProfit,
        profitMargin: result.profitMargin,
        currency: result.currency,
        baseCurrency: result.currency,
        exchangeRate: result.exchangeRate,
      },
    });
  }
}

function round(num) {
  return parseFloat(num.toFixed(2));
}

export default ProfitCalculator;
