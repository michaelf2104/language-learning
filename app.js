{
const {useState,useEffect,useMemo,useRef,useCallback}=React;
const html=htm.bind(React.createElement);

const PRON=["ich","du","er/sie/es","wir","ihr","sie"];
const IMPW=["du","wir","ihr / Sie"];
const PRON_T=["ich (Mann)","du (Mann)","er","wir","ihr","sie (Männer / gemischt)"];
const PRON_TF=["ich (Frau)","du (Frau)","sie","wir (Frauen)","ihr (Frauen)","sie (Frauen)"];
const GENDER=[["m","Mann"],["f","Frau"]];
const BUD=["budu","budeš","bude","budeme","budete","budou"];
const TOPS=[[100,"Top 100"],[250,"Top 250"],[0,"Alle"]];
const ONLY=[["all","Alle Karten"],["weak","Nur Fehler"]];
const W=[20,10,4,2,1];
const KEY="cz-verbs-v2",TKEY="cz-tab";
const isWeak=s=>!!s&&s.b<3&&(s.w>0||s.b<2);

// Rules (the same text as the Regeln tab)
const R={
  at:{name:"-at",ex:"dělat",stem:"děl",cut:"-at",p:["ám","áš","á","áme","áte","ají"],i:["ej","ejme","ejte"]},
  ovat:{name:"-ovat",ex:"pracovat",stem:"prac",cut:"-ovat",p:["uju","uješ","uje","ujeme","ujete","ujou"],i:["uj","ujme","ujte"],note:"Im Schriftlichen stehen statt -uju und -ujou oft -uji und -ují."},
  it:{name:"-it",ex:"mluvit",stem:"mluv",cut:"-it",p:["ím","íš","í","íme","íte","í"],i:["","me","te"],note:"„er“ und „sie (Plural)“ sind gleich. Befehl: nur der Stamm. Endet der Stamm auf zwei Konsonanten, kommt ein -i dazu: myslit → mysli."},
  et:{name:"-et / -ět",ex:"bydlet",stem:"bydl",cut:"-et",p:["ím","íš","í","íme","íte","í"],i:null,note:"Manche Verben haben für „sie (Plural)“ -ějí: rozumět → rozumějí. Befehl: unterschiedlich, pro Verb lernen."},
  nout:{name:"-nout",ex:"sednout",stem:"sed",cut:"-nout",p:["nu","neš","ne","neme","nete","nou"],i:["ni","něme","něte"]},
};
const RG=["at","ovat","it","et","nout"];
const HELP=[" jsem"," jsi",""," jsme"," jste",""];
const PE=["-l jsem","-l jsi","-l","-li jsme","-li jste","-li"];
const PAST_HINT="Vergangenheit: -t weg → -l, dazu jsem / jsi / – / -li jsme / -li jste / -li";
const PE_F=["-la jsem","-la jsi","-la","-ly jsme","-ly jste","-ly"];
const PAST_HINT_F="Vergangenheit (Frau): -t weg → -la, dazu jsem / jsi / – / -ly jsme / -ly jste / -ly";
const FUT_HINT="Zukunft: unvollendet → budu + Infinitiv · vollendet → Gegenwartsform (udělám)";
const FUT_EXC=[["být","budu (nicht „budu být“)"],["jít","půjdu"],["jet","pojedu"],["letět","poletím"],["běžet","poběžím"],["nést","ponesu"],["vést","povedu"]];
const EXC=[["mít","měl"],["chtít","chtěl"],["jít","šel"],["moct","mohl"],["jíst","jedl"],["číst","četl"],["říct","řekl"],["vzít","vzal"],["začít","začal"],["zavřít","zavřel"]];
// is the past form built by the rule? (-t → -l, short vowel in short verbs, -nout → -nul)
function pastBase(v){
  if(!v.t)return null;
  const{inf,sfx}=split(v),act=sfx?v.t[2].slice(0,-sfx.length):v.t[2],st=inf.slice(0,-1);
  const sh=st.slice(0,-1)+({"á":"a","í":"i","ý":"y"}[st.slice(-1)]||st.slice(-1));
  if(act===st+"l"||act===sh+"l"||(inf.endsWith("nout")&&act===inf.slice(0,-3)+"ul"))return act;
  return null;
}
const pastForm=(base,k,sfx,fem)=>base+(fem?(k>=3?"y":"a"):(k>=3?"i":""))+HELP[k]+sfx;
const budForm=(v,k)=>{const{inf,sfx}=split(v);return BUD[k]+sfx+" "+inf};
const CUT={at:2,ovat:4,it:2,et:2,nout:4};
const dash=e=>e?"-"+e:"–";
const ruleHint=(g,imp)=>{const r=R[g];return imp?`${r.name}: ${r.cut} weg → ${r.i.map(dash).join(", ")}`:`${r.name}: ${r.cut} weg → ${r.p.map(dash).join(", ")}`};

const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))||d}catch(e){return d}};
const store=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const aspect=v=>v.a==="v"?"vollendet":"unvollendet";
const split=v=>{const m=v.cz.match(/ (se|si)$/);const sfx=m?m[0]:"";return{inf:sfx?v.cz.slice(0,-sfx.length):v.cz,sfx}};
const firstN=(cands,bad,n)=>{const out=[];for(const x of cands){if(x&&!bad.has(x)&&!out.includes(x))out.push(x);if(out.length===n)break}return out};

