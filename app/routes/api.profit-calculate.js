/**
 * 利润计算API端点
 */

import { json } from "@remix-run/node";
import { authenticate } from "../shopify.server.js";
import ProfitCalculator from "../services/profitCalculator.js";
import ReportGenerator from "../services/reportGenerator.js";

// POST /api/profit-calculate
export const action = async ({ request }) => {
  const { session, admin } = await authenticate.admin(request);
  const shopDomain = session.shop;
  const body = await request.json();
  const { action: actionType } = body;

  try {
    switch (actionType) {
      // ===== 单订单计算 =====
      case "calculate_order": {
        const { orderId, options } = body;
        const calculator = new ProfitCalculator(
          shopDomain,
          options?.baseCurrency || "USD"
        );

        // 从Shopify获取订单数据
        const response = await admin.graphql(
          `#graphql
          query getOrder($id: ID!) {
            order(id: $id) {
              id
              name
              createdAt
              totalPriceSet { shopMoney { amount currencyCode } }
              subtotalPriceSet { shopMoney { amount currencyCode } }
              totalDiscountsSet { shopMoney { amount currencyCode } }
              totalTaxSet { shopMoney { amount currencyCode } }
              lineItems(first: 50) {
                edges {
                  node {
                    product { id }
                    variant { id }
                    title
                    quantity
                    originalTotalSet { shopMoney { amount currencyCode } }
                  }
                }
              }
              shippingLines(first: 5) {
                edges {
                  node {
                    originalPriceSet { shopMoney { amount currencyCode } }
                  }
                }
              }
              refunds {
                refundLineItems(first: 50) {
                  edges {
                    node {
                      subtotalSet { shopMoney { amount currencyCode } }
                    }
                  }
                }
              }
            }
          }`,
          { variables: { id: `gid://shopify/Order/${orderId}` } }
        );

        const { data } = await response.json();
        const shopifyOrder = transformGraphQLOrder(data.order);

        const profit = await calculator.calculateOrderProfit(
          shopifyOrder,
          options
        );

        return json({ success: true, data: profit });
      }

      // ===== 批量计算 =====
      case "batch_calculate": {
        const { startDate, endDate, options } = body;
        const calculator = new ProfitCalculator(
          shopDomain,
          options?.baseCurrency || "USD"
        );

        // 获取时间范围内的订单
        const orders = await fetchOrdersInRange(admin, startDate, endDate);
        const result = await calculator.batchCalculate(orders, options);

        return json({ success: true, data: result });
      }

      // ===== 生成报表 =====
      case "generate_report": {
        const { startDate, endDate, groupBy, format } = body;
        const generator = new ReportGenerator(shopDomain);

        if (format === "csv") {
          const csv = await generator.exportToCSV(startDate, endDate);
          return new Response(csv, {
            headers: {
              "Content-Type": "text/csv; charset=utf-8",
              "Content-Disposition": `attachment; filename="profit-report-${startDate}-${endDate}.csv"`,
            },
          });
        }

        const report = await generator.generateProfitReport(
          startDate,
          endDate,
          { groupBy }
        );

        return json({ success: true, data: report });
      }

      // ===== 更新商品成本 =====
      case "update_product_cost": {
        const { productId, variantId, costs } = body;
        const { default: prisma } = await import("../db.server.js");

        const result = await prisma.productCost.upsert({
          where: {
            shopDomain_productId_variantId: {
              shopDomain,
              productId: String(productId),
              variantId: variantId ? String(variantId) : "",
            },
          },
          update: {
            purchaseCost: costs.purchaseCost,
            costCurrency: costs.currency || "USD",
            shippingCost: costs.shippingCost || 0,
            supplier: costs.supplier,
          },
          create: {
            shopDomain,
            productId: String(productId),
            variantId: variantId ? String(variantId) : "",
            productTitle: costs.productTitle || "",
            purchaseCost: costs.purchaseCost,
            costCurrency: costs.currency || "USD",
            shippingCost: costs.shippingCost || 0,
            supplier: costs.supplier,
          },
        });

        return json({ success: true, data: result });
      }

      // ===== 录入广告花费 =====
      case "add_ad_spend": {
        const { platform, date, spend, currency, campaignId } = body;
        const { default: prisma } = await import("../db.server.js");

        const result = await prisma.adSpend.create({
          data: {
            shopDomain,
            platform,
            campaignId,
            date: new Date(date),
            spend,
            currency: currency || "USD",
          },
        });

        return json({ success: true, data: result });
      }

      default:
        return json({ success: false, error: "未知操作类型" }, { status: 400 });
    }
  } catch (error) {
    console.error("利润计算错误:", error);
    return json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
};

/**
 * 转换GraphQL订单格式为REST兼容格式
 */
function transformGraphQLOrder(gqlOrder) {
  return {
    id: gqlOrder.id.replace("gid://shopify/Order/", ""),
    name: gqlOrder.name,
    created_at: gqlOrder.createdAt,
    total_price: gqlOrder.totalPriceSet.shopMoney.amount,
    subtotal_price: gqlOrder.subtotalPriceSet.shopMoney.amount,
    total_discounts: gqlOrder.totalDiscountsSet.shopMoney.amount,
    total_tax: gqlOrder.totalTaxSet.shopMoney.amount,
    currency: gqlOrder.totalPriceSet.shopMoney.currencyCode,
    line_items: gqlOrder.lineItems.edges.map((e) => ({
      product_id: e.node.product?.id?.replace("gid://shopify/Product/", ""),
      variant_id: e.node.variant?.id?.replace("gid://shopify/ProductVariant/", ""),
      title: e.node.title,
      quantity: e.node.quantity,
    })),
    shipping_lines: gqlOrder.shippingLines.edges.map((e) => ({
      price: e.node.originalPriceSet.shopMoney.amount,
    })),
    refunds: gqlOrder.refunds.map((r) => ({
      refund_line_items: r.refundLineItems.edges.map((e) => ({
        subtotal: e.node.subtotalSet.shopMoney.amount,
      })),
    })),
  };
}

/**
 * 分页获取时间范围内的订单
 */
async function fetchOrdersInRange(admin, startDate, endDate) {
  const orders = [];
  let hasNextPage = true;
  let cursor = null;

  while (hasNextPage) {
    const response = await admin.graphql(
      `#graphql
      query getOrders($query: String!, $after: String) {
        orders(first: 50, query: $query, after: $after) {
          edges {
            cursor
            node {
              id
              name
              createdAt
              totalPriceSet { shopMoney { amount currencyCode } }
              subtotalPriceSet { shopMoney { amount currencyCode } }
              totalDiscountsSet { shopMoney { amount currencyCode } }
              totalTaxSet { shopMoney { amount currencyCode } }
              lineItems(first: 50) {
                edges {
                  node {
                    product { id }
                    variant { id }
                    title
                    quantity
                  }
                }
              }
              shippingLines(first: 5) {
                edges {
                  node {
                    originalPriceSet { shopMoney { amount currencyCode } }
                  }
                }
              }
              refunds {
                refundLineItems(first: 50) {
                  edges {
                    node {
                      subtotalSet { shopMoney { amount currencyCode } }
                    }
                  }
                }
              }
            }
          }
          pageInfo { hasNextPage }
        }
      }`,
      {
        variables: {
          query: `created_at:>='${startDate}' AND created_at:<='${endDate}'`,
          after: cursor,
        },
      }
    );

    const { data } = await response.json();
    const edges = data.orders.edges;

    edges.forEach((edge) => {
      orders.push(transformGraphQLOrder(edge.node));
    });

    hasNextPage = data.orders.pageInfo.hasNextPage;
    cursor = edges.length > 0 ? edges[edges.length - 1].cursor : null;
  });

  return orders;
}
