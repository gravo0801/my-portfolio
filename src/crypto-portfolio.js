// Virtual account split: preserve the existing Firebase holding IDs and records.
export const primaryScope = h => h.market === "CRYPTO" ? "p5" : h.market === "ISA" ? "p3" : "p1";
export const cryptoQuoteKey = ticker => "CRYPTO:" + String(ticker ?? "").trim().toUpperCase();
export function holdingQuote(prices, h) {
  if (h.market === "CRYPTO") {
    const quote = prices[cryptoQuoteKey(h.ticker)];
    return quote?.currency === "KRW" && Number(quote.price) > 0 ? quote : null;
  }
  return prices[h.ticker] || prices[h.ticker+".KS"] || prices[h.ticker+".KQ"] || (h.market==="GOLD" ? prices.GOLD : null);
}
export function upbitQuotes(raw, now = Date.now()) {
  const result = {};
  if (!Array.isArray(raw)) return result;
  for (const item of raw) {
    const match = /^KRW-([A-Z0-9]{1,20})$/.exec(item?.market || "");
    if (!match || !Number.isFinite(item.trade_price) || item.trade_price <= 0) continue;
    result[cryptoQuoteKey(match[1])] = {
      price:item.trade_price, currency:"KRW", source:"upbit",
      changePercent:Number(item.signed_change_rate || 0)*100,
      regularChangePercent:Number(item.signed_change_rate || 0)*100,
      changeAmount:Number(item.signed_change_price || 0),
      regularChangeAmount:Number(item.signed_change_price || 0),
      quoteAt: Number(item.timestamp) || now,
    };
  }
  return result;
}
export function validateCryptoHolding(draft, holdings, editingId) {
  const ticker=String(draft.ticker ?? "").trim().toUpperCase(), broker=String(draft.broker ?? "").trim();
  const name=String(draft.name ?? "").trim() || ticker;
  const quantity=Number(draft.quantity), avgPrice=Number(draft.avgPrice);
  if (!/^[A-Z0-9]{1,20}$/.test(ticker) || !Number.isFinite(quantity) || quantity<=0 ||
      !Number.isFinite(avgPrice) || avgPrice<=0) throw new Error("코인 티커와 0보다 큰 수량·원화 평균단가를 입력하세요.");
  if (holdings.some(h=>h.market==="CRYPTO" && h.id!==editingId && String(h.ticker).trim().toUpperCase()===ticker &&
    String(h.broker||"").trim().toLowerCase()===broker.toLowerCase())) throw new Error("같은 거래소의 동일 코인은 이미 등록되어 있습니다. 기존 기록을 수정하세요.");
  return {ticker,name,broker,quantity,avgPrice,market:"CRYPTO"};
}