/* ---------- verb quiz ---------- */
const VMODES=[["all","Alles"],["inf","Infinitiv"],["p","Gegenwart"],["t","Vergangenheit"],["f","Zukunft"],["i","Befehl"]];
const VGROUPS=[["all","Alle"],["at","-at"],["ovat","-ovat"],["it","-it"],["et","-et / -ět"],["nout","-nout"],["x","Unregelmäßig"]];
const pastOf=(v,fem)=>fem?v.tf:v.t;
const pronT=fem=>fem?PRON_TF:PRON_T;

function verbPool(V,{mode,group,top,gender}){
  const out=[],fem=gender==="f",has=m=>mode==="all"||mode===m;
  V.forEach((v,n)=>{
    if(top&&n>=top)return;
    if(group!=="all"&&v.g!==group)return;
    if(has("inf"))out.push({id:v.cz+"|inf",t:"inf",n});
    if(has("p")&&v.a!=="v")for(let k=0;k<6;k++)out.push({id:v.cz+"|p"+k,t:"p",n,k});
    if(has("t")&&pastOf(v,fem))for(let k=0;k<6;k++)out.push({id:v.cz+(fem?"|tf":"|t")+k,t:"t",n,k,fem});
    if(has("f"))for(let k=0;k<6;k++)out.push({id:v.cz+(v.a==="v"?"|p":"|f")+k,t:"f",n,k});
    if(v.i&&has("i"))for(let k=0;k<3;k++)out.push({id:v.cz+"|i"+k,t:"i",n,k});
  });
  return out;
}

