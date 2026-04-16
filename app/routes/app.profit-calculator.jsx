import { useState, useCallback, useEffect } from "react";
import {
  Page,
  Layout,
  Card,
  DataTable,
  DatePicker,
  Select,
  Button,
  ButtonGroup,
  Banner,
  Badge,
  Text,
  BlockStack,
  InlineStack,
  Box,
  Divider,
  ProgressBar,
  Spinner,
} from "@shopify/polaris";

export default function ProfitDashboard() {
  // ========== 状态管理 ==========
  const [dateRange, setDateRange] = useState({
    start: getDateNDaysAgo(30),
    end: new Date(),
  });
  const [groupBy, setGroupBy] = useState("day");
  const [currency, setCurrency] = useState("USD");
  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const currencyOptions = [
    { label: "USD - 美元", value: "USD" },
    { label: "EUR - 欧元", value: "EUR" },
    { label: "GBP - 英镑", value: "GBP" },
    { label: "CNY - 人民币", value: "CNY" },
    { label: "JPY - 日元", value: "JPY" },
    { label: "CAD - 加元", value: "CAD" },
    { label: "AUD - 澳元", value: "AUD" },
    { label: "HKD - 港币", value: "HKD" },
  ];

  const groupByOptions = [
    { label: "按日", value: "day" },
    { label: "按周", value: "week" },
    { label: "按月", value: "month" },
  ];

  // ========== 加载报表数据 ==========
  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/profit-calculate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate_report",
          startDate: dateRange.start.toISOString().split("T")[0],
          endDate: dateRange.end.toISOString().split("T")[0],
          groupBy,
          currency,
        }),
      });

      const result = await response.json();

      if (result.success) {
        setReportData(result.data);
      } else {
        setError(result.error);
      }
    } catch (err) {
      setError("加载报表失败: " + err.message);
    } finally {
      setLoading(false);
    }
  }, [dateRange, groupBy, currency]);

  useEffect(() => {
    loadReport();
  }, []);

  // ========== 导出CSV ==========
  const handleExportCSV = useCallback(async () => {
    const response = await fetch("/api/profit-calculate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "generate_report",
        startDate: dateRange.start.toISOString().split("T")[0],
        endDate: dateRange.end.toISOString().split("T")[0],
        format: "csv",
      }),
    });

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `profit-report-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [dateRange]);

  // ========== 渲染 ==========
  const summary = reportData?.summary;
  const costStructure = reportData?.costStructure;

  return (
    <Page
      title="📊 订单利润计算器"
      subtitle="实时追踪每笔订单的利润和成本"
      primaryAction={{
        content: "刷新报表",
        onAction: loadReport,
        loading,
      }}
      secondaryActions={[
        { content: "导出CSV", onAction: handleExportCSV },
      ]}
    >
      <BlockStack gap="500">
        {error && (
          <Banner status="critical" onDismiss={() => setError(null)}>
            {error}
          </Banner>
        )}

        {/* ===== 筛选控制栏 ===== */}
        <Card>
          <InlineStack gap="400" align="center" wrap>
            <Box minWidth="200px">
              <Select
                label="时间维度"
                options={groupByOptions}
                value={groupBy}
                onChange={setGroupBy}
              />
            </Box>
            <Box minWidth="200px">
              <Select
                label="展示币种"
                options={currencyOptions}
                value={currency}
                onChange={setCurrency}
              />
            </Box>
            <Box>
              <Button variant="primary" onClick={loadReport} loading={loading}>
                查询
              </Button>
            </Box>
          </InlineStack>
        </Card>

        {loading ? (
          <Card>
            <Box padding="800">
              <InlineStack align="center">
                <Spinner size="large" />
                <Text>正在计算利润数据...</Text>
              </InlineStack>
            </Box>
          </Card>
        ) : (
          summary && (
            <>
              {/* ===== KPI 卡片 ===== */}
              <Layout>
                <Layout.Section variant="oneThird">
                  <Card>
                    <BlockStack gap="200">
                      <Text variant="bodyMd" as="span" tone="subdued">
                        总收入
                      </Text>
                      <Text variant="headingXl" as="h3">
                        {formatCurrency(summary.totalRevenue, currency)}
                      </Text>
                      <Text variant="bodySm" tone="subdued">
                        共 {summary.totalOrders} 笔订单
                      </Text>
                    </BlockStack>
                  </Card>
                </Layout.Section>

                <Layout.Section variant="oneThird">
                  <Card>
                    <BlockStack gap="200">
                      <Text variant="bodyMd" as="span" tone="subdued">
                        净利润
                      </Text>
                      <Text
                        variant="headingXl"
                        as="h3"
                        tone={summary.totalProfit >= 0 ? "success" : "critical"}
                      >
                        {formatCurrency(summary.totalProfit, currency)}
                      </Text>
                      <Badge
                        tone={summary.avgProfitMargin >= 20 ? "success" : "warning"}
                      >
                        利润率 {summary.avgProfitMargin}%
                      </Badge>
                    </BlockStack>
                  </Card>
                </Layout.Section>

                <Layout.Section variant="oneThird">
                  <Card>
                    <BlockStack gap="200">
                      <Text variant="bodyMd" as="span" tone="subdued">
                        总成本
                      </Text>
                      <Text variant="headingXl" as="h3">
                        {formatCurrency(summary.totalCost, currency)}
                      </Text>
                      <Text variant="bodySm" tone="subdued">
                        平均每单 {formatCurrency(summary.totalCost / (summary.totalOrders || 1), currency)}
                      </Text>
                    </BlockStack>
                  </Card>
                </Layout.Section>
              </Layout>

              {/* ===== 成本结构分析 ===== */}
              {costStructure && (
                <Card title="成本结构分析">
                  <BlockStack gap="400">
                    <CostBar
                      label="采购成本"
                      amount={costStructure.productCost.amount}
                      percentage={costStructure.productCost.percentage}
                      currency={currency}
                      color="highlight"
                    />
                    <CostBar
                      label="运费成本"
                      amount={costStructure.shippingCost.amount}
                      percentage={costStructure.shippingCost.percentage}
                      currency={currency}
                      color="info"
                    />
                    <CostBar
                      label="平台佣金"
                      amount={costStructure.platformFees.amount}
                      percentage={costStructure.platformFees.percentage}
                      currency={currency}
                      color="warning"
                    />
                    <CostBar
                      label="广告成本"
                      amount={costStructure.adCost.amount}
                      percentage={costStructure.adCost.percentage}
                      currency={currency}
                      color="critical"
                    />
                  </BlockStack>
                </Card>
              )}

              {/* ===== 时间趋势数据表 ===== */}
              <Card title="利润趋势明细">
                <DataTable
                  columnContentTypes={[
                    "text",
                    "numeric",
                    "numeric",
                    "numeric",
                    "numeric",
                    "numeric",
                    "numeric",
                    "numeric",
                  ]}
                  headings={[
                    "时间段",
                    "订单数",
                    "收入",
                    "采购成本",
                    "运费",
                    "平台佣金",
                    "广告成本",
                    "净利润",
                  ]}
                  rows={
                    reportData.periods?.map((p) => [
                      p.period,
                      p.orderCount,
                      formatCurrency(p.revenue, currency),
                      formatCurrency(p.productCost, currency),
                      formatCurrency(p.shippingCost, currency),
                      formatCurrency(p.platformFees, currency),
                      formatCurrency(p.adCost, currency),
                      formatCurrency(p.netProfit, currency),
                    ]) || []
                  }
                  totals={[
                    "合计",
                    summary.totalOrders,
                    formatCurrency(summary.totalRevenue, currency),
                    formatCurrency(summary.totalProductCost || 0, currency),
                    formatCurrency(summary.totalShippingCost || 0, currency),
                    formatCurrency(summary.totalPlatformFees || 0, currency),
                    formatCurrency(summary.totalAdCost || 0, currency),
                    formatCurrency(summary.totalProfit, currency),
                  ]}
                  showTotalsInFooter
                />
              </Card>
            </>
          )
        )}
      </BlockStack>
    </Page>
  );
}

// ========== 辅助组件 ==========

function CostBar({ label, amount, percentage, currency, color }) {
  return (
    <Box>
      <InlineStack align="space-between">
        <Text variant="bodyMd">{label}</Text>
        <InlineStack gap="200">
          <Text variant="bodyMd" fontWeight="bold">
            {formatCurrency(amount, currency)}
          </Text>
          <Badge tone={color}>{percentage}%</Badge>
        </InlineStack>
      </InlineStack>
      <Box paddingBlockStart="100">
        <ProgressBar progress={percentage} size="small" tone={color} />
      </Box>
    </Box>
  );
}

// ========== 工具函数 ==========

function formatCurrency(amount, currency = "USD") {
  const symbols = {
    USD: "$", EUR: "€", GBP: "£", CNY: "¥",
    JPY: "¥", CAD: "C$", AUD: "A$", HKD: "HK$",
  };
  const symbol = symbols[currency] || "$";
  const isNegative = amount < 0;
  const absAmount = Math.abs(amount).toFixed(2);
  return `${isNegative ? "-" : ""}${symbol}${absAmount}`;
}

function getDateNDaysAgo(n) {
  const date = new Date();
  date.setDate(date.getDate() - n);
  return date;
}
