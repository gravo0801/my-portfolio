import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {generalSale, dailyReturn, accountPrefix, guardedWrite, fingerprint, needsLedger} from "./portfolio-safety.js";
import {isUsdHolding} from "./fx-performance.js";
import {isAllowedOrigin} from "../api/_security.js";
import handler from "../api/cron/morning-report.js";

test("only general account sales enter the estimate",()=>{
  const sales=["p1","p2","p3","p4",undefined].map(portfolio=>({portfolio,type:"sell"}));
  assert.deepEqual(sales.filter(generalSale),[sales[0],sales[4]]);
  assert.equal(generalSale({type:"sell",taxAccount:"IRP"}),false);
});
test("return uses previous value",()=>{
  assert.equal(dailyReturn(110,10),10);
  assert.equal(dailyReturn(90,-10),-10);
  assert.equal(dailyReturn(0,0),0);
});
test("ETF currency with no quote",()=>{
  for(const ticker of ["069500","360750","069500.KS"]) assert.equal(isUsdHolding({ticker,market:"ETF"}),false);
  assert.equal(isUsdHolding({ticker:"VOO",market:"ETF"}),true);
});
test("local backups are account scoped",()=>{
  assert.notEqual(accountPrefix("users/a"),accountPrefix("users/b"));
});
test("concurrent stale save is rejected, explicit deletion persists",async()=>{
  let data=[{id:1,price:10}];
  const ref={transaction:async f=>{
    const value=f(data);
    if(value===undefined)return {committed:false};
    data=value;
    return {committed:true,snapshot:{val:()=>data}};
  }};
  const first=fingerprint([{price:10,id:1}]);
  await guardedWrite(ref,first,[{id:1,price:12}]);
  await assert.rejects(guardedWrite(ref,first,null),/conflict/);
  assert.equal(data[0].price,12);
  await guardedWrite(ref,fingerprint(data),null);
  assert.equal(data,null);
});
test("production origins exclude local dev",()=>{
  const old=process.env.NODE_ENV;
  try {
    process.env.NODE_ENV="production";
    assert.equal(isAllowedOrigin("http://localhost:5173"),false);
    assert.equal(isAllowedOrigin("https://my-portfolio-blue-pi-68.vercel.app"),true);
  } finally { if(old===undefined)delete process.env.NODE_ENV; else process.env.NODE_ENV=old; }
});
test("legacy report rejects unauthenticated use before DB access",async()=>{
  const response={setHeader(){},end(){}};
  await handler({query:{syncKey:"fixture"},method:"GET",headers:{}},response);
  assert.equal(response.statusCode,403);
});
// Exercise the actual ledger implementation until extracted from PortfolioApp.
test("reprice FIFO after buy edit, never reuse deleted FIFO lots, allow manual override",()=>{
  const source=readFileSync(new URL("./App.jsx",import.meta.url),"utf8");
  const code=source.slice(source.indexOf("  const num = (v, fallback"),source.indexOf("  const estimateOpenUSSale"));
  const calc=runInNewContext(code+"\ncalculateUSRealizedTax",{
    loaded:false,appTimeZone:"Asia/Seoul",needsLedger,isUsdHolding,USD_KRW:1400,liveUsdKrw:1400,holdings:[],holdings2:[],holdings4:[],closedHoldings:[],useRef:()=>({}),useEffect:()=>{}
  });
  const buy={ticker:"AAPL",market:"US",portfolio:"p1",type:"buy",quantity:10,id:1,price:190,fxRate:1300,date:"2026-01-10"};
  const sell={...buy,type:"sell",quantity:5,id:2,price:230,fxRate:1400,date:"2026-06-15",avgPriceAtSell:190,taxSaleKRW:1610000,taxAcquisitionKRW:1235000,taxBasisSource:"fifo"};
  assert.equal(calc(sell,[buy,sell]).profitKRW,375000);
  const updated=calc(sell,[{...buy,price:150},sell]);
  assert.equal(updated.profitUSD,400);
  assert.equal(updated.profitKRW,635000);
  assert.equal(calc(sell,[sell]).needsAvgPrice,true);
  assert.equal(calc(sell,[sell],{avgPrice:150,basisFxRate:1300}).profitKRW,635000);
});
