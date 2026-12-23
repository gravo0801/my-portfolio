import {useState} from "react";
import {holdingQuote, validateCryptoHolding} from "./crypto-portfolio.js";
const won = v => Number.isFinite(v) ? Math.round(v).toLocaleString("ko-KR")+"원" : "—";
const amount = v => Number(v).toLocaleString("ko-KR",{maximumFractionDigits:12});
const blank=()=>({ticker:"",name:"",broker:"업비트",quantity:"",avgPrice:""});
const panel={background:"rgba(255,255,255,0.04)",border:"1px solid rgba(255,255,255,0.12)",borderRadius:12,padding:14,minWidth:0};
const btn={border:"1px solid #64748b",background:"rgba(255,255,255,.06)",color:"#e2e8f0",borderRadius:8,padding:"10px 12px",cursor:"pointer",minHeight:44};
const input={...btn,width:"100%",fontSize:14,boxSizing:"border-box",background:"#0f172a"};
export default function CryptoPortfolio({holdings,prices,trades,onChange,onRefresh,loading,storageError}) {
  const coins=holdings.filter(h=>h.market==="CRYPTO");
  const [editing,setEditing]=useState(null);
  const [draft,setDraft]=useState(blank);
  const [original,setOriginal]=useState(null);
  const [error,setError]=useState("");
  const [hide,setHide]=useState(false);
  const rows=coins.map(h=>{
    const q=holdingQuote(prices,h);
    const quantity=Number(h.quantity), avg=Number(h.avgPrice);
    const valid=Number.isFinite(quantity)&&quantity>0&&Number.isFinite(avg)&&avg>=0;
    const stale=q && Number.isFinite(q.quoteAt) && Date.now()-q.quoteAt>15*60000;
    return {...h,q,valid,stale,cost:valid?quantity*avg:null,value:valid?quantity*(q?.price??avg):null};
  });
  const incomplete=rows.some(h=>!h.valid);
  const estimate=rows.some(h=>!h.q||h.stale);
  const cost=incomplete?null:rows.reduce((a,h)=>a+h.cost,0);
  const value=incomplete?null:rows.reduce((a,h)=>a+h.value,0);
  const fmt=v=>hide?"●●●●●":won(v);
  const cryptoTrades=trades.filter(t=>t.portfolio==="p5"||t.market==="CRYPTO"||t.marketType==="CRYPTO").slice().sort((a,b)=>String(b.date||"").localeCompare(String(a.date||"")));
  function start(h) {
    setError("");setEditing(h?h.id:"new");setOriginal(h?JSON.stringify([h.ticker,h.name,h.broker,h.quantity,h.avgPrice]):null);
    setDraft(h?{ticker:h.ticker,name:h.name||"",broker:h.broker||"",quantity:String(h.quantity),avgPrice:String(h.avgPrice)}:blank());
  }
  function save(e) {
    e.preventDefault();
    try {
      const record=validateCryptoHolding(draft,holdings,editing);
      if (editing!=="new"&&!coins.some(h=>h.id===editing && original===JSON.stringify([h.ticker,h.name,h.broker,h.quantity,h.avgPrice]))) throw new Error("다른 기기에서 기록이 변경되었습니다. 다시 열어 확인하세요.");
      onChange(prev=>editing==="new"?[...prev,{...record,id:Math.max(Date.now(),...prev.map(h=>Number(h.id)||0))+1}]:
        prev.map(h=>h.market==="CRYPTO"&&h.id===editing?{...h,...record}:h));
      setEditing(null);setError("");
    } catch(err){setError(err.message);}
  }
  return <section style={{display:"grid",gap:12}}>
    <div style={panel}>
      <div style={{display:"flex",justifyContent:"space-between",gap:8,alignItems:"center",flexWrap:"wrap"}}>
        <div><h2 style={{margin:0,fontSize:20,color:"#c4b5fd"}}>P5 가상자산</h2><div style={{fontSize:12,color:"#cbd5e1",marginTop:5}}>계좌 API 미연동 · 기존 코인 기록과 수동 보유잔고</div></div>
        <button style={btn} onClick={()=>setHide(v=>!v)}>{hide?"금액 보기":"금액 숨김"}</button>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(130px,1fr))",gap:10,marginTop:14}}>
        {[[estimate?"추정 평가금액":"평가금액",value],["매입원금",cost],["평가손익",value!==null&&cost!==null?value-cost:null]].map(([label,v])=><div key={label} style={{background:"#0f172a",padding:10,borderRadius:9}}><div style={{fontSize:12,color:"#94a3b8"}}>{label}</div><strong style={{fontSize:16,overflowWrap:"anywhere"}}>{fmt(v)}</strong></div>)}
      </div>
      <p style={{fontSize:12,color:"#94a3b8",marginBottom:0}}>코인 보유분만 집계합니다. 원화 예수금과 입출금은 미포함. 시세 미수신 시 입력 평단가로 추정하며 기존 기록은 수정 없이 표시됩니다.</p>
    </div>
    <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
      <button style={btn} onClick={()=>start(null)} disabled={!!storageError}>＋ 코인 등록</button>
      <button style={btn} onClick={onRefresh} disabled={loading}>{loading?"시세 갱신 중…":"시세 새로고침"}</button>
    </div>
    {storageError&&<p role="alert" style={{color:"#fca5a5"}}>저장 오류가 해결된 뒤 수정하세요.</p>}
    {editing!==null&&<form onSubmit={save} style={panel}>
      <h3 style={{marginTop:0}}>{editing==="new"?"코인 등록":"보유잔고 수정"}</h3>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:10}}>
        {[["ticker","코인 티커 (BTC 등)"],["name","코인명"],["broker","거래소 / 계좌"],["quantity","보유수량"],["avgPrice","평균매입가 (원)"]].map(([key,label])=><label key={key} style={{fontSize:12,color:"#cbd5e1"}}>{label}<input style={input} value={draft[key]} type={["quantity","avgPrice"].includes(key)?"number":"text"} step="any" onChange={e=>setDraft(p=>({...p,[key]:e.target.value}))}/></label>)}
      </div>
      {error&&<p role="alert" style={{color:"#fca5a5"}}>{error}</p>}
      <div style={{display:"flex",gap:8,marginTop:12}}><button type="submit" style={btn} disabled={!!storageError}>저장</button><button type="button" style={btn} onClick={()=>setEditing(null)}>취소</button></div>
    </form>}
    {!rows.length&&<div style={panel}>등록된 코인이 없습니다.</div>}
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,260px),1fr))",gap:10}}>
      {rows.map(h=><article key={h.id} style={panel}>
        <div style={{display:"flex",justifyContent:"space-between",gap:8,alignItems:"start"}}><div><strong>{h.name||h.ticker}</strong><div style={{color:"#a78bfa",fontSize:12}}>{h.ticker} · {h.broker||"거래소 미지정"}</div></div><button disabled={!!storageError} style={btn} onClick={()=>start(h)}>수정</button></div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginTop:10,fontSize:13}}>
          <div>수량 <strong>{hide?"●●●●●":amount(h.quantity)}</strong></div><div>평단 {fmt(Number(h.avgPrice))}</div>
          <div>현재가 {fmt(h.q?.price??Number(h.avgPrice))}</div><div>평가액 <strong>{fmt(h.value)}</strong></div>
        </div>
        <div style={{fontSize:12,color:"#94a3b8",marginTop:8}}>{h.q?.source==="upbit"?"업비트 공개 KRW 시세":h.q?.source==="coingecko"?"CoinGecko KRW 참고 시세":"시세 없음 · 평단가 기준"}{h.stale?" · 이전 시세":""}</div>
        <div style={{fontSize:12,marginTop:6}}>평가손익 {fmt(h.valid?h.value-h.cost:null)}</div>
        <button disabled={!!storageError} style={{...btn,marginTop:10,color:"#fca5a5"}} onClick={()=>{if(window.confirm(h.ticker+" 보유기록을 삭제할까요?"))onChange(prev=>prev.filter(x=>!(x.market==="CRYPTO"&&x.id===h.id)));}}>기록 삭제</button>
      </article>)}
    </div>
    <div style={panel}><strong>기존 코인 거래내역</strong><p style={{color:"#94a3b8",fontSize:12}}>코인으로 명시된 기존 기록만 표시합니다. 거래소 계좌 내역 자동 수집은 추후 연결합니다.</p>
      {cryptoTrades.length?cryptoTrades.map(t=><div key={t.id} style={{display:"flex",justifyContent:"space-between",gap:8,padding:"8px 0",borderTop:"1px solid #334155",flexWrap:"wrap",fontSize:13}}><span>{t.date} · {t.ticker} · {t.type==="buy"?"매수":t.type==="sell"?"매도":t.type}</span><span>{hide?"●●●●●":amount(t.quantity)+"개 · "+Number(t.price).toLocaleString("ko-KR")+(t.cur==="USD"?" USD":t.cur==="KRW"?" KRW":" (기록 통화 미확인)")}</span></div>):<div style={{fontSize:13,color:"#94a3b8"}}>표시할 코인 거래내역 없음</div>}
    </div>
  </section>
}