function verbQuestion(V,c){
  const v=V[c.n];let kind,who="",ans,cands,bad=new Set();
  if(c.t==="inf"){
    kind="Infinitiv · "+aspect(v);ans=v.cz;
    const others=V.filter(x=>x.cz!==v.cz&&x.de!==v.de);
    cands=[...shuffle(others.filter(x=>x.g===v.g&&x.a===v.a)),...shuffle(others)].map(x=>x.cz);
  }else if(c.t==="p"){
    kind="Gegenwart";who=PRON[c.k];ans=v.p[c.k];
    (v.pv[c.k]||[]).forEach(x=>bad.add(x));
    cands=[...shuffle(v.p),...(v.i?shuffle(v.i):[])];
  }else if(c.t==="t"){
    const f=pastOf(v,c.fem),o=pastOf(v,!c.fem);
    kind="Vergangenheit";who=pronT(c.fem)[c.k];ans=f[c.k];
    cands=[...shuffle(f),o&&o[c.k],v.p[c.k]];
  }else if(c.t==="f"){
    who=PRON[c.k];
    if(v.a==="v"){kind="Zukunft · vollendet";ans=v.p[c.k];(v.pv[c.k]||[]).forEach(x=>bad.add(x));cands=[budForm(v,c.k),...shuffle(v.p)]}
    else{kind="Zukunft · unvollendet";ans=v.fu[c.k];cands=[v.p[c.k],...shuffle(v.fu)]}
  }else{
    kind="Befehl an "+IMPW[c.k];ans=v.i[c.k];
    (v.iv[c.k]||[]).forEach(x=>bad.add(x));
    cands=[...shuffle(v.i),v.p[[1,3,4][c.k]],...shuffle(v.p)];
  }
  bad.add(ans);
  return{c,kind,who,prompt:v.de,ans,opts:shuffle([ans,...firstN(cands,bad,3)]),after:`${v.cz} · ${v.de}`};
}

/* ---------- rule quiz ---------- */
const RMODES=[["all","Alles"],["end","Endungen"],["grp","Gruppe"],["app","Anwenden"],["t","Vergangenheit"],["f","Zukunft"]];
const RGROUPS=[["all","Alle"],["at","-at"],["ovat","-ovat"],["it","-it"],["et","-et / -ět"],["nout","-nout"]];
const ruleForm=(g,stem,t,k)=>{const e=t==="p"?R[g].p[k]:R[g].i&&R[g].i[k];return e==null?null:stem+e};

function rulePool(V,{mode,group,top,gender}){
  const gs=RG.filter(g=>group==="all"||g===group),out=[],fem=gender==="f",has=m=>mode==="all"||mode===m;
  if(has("end"))gs.forEach(g=>{
    for(let k=0;k<6;k++)out.push({id:`R|end|${g}|p${k}`,t:"end",g,s:"p",k});
    if(R[g].i&&g!=="it")for(let k=0;k<3;k++)out.push({id:`R|end|${g}|i${k}`,t:"end",g,s:"i",k});
  });
  if(has("t"))for(let k=0;k<6;k++)out.push({id:`R|end|${fem?"pstf":"pst"}|${k}`,t:"pend",k,fem});
  if(has("f"))for(let k=0;k<6;k++)out.push({id:`R|end|bud|${k}`,t:"fend",k});
  V.forEach((v,n)=>{
    if(top&&n>=top)return;
    const inG=group==="all"||v.g===group;
    if(has("t")&&inG&&pastBase(v)){
      const{sfx}=split(v),b=pastBase(v),f=pastOf(v,fem);
      for(let k=0;k<6;k++)if(f&&pastForm(b,k,sfx,fem)===f[k])out.push({id:`R|${fem?"pstf":"pst"}|${v.cz}|${k}`,t:"pst",n,k,fem});
    }
    if(has("f")&&inG)for(let k=0;k<6;k++)if(v.a==="v"||v.fu[k]===budForm(v,k))out.push({id:`R|fut|${v.cz}|${k}`,t:"fut",n,k});
    if(!gs.includes(v.g))return;
    if(has("grp"))out.push({id:`R|grp|${v.cz}`,t:"grp",n,g:v.g});
    if(has("app")){
      const{inf,sfx}=split(v),stem=inf.slice(0,-CUT[v.g]);
      for(let k=0;k<6;k++)if(ruleForm(v.g,stem,"p",k)+sfx===v.p[k])out.push({id:`R|app|${v.cz}|p${k}`,t:"app",n,g:v.g,s:"p",k});
      if(v.i&&v.g!=="it"&&v.g!=="et")for(let k=0;k<3;k++)if(ruleForm(v.g,stem,"i",k)+sfx===v.i[k])out.push({id:`R|app|${v.cz}|i${k}`,t:"app",n,g:v.g,s:"i",k});
    }
  });
  return out;
}

