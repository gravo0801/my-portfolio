import { applyApiSecurity } from './_security.js';
import { upbitQuotes } from '../src/crypto-portfolio.js';

// Public market quotes only; no account credentials or user holdings are sent.
export default async function handler(req,res) {
  if (!applyApiSecurity(req,res,{methods:["GET","OPTIONS"],rateLimit:{key:"crypto-quotes",windowMs:60_000,max:60}})) return;
  try {
    const response=await fetch("https://api.upbit.com/v1/ticker/all?quote_currencies=KRW",{
      headers:{Accept:"application/json"},signal:AbortSignal.timeout(6000)
    });
    if (!response.ok) throw new Error("quote service unavailable");
    const quotes=upbitQuotes(await response.json());
    if (!Object.keys(quotes).length) throw new Error("empty quote response");
    res.setHeader("Cache-Control","public, s-maxage=15, stale-while-revalidate=15");
    return res.status(200).json({quotes});
  } catch {
    res.setHeader("Cache-Control","no-store");
    return res.status(502).json({error:"업비트 공개 시세를 불러오지 못했습니다."});
  }
}
