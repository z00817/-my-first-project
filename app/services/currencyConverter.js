/**
 * 多币种换算服务
 * 支持实时汇率获取、缓存及批量转换
 */

import prisma from "../db.server.js";

// 汇率缓存（内存层）
const rateCache = new Map();
const CACHE_TTL = 3600 * 1000; // 1小时缓存

// 支持的币种列表
const SUPPORTED_CURRENCIES = [
  "USD", "EUR", "GBP", "CNY", "JPY", "CAD", "AUD",
  "HKD", "SGD", "KRW", "THB", "MYR", "PHP", "INR",
  "BRL", "MXN", "TWD", "VND", "IDR", "NZD", "CHF",
  "SEK", "NOK", "DKK", "PLN", "CZK", "HUF", "RUB",
  "TRY", "ZAR", "AED", "SAR"
];

class CurrencyConverter {
  constructor(baseCurrency = "USD") {
    this.baseCurrency = baseCurrency;
  }

  /**
   * 获取实时汇率
   */
  async fetchLiveRates(base = "USD") {
    const cacheKey = `rates_${base}`;
    const cached = rateCache.get(cacheKey);

    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      return cached.rates;
    }

    try {
      // 使用免费汇率API (可替换为其他服务)
      const response = await fetch(
        `https://api.exchangerate-api.com/v4/latest/${base}`
      );

      if (!response.ok) {
        throw new Error(`汇率API请求失败: ${response.status}`);
      }

      const data = await response.json();
      const rates = data.rates;

      // 更新内存缓存
      rateCache.set(cacheKey, {
        rates,
        timestamp: Date.now(),
      });

      // 持久化到数据库
      await this.saveRatesToDB(base, rates);

      return rates;
    } catch (error) {
      console.error("获取汇率失败，使用数据库缓存:", error.message);
      return await this.getRatesFromDB(base);
    }
  }

  /**
   * 保存汇率到数据库
   */
  async saveRatesToDB(baseCur, rates) {
    const operations = Object.entries(rates).map(([targetCur, rate]) =>
      prisma.exchangeRate.upsert({
        where: {
          baseCur_targetCur: { baseCur, targetCur },
        },
        update: { rate },
        create: { baseCur, targetCur, rate },
      })
    );

    await prisma.$transaction(operations);
  }

  /**
   * 从数据库获取缓存汇率
   */
  async getRatesFromDB(baseCur) {
    const records = await prisma.exchangeRate.findMany({
      where: { baseCur },
    });

    const rates = {};
    records.forEach((r) => {
      rates[r.targetCur] = r.rate;
    });

    return rates;
  }

  /**
   * 单笔金额转换
   */
  async convert(amount, fromCurrency, toCurrency) {
    if (fromCurrency === toCurrency) return amount;

    const rates = await this.fetchLiveRates(fromCurrency);
    const rate = rates[toCurrency];

    if (!rate) {
      throw new Error(`不支持的币种转换: ${fromCurrency} → ${toCurrency}`);
    }

    return {
      originalAmount: amount,
      convertedAmount: parseFloat((amount * rate).toFixed(4)),
      fromCurrency,
      toCurrency,
      exchangeRate: rate,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * 批量金额转换
   */
  async batchConvert(items, toCurrency) {
    const rateMap = new Map();
    const results = [];

    for (const item of items) {
      const { amount, currency } = item;

      if (currency === toCurrency) {
        results.push({
          ...item,
          convertedAmount: amount,
          exchangeRate: 1,
        });
        continue;
      }

      if (!rateMap.has(currency)) {
        const rates = await this.fetchLiveRates(currency);
        rateMap.set(currency, rates[toCurrency]);
      }

      const rate = rateMap.get(currency);
      results.push({
        ...item,
        convertedAmount: parseFloat((amount * rate).toFixed(4)),
        exchangeRate: rate,
      });
    }

    return results;
  }

  /**
   * 获取汇率
   */
  async getRate(fromCurrency, toCurrency) {
    if (fromCurrency === toCurrency) return 1;
    const rates = await this.fetchLiveRates(fromCurrency);
    return rates[toCurrency] || null;
  }

  /**
   * 获取支持的币种列表
   */
  getSupportedCurrencies() {
    return SUPPORTED_CURRENCIES;
  }
}

export default CurrencyConverter;
export { SUPPORTED_CURRENCIES };