function ruleQuestion(V,c){
  if(c.t==="pend"){
    const L=c.fem?PE_F:PE,ans=L[c.k];
    const cands=[(c.fem?PE:PE_F)[c.k],...shuffle(L)];
    return{c,kind:"Endung wählen · Vergangenheit",who:pronT(c.fem)[c.k],prompt:c.fem?"-t → -la":"-t → -l",ans,opts:shuffle([ans,...firstN(cands,new Set([ans]),3)]),hint:c.fem?PAST_HINT_F:PAST_HINT};
  }
  if(c.t==="pst"){
    const v=V[c.n],{sfx}=split(v),base=pastBase(v),ans=pastOf(v,c.fem)[c.k];
    const cands=[pastForm(base,c.k,sfx,!c.fem),...shuffle([0,1,2,3,4,5].filter(k=>k!==c.k)).map(k=>pastForm(base,k,sfx,c.fem)),v.p[c.k]];
    return{c,kind:"Vergangenheit bilden",who:pronT(c.fem)[c.k],prompt:v.cz,ans,opts:shuffle([ans,...firstN(cands,new Set([ans]),3)]),hint:c.fem?PAST_HINT_F:PAST_HINT,after:v.de};
  }
  if(c.t==="fend"){
    const ans=BUD[c.k];
    return{c,kind:"Endung wählen · Zukunft",who:PRON[c.k],prompt:"budu + Infinitiv",ans,opts:shuffle([ans,...shuffle(BUD.filter(x=>x!==ans)).slice(0,3)]),hint:FUT_HINT};
  }
  if(c.t==="fut"){
    const v=V[c.n];let ans,cands;
    if(v.a==="v"){ans=v.p[c.k];cands=[budForm(v,c.k),...shuffle(v.p)]}
    else{ans=v.fu[c.k];cands=[v.p[c.k],...shuffle([0,1,2,3,4,5].filter(k=>k!==c.k)).map(k=>budForm(v,k))]}
    const bad=new Set([ans,...(v.a==="v"?(v.pv[c.k]||[]):[])]);
    return{c,kind:"Zukunft bilden · "+aspect(v),who:PRON[c.k],prompt:v.cz,ans,opts:shuffle([ans,...firstN(cands,bad,3)]),hint:FUT_HINT,after:v.de};
  }
  const who=c.s==="i"?"Befehl an "+IMPW[c.k]:c.s==="p"?PRON[c.k]:"";
  if(c.t==="end"){
    const pick=g=>c.s==="p"?R[g].p[c.k]:R[g].i&&R[g].i[c.k];
    const ans=dash(pick(c.g));
    const cands=[...shuffle(RG.filter(g=>g!==c.g)).map(g=>pick(g)),...shuffle(c.s==="p"?R[c.g].p:R[c.g].i)].filter(e=>e!=null).map(dash);
    return{c,kind:"Endung wählen",who,prompt:R[c.g].name,ans,opts:shuffle([ans,...firstN(cands,new Set([ans]),3)]),hint:ruleHint(c.g,c.s==="i")};
  }
  const v=V[c.n];
  if(c.t==="grp"){
    const ans=R[c.g].name;
    const cands=shuffle(RG.filter(g=>g!==c.g)).map(g=>R[g].name);
    return{c,kind:"Gruppe erkennen",who:"",prompt:v.cz,ans,opts:shuffle([ans,...cands.slice(0,3)]),hint:ruleHint(c.g,false),after:v.de};
  }
  const{inf,sfx}=split(v),stem=inf.slice(0,-CUT[c.g]);
  const ans=c.s==="p"?v.p[c.k]:v.i[c.k];
  const bad=new Set([ans,...((c.s==="p"?v.pv:v.iv)[c.k]||[])]);
  const cands=shuffle(["at","ovat","it","nout"].filter(g=>g!==c.g)).map(g=>{const f=ruleForm(g,stem,c.s,c.k);return f==null?null:f+sfx});
  const more=shuffle((c.s==="p"?R[c.g].p:R[c.g].i).map(e=>stem+e+sfx));
  return{c,kind:"Regel anwenden",who,prompt:v.cz,ans,opts:shuffle([ans,...firstN([...cands,...more],bad,3)]),hint:ruleHint(c.g,c.s==="i"),after:v.de};
}

