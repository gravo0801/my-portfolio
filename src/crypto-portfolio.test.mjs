import test from "node:test";
import assert from "node:assert/strict";
import {primaryScope,upbitQuotes,holdingQuote,validateCryptoHolding} from "./crypto-portfolio.js";
import {calculatePerformance,calendarSnapshot,snapshotChange} from "./fx-performance.js";
import cryptoApi from "../api/crypto-quotes.js";

const stock={id:1,ticker:"BTC",market:"US",quantity:2,avgPrice:40};
const coin={id:2,ticker:"BTC",market:"CRYPTO",quantity:0.01,avgPrice:100_000_000,broker:"업비트"};
const isa={id:3,ticker:"069500",market:"ISA",quantity:10,avgPrice:25000};
const holdings=[stock,coin,isa], fx={rate:1400};
test("P1, P3 and P5 are disjoint, legacy rows are unchanged",()=>{
 const original=JSON.stringify(holdings);
 const scopes=holdings.map(primaryScope);
 assert.deepEqual(scopes,["p1","p5","p3"]);
 assert.equal(JSON.stringify(holdings),original);
});
test("Upbit KRW quote is exact, ignores non-KRW markets and invalid prices",()=>{
 const q=upbitQuotes([{market:"KRW-BTC",trade_price:150000000,signed_change_rate:0.05,signed_change_price:7000000,timestamp:100},{market:"BTC-ETH",trade_price:.045},{market:"KRW-ETH",trade_price:-5}]);
 assert.equal(q["CRYPTO:BTC"].price,150000000);
 assert.equal(q["CRYPTO:BTC"].changePercent,5);
 assert.equal(q["CRYPTO:BTC"].currency,"KRW");
 assert.equal(Object.keys(q).length,1);
 assert.equal(holdingQuote({BTC:{price:50,currency:"USD"}},coin),null);
});
test("overall portfolio never counts crypto twice or converts its KRW price",()=>{
 const quotes={BTC:{price:50,currency:"USD"},"CRYPTO:BTC":{price:150000000,currency:"KRW"},"069500":{price:30000,currency:"KRW"}};
 const all=holdings.map(h=>({...h,portfolio:primaryScope(h)}));
 const totals=["p1","p3","p5"].map(portfolio=>calculatePerformance(all.filter(h=>h.portfolio===portfolio),quotes,fx).totalValue);
 assert.deepEqual(totals,[140000,300000,1500000]);
 assert.equal(calculatePerformance(all,quotes,fx).totalValue,totals.reduce((a,b)=>a+b,0));
});
test("manual coin input checks positive quantity and price and duplicate same-account ticker",()=>{
 assert.throws(()=>validateCryptoHolding({...coin,quantity:-1},holdings,coin.id));
 assert.throws(()=>validateCryptoHolding({...coin,avgPrice:0},holdings,coin.id));
 assert.throws(()=>validateCryptoHolding({...coin,ticker:"btc"},holdings,"new"));
 assert.equal(validateCryptoHolding({...coin,ticker:" btc "},holdings,coin.id).quantity,0.01);
 assert.equal(validateCryptoHolding({...coin,broker:"빗썸"},holdings,"new").market,"CRYPTO");
});
test("P5 has no inferred historic snapshot, P1 changes across scope break are not daily returns",()=>{
 const previous={id:1,fxPerformance:{p1:{totalValue:2000000}}};
 const next={id:2,p1ScopeVersion:2,fxPerformance:{p1:{totalValue:1000000},p5:{totalValue:1000000}}};
 assert.equal(calendarSnapshot(previous,"p5"),null);
 assert.equal(calendarSnapshot(next,"p5").totalValue,1000000);
 assert.equal(snapshotChange(calendarSnapshot(next,"p1"),calendarSnapshot(previous,"p1")),null);
});
test("public quote API uses only public market request, produces KRW quote and rejects failure",async()=>{
 const old=globalThis.fetch;
 let status,body;
 const res={setHeader(){},status(n){status=n;return this;},json(data){body=data;return this;}};
 const req={method:"GET",headers:{referer:"https://my-portfolio-blue-pi-68.vercel.app/"}};
 try{
  globalThis.fetch=async(url,opts)=>{
   assert.equal(url,"https://api.upbit.com/v1/ticker/all?quote_currencies=KRW");
   assert.equal(opts.headers.Authorization,undefined);
   return {ok:true,json:async()=>[{market:"KRW-BTC",trade_price:100000000}]};
  };
  await cryptoApi(req,res);assert.equal(status,200);assert.equal(body.quotes["CRYPTO:BTC"].price,100000000);
  globalThis.fetch=async()=>({ok:false});
  await cryptoApi(req,res);assert.equal(status,502);
 }finally{globalThis.fetch=old;}
});