/* ---------- shared quiz ---------- */
const vkey=c=>c.n!=null?"v"+c.n:c.g!=null?"g"+c.g:c.t;
// Picks the next card: never the same verb as in the last 3 questions (if possible),
// new cards come at random from the next 8 verbs that still have new cards.
function pickCard(pool,S,recent,recentV){
  const avoid=c=>recent.includes(c.id)||recentV.includes(vkey(c));
  let fresh=pool.filter(c=>!avoid(c));
  if(!fresh.length)fresh=pool.filter(c=>!recent.includes(c.id));
  if(!fresh.length)fresh=pool;
  const seen=fresh.filter(c=>S[c.id]);
  const learning=pool.filter(c=>S[c.id]&&S[c.id].b<=1).length;
  const unseenAll=fresh.filter(c=>!S[c.id]);
  if(unseenAll.length&&(seen.length===0||(learning<15&&Math.random()<0.4))){
    const win=[];for(const c of unseenAll){const k=vkey(c);if(!win.includes(k)){win.push(k);if(win.length===8)break}}
    const cand=unseenAll.filter(c=>win.includes(vkey(c)));
    return cand[Math.random()*cand.length|0];
  }
  if(!seen.length)return fresh[Math.random()*fresh.length|0];
  let tot=0;const w=seen.map(c=>{const x=W[S[c.id].b];tot+=x;return x});
  let r=Math.random()*tot,i=0;while(i<w.length-1&&r>w[i]){r-=w[i];i++}
  return seen[i];
}

function Chips({items,value,onPick}){
  return html`<div class="chips">${items.map(([k,l])=>html`<button key=${k} aria-pressed=${value===k} onClick=${()=>onPick(k)}>${l}</button>`)}</div>`;
}

const KINDS={
  verbs:{modes:VMODES,groups:VGROUPS,pool:verbPool,question:verbQuestion,skey:"cz-verbs-settings"},
  rules:{modes:RMODES,groups:RGROUPS,pool:rulePool,question:ruleQuestion,skey:"cz-rules-settings"},
};

function Quiz({V,kind,S,setS}){
  const K=KINDS[kind];
  const [cfg,setCfg]=useState(()=>({mode:"all",group:"all",top:100,only:"all",gender:"m",...load(K.skey,{})}));
  const [q,setQ]=useState(null);
  const [picked,setPicked]=useState(null);
  const [open,setOpen]=useState(false);
  const [score,setScore]=useState({ok:0,bad:0});
  const [armed,setArmed]=useState(false);
  const recent=useRef([]),recentV=useRef([]);const Sref=useRef(S);Sref.current=S;
  const cfgRef=useRef(cfg);cfgRef.current=cfg;
  const timer=useRef(0);useEffect(()=>()=>clearTimeout(timer.current),[]);

  const pool=useMemo(()=>K.pool(V,cfg),[V,cfg]);
  const next=useCallback(()=>{
    const P=cfgRef.current.only==="weak"?pool.filter(c=>isWeak(Sref.current[c.id])):pool;
    if(!P.length){setQ(null);return}
    const c=pickCard(P,Sref.current,recent.current,recentV.current);
    recent.current=[...recent.current,c.id].slice(-5);
    recentV.current=[...recentV.current,vkey(c)].slice(-3);
    setPicked(null);setQ(K.question(V,c));
  },[pool,V]);

  useEffect(()=>{store(K.skey,cfg);recent.current=[];next()},[cfg]);

  const choose=o=>{
    if(picked!==null||!q)return;
    const right=o===q.ans,prev=S[q.c.id];
    const b=right?(prev?Math.min(4,prev.b+1):2):0;
    const nS={...S,[q.c.id]:{b,w:(prev?.w||0)+(right?0:1)}};setS(nS);store(KEY,nS);Sref.current=nS;
    setScore(s=>right?{...s,ok:s.ok+1}:{...s,bad:s.bad+1});
    setPicked(o);
    timer.current=setTimeout(next,right?650:(q.hint?2600:1700));
  };

  useEffect(()=>{
    const h=e=>{const i="1234".indexOf(e.key);if(i>=0&&q&&q.opts[i])choose(q.opts[i])};
    addEventListener("keydown",h);return()=>removeEventListener("keydown",h);
  });

  const known=pool.filter(c=>S[c.id]&&S[c.id].b>=3).length;
  const weak=pool.filter(c=>isWeak(S[c.id])).length;
  const isW=cfg.only==="weak";
  const set=p=>setCfg(c=>({...c,...p}));
  const reset=()=>{
    if(!armed){setArmed(true);setTimeout(()=>setArmed(false),3000);return}
    const nS={...S};pool.forEach(c=>delete nS[c.id]);
    setS(nS);store(KEY,nS);Sref.current=nS;setScore({ok:0,bad:0});setArmed(false);recent.current=[];next();
  };
  const wrong=picked!==null&&q&&picked!==q.ans;
  const after=picked===null||!q?"":wrong&&q.hint?q.hint:(q.after||"");

  return html`<div class="quiz">
    <div class="top">
      <div class="stats"><span>Richtig <b>${score.ok}</b></span><span>Falsch <b>${score.bad}</b></span>${isW?html`<span>Fehler übrig <b>${weak}</b></span>`:html`<span>Sitzt <b>${known} / ${pool.length}</b></span>`}</div>
      <button class="gear" aria-expanded=${open} onClick=${()=>setOpen(!open)}>Filter</button>
    </div>
    ${open&&html`<div class="panel">
      <div class="row"><span>Abfrage</span><${Chips} items=${K.modes} value=${cfg.mode} onPick=${m=>set({mode:m})}/></div>
      <div class="row"><span>Karten</span><${Chips} items=${ONLY} value=${cfg.only} onPick=${o=>set({only:o})}/></div>
      <div class="row"><span>Vergangenheit als</span><${Chips} items=${GENDER} value=${cfg.gender} onPick=${g=>set({gender:g})}/></div>
      <div class="row"><span>Verbgruppe</span><${Chips} items=${K.groups} value=${cfg.group} onPick=${g=>set({group:g})}/></div>
      <div class="row"><span>Häufigkeit</span><${Chips} items=${TOPS} value=${cfg.top} onPick=${t=>set({top:t})}/></div>
      <button class="reset" onClick=${reset}>${armed?"Sicher? Nochmal tippen":"Fortschritt in diesem Filter zurücksetzen"}</button>
    </div>`}
    ${q?html`
      <div class="q">
        <div class="kind">${q.kind}</div>
        ${q.who&&html`<div class="who">${q.who}</div>`}
        <div class="prompt">${q.prompt}</div>
        <div class=${"after"+(wrong&&q.hint?" hint":"")}>${after}</div>
      </div>
      <div class="opts">${q.opts.map(o=>{
        const cls=picked===null?"":o===q.ans?"ok":o===picked?"bad":"";
        return html`<button key=${o} class=${cls} disabled=${picked!==null} onClick=${()=>choose(o)}>${o}</button>`;
      })}</div>`
    :html`<div class="empty">${isW?"Keine Fehler-Karten mehr. Alles, was du falsch hattest, sitzt jetzt.":"Keine Karten für diesen Filter."}</div>`}
  </div>`;
}

/* ---------- rules page ---------- */
const SUBS=[["p","Gegenwart"],["t","Vergangenheit"],["f","Zukunft"]];
const RKEY="cz-rules-sub";
function PersonTable({who,ends,forms}){
  return html`<table><tbody>${who.map((p,k)=>html`<tr key=${k}><td>${p}</td><td class="end">${ends[k]}</td><td>${forms[k]}</td></tr>`)}</tbody></table>`;
}
function RulesPresent(){
  return html`<${React.Fragment}>
    <p class="lead">Immer gleich: <b>Endung entfernen</b>, dann die <b>neue Endung anhängen</b>.</p>
    ${RG.map(g=>{const r=R[g];return html`<section key=${g} class="rule">
      <h2>${r.name}</h2>
      <div class="ex">${r.ex} → ${r.cut} weg → <b>${r.stem}-</b></div>
      <${PersonTable} who=${PRON} ends=${r.p.map(dash)} forms=${r.p.map(e=>r.stem+e)}/>
      ${r.i&&html`<div class="imp"><span>Befehl (du / wir / ihr)</span><b>${r.i.map(dash).join(", ")}</b><span>${r.i.map(e=>r.stem+e).join(", ")}</span></div>`}
      ${r.note&&html`<p class="note">${r.note}</p>`}
    </section>`})}
    <section class="rule"><h2>Unregelmäßig</h2><p class="note">být, mít, jít, chtít … Für diese Verben gibt es keine Regel. Du lernst sie einzeln im Tab „Verben“ mit dem Filter „Unregelmäßig“.</p></section>
  <//>`;
}
function RulesPast(){
  return html`<${React.Fragment}>
    <p class="lead">Es gibt nur <b>eine</b> Vergangenheit: <i>dělal jsem</i> = ich machte / ich habe gemacht.</p>
    <section class="rule">
      <h2>Mann: -t → -l</h2>
      <div class="ex">dělat → -t weg → <b>dělal</b>, dazu ein Hilfswort von <i>být</i>. Im Plural <b>-li</b>.</div>
      <${PersonTable} who=${PRON_T} ends=${PE} forms=${PRON_T.map((_,k)=>pastForm("dělal",k,"",false))}/>
    </section>
    <section class="rule">
      <h2>Frau: -t → -la</h2>
      <div class="ex">dělat → -t weg → <b>dělala</b>. Im Plural (nur Frauen) <b>-ly</b>.</div>
      <${PersonTable} who=${PRON_TF} ends=${PE_F} forms=${PRON_TF.map((_,k)=>pastForm("dělal",k,"",true))}/>
    </section>
    <section class="rule">
      <h2>Gut zu wissen</h2>
      <p class="note">Bei „er/sie“ und „sie (Plural)“ gibt es kein Hilfswort. <i>se/si</i> steht am Ende: <i>ptal jsem se</i>.</p>
      <p class="note">Kurze Verben machen den Vokal kurz: dát → dal, pít → pil. Bei -nout: sednout → sednul.</p>
      <p class="note">„es“ endet auf -lo: <i>bylo</i> = es war.</p>
    </section>
    <section class="rule">
      <h2>Wichtige Ausnahmen</h2>
      <table><tbody>${EXC.map(([a,b])=>html`<tr key=${a}><td>${a}</td><td>${b}</td></tr>`)}</tbody></table>
      <p class="note">Mit Vorsilbe genauso: přijít → přišel, odejít → odešel. Als Frau: šla, měla, mohla …</p>
    </section>
  <//>`;
}
function RulesFuture(){
  return html`<${React.Fragment}>
    <p class="lead">Es gibt <b>eine</b> Zukunft. Wie du sie bildest, hängt vom Aspekt ab.</p>
    <section class="rule">
      <h2>Unvollendet: budu + Infinitiv</h2>
      <div class="ex">dělat → <b>budu dělat</b> = ich werde machen</div>
      <${PersonTable} who=${PRON} ends=${BUD} forms=${BUD.map(b=>b+" dělat")}/>
      <p class="note"><i>se/si</i> steht direkt nach budu: <i>budu se ptát</i>.</p>
    </section>
    <section class="rule">
      <h2>Vollendet: Gegenwartsform</h2>
      <div class="ex">udělat → <b>udělám</b> = ich werde machen (und fertig sein)</div>
      <p class="note">Die Formen sehen aus wie Gegenwart, bedeuten aber Zukunft. Mit budu geht es nicht: <s>budu udělat</s>.</p>
    </section>
    <section class="rule">
      <h2>Ausnahmen</h2>
      <table><tbody>${FUT_EXC.map(([a,b])=>html`<tr key=${a}><td>${a}</td><td>${b}</td></tr>`)}</tbody></table>
      <p class="note">Bewegungsverben bekommen po-/pů- statt budu.</p>
    </section>
  <//>`;
}
function Rules(){
  const [sub,setSub]=useState(()=>load(RKEY,"p"));
  useEffect(()=>store(RKEY,sub),[sub]);
  return html`<div class="rules">
    <nav class="tabs sub">${SUBS.map(([k,l])=>html`<button key=${k} aria-pressed=${sub===k} onClick=${()=>setSub(k)}>${l}</button>`)}</nav>
    ${sub==="p"?html`<${RulesPresent}/>`:sub==="t"?html`<${RulesPast}/>`:html`<${RulesFuture}/>`}
  </div>`;
}

/* ---------- app shell ---------- */
const TABS=[["verbs","Verben"],["rules","Regeln üben"],["ref","Regeln"]];
function Home({V,S,open}){
  const known=Object.entries(S).filter(([k,s])=>!k.startsWith("R|")&&s.b>=3).length;
  return html`<div class="home">
    <h1>Čeština</h1>
    <p class="sub">Was möchtest du üben?</p>
    <div class="cats">
      <button class="cat" onClick=${open}>
        <b>Verben</b>
        <span>${V.length} Verben · ${known} Karten sitzen</span>
      </button>
      <div class="cat soon" aria-disabled="true"><b>Nomen</b><span>Kommt bald</span></div>
      <div class="cat soon" aria-disabled="true"><b>Adjektive</b><span>Kommt bald</span></div>
    </div>
  </div>`;
}
function App({V,boot}){
  const [screen,setScreen]=useState(boot.screen||"home");
  const [tab,setTab]=useState(()=>boot.tab||load(TKEY,"verbs"));
  const [S,setS]=useState(()=>load(KEY,{}));
  const st=useRef({});st.current={tab,screen};
  window.claude?.hot?.snapshot?.(()=>st.current);
  useEffect(()=>store(TKEY,tab),[tab]);
  if(screen==="home")return html`<div class="app"><${Home} V=${V} S=${S} open=${()=>setScreen("verbs")}/></div>`;
  return html`<div class="app">
    <button class="back" onClick=${()=>setScreen("home")}>‹ Übersicht</button>
    <nav class="tabs">${TABS.map(([k,l])=>html`<button key=${k} aria-pressed=${tab===k} onClick=${()=>setTab(k)}>${l}</button>`)}</nav>
    ${tab==="ref"?html`<${Rules}/>`:html`<${Quiz} key=${tab} V=${V} kind=${tab} S=${S} setS=${setS}/>`}
  </div>`;
}

function start(boot){
  fetch("verbs.json").then(r=>{if(!r.ok)throw 0;return r.json()}).then(V=>{
    ReactDOM.createRoot(document.getElementById("root")).render(html`<${App} V=${V} boot=${boot||{}}/>`);
  }).catch(()=>{document.querySelector(".empty").textContent="Die Verben konnten nicht geladen werden."});
}
const h=window.claude?.hot;
h?.ready?h.ready(d=>start(d&&d.screen?d:{})):start({});
}
