const APP_VERSION='1.1.0';
const KEY='mans-budzets-v1';
const MONTHS=['Janvāris','Februāris','Marts','Aprīlis','Maijs','Jūnijs','Jūlijs','Augusts','Septembris','Oktobris','Novembris','Decembris'];
const now=new Date();
const pad=n=>String(n).padStart(2,'0');
const CUR=now.getFullYear()+'-'+pad(now.getMonth()+1);
const TODAY=now.getDate();
let M=CUR, TAB='overview';
let S=load();

function load(){
  try{const r=localStorage.getItem(KEY);if(r){const d=JSON.parse(r);return Object.assign(blank(),d);}}catch(e){}
  return blank();
}
function blank(){return{income:[],bills:[],budgets:[],expenses:[],paid:{},goals:[],contrib:[],annual:[]}}
const monthsBetween=(a,b)=>{const[ay,am]=a.split('-').map(Number),[by,bm]=b.split('-').map(Number);return(by-ay)*12+(bm-am)};

/* krājmērķis konkrētā mēnesī */
function goalInfo(g,ym){
  const savedBefore=(+g.initial||0)+sum(S.contrib.filter(c=>c.goalId===g.id&&c.ym<ym),c=>c.amount);
  const done=S.contrib.find(c=>c.goalId===g.id&&c.ym===ym);
  const monthsLeft=g.deadline&&g.deadline>=ym?monthsBetween(ym,g.deadline)+1:1;
  const remaining=Math.max(0,g.target-savedBefore);
  const monthly=remaining>0?Math.ceil(remaining/monthsLeft*100)/100:0;
  return{...g,savedBefore,saved:savedBefore+(done?done.amount:0),monthly,monthsLeft,doneThis:!!done,doneAmt:done?done.amount:0};
}
/* gada maksājuma uzkrājums konkrētā mēnesī */
function annualInfo(a,ym){
  const k=((+ym.slice(5)-a.month)%12+12)%12;
  const months=Math.min(k===0?12:k,monthsBetween(a.from||ym,ym)+1);
  return{...a,monthly:a.amount/12,reserved:Math.min(a.amount,a.amount*months/12),due:k===0,paidNow:!!(S.paid[ym]&&S.paid[ym]['a_'+a.id])};
}
function save(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){toast('Neizdevās saglabāt pārlūkā — lejupielādē rezerves kopiju!')}}
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const eur=n=>(Math.round(n*100)/100).toLocaleString('lv-LV',{minimumFractionDigits:2,maximumFractionDigits:2})+' €';
const sum=(a,f)=>a.reduce((s,x)=>s+(+f(x)||0),0);
function addMonths(ym,n){let[y,m]=ym.split('-').map(Number);m+=n;while(m>12){m-=12;y++}while(m<1){m+=12;y--}return y+'-'+pad(m)}
const daysIn=ym=>{const[y,m]=ym.split('-').map(Number);return new Date(y,m,0).getDate()};
const dayOf=(item,ym)=>Math.min(+item.day||1,daysIn(ym));
const active=(it,ym)=>(!it.from||it.from<=ym)&&(!it.to||it.to>=ym);
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const mLabel=ym=>{const[y,m]=ym.split('-');return MONTHS[+m-1]+' '+y};
const fmtDate=d=>{const p=d.split('-');return p[2]+'.'+p[1]+'.'};

function shift(n){M=addMonths(M,n);render()}

/* ---------- aprēķini ---------- */
function billPaid(b,ym){
  const manual=S.paid[ym]&&S.paid[ym][b.id];
  if(manual!==undefined)return manual;
  if(b.auto&&(ym<CUR||(ym===CUR&&dayOf(b,ym)<=TODAY)))return true;
  return false;
}
function monthData(ym){
  const inc=S.income.filter(i=>i.recurring?active(i,ym):(i.date||'').startsWith(ym));
  const bills=S.bills.filter(b=>active(b,ym)).sort((a,b)=>dayOf(a,ym)-dayOf(b,ym));
  const budgets=S.budgets.filter(b=>active(b,ym));
  const exp=S.expenses.filter(e=>(e.date||'').startsWith(ym)).sort((a,b)=>a.date<b.date?-1:1);
  const bInfo=budgets.map(b=>{
    const items=exp.filter(e=>e.budgetId===b.id);
    const spent=sum(items.filter(e=>!e.planned),e=>e.amount);
    const planned=sum(items.filter(e=>e.planned),e=>e.amount);
    return{...b,items,spent,planned,used:spent+planned};
  });
  const oneoff=exp.filter(e=>!e.budgetId||!budgets.find(b=>b.id===e.budgetId));
  const tInc=sum(inc,i=>i.amount);
  const tBills=sum(bills,b=>b.amount);
  const tBillsPaid=sum(bills.filter(b=>billPaid(b,ym)),b=>b.amount);
  const tBudget=sum(bInfo,b=>Math.max(+b.amount,b.used));
  const tBudgetSpent=sum(bInfo,b=>b.spent);
  const tOne=sum(oneoff,e=>e.amount);
  const tOneSpent=sum(oneoff.filter(e=>!e.planned),e=>e.amount);
  const goals=S.goals.filter(g=>active(g,ym)).map(g=>goalInfo(g,ym)).filter(g=>g.monthly>0||g.doneThis);
  const annual=S.annual.filter(a=>active(a,ym)).map(a=>annualInfo(a,ym));
  const tGoals=sum(goals,g=>g.doneThis?g.doneAmt:g.monthly);
  const tReserve=sum(annual,a=>a.monthly);
  const spentAll=tBillsPaid+tBudgetSpent+tOneSpent;
  return{inc,bills,bInfo,oneoff,exp,tInc,tBills,tBillsPaid,tBudget,tBudgetSpent,tOne,tOneSpent,
    goals, annual, tGoals, tReserve, bRemain:sum(bInfo,b=>Math.max(0,b.amount-b.used)),
    free:tInc-tBills-tBudget-tOne-tGoals-tReserve, spentAll};
}

/* ---------- paziņojumi (vienmēr par šo mēnesi) ---------- */
function alerts(){
  const out=[];const d=monthData(CUR);
  d.bills.forEach(b=>{
    if(billPaid(b,CUR))return;
    const diff=dayOf(b,CUR)-TODAY;
    if(b.auto){if(diff>=0&&diff<=3)out.push(['info',`${b.name} — ${eur(b.amount)} tiks noņemts automātiski ${diff===0?'šodien':diff===1?'rīt':'pēc '+diff+' d.'}`]);return;}
    if(diff<0)out.push(['danger',`Nokavēts: ${b.name} — ${eur(b.amount)} (termiņš ${pad(dayOf(b,CUR))}.)`,b.id]);
    else if(diff<=3)out.push(['warn',`${diff===0?'Šodien':diff===1?'Rīt':'Pēc '+diff+' dienām'} jāmaksā: ${b.name} — ${eur(b.amount)}`,b.id]);
  });
  d.bInfo.forEach(b=>{if(b.used>b.amount&&b.amount>0)out.push(['danger',`Budžets "${b.name}" pārsniegts par ${eur(b.used-b.amount)}`])});
  d.exp.filter(e=>e.planned).forEach(e=>{const diff=+e.date.slice(8)-TODAY;if(diff>=0&&diff<=3)out.push(['info',`Ieplānots ${diff===0?'šodien':diff===1?'rīt':'pēc '+diff+' d.'}: ${e.name} — ${eur(e.amount)}`])});
  d.annual.filter(a=>a.due&&!a.paidNow).forEach(a=>out.push(['warn',`Šomēnes gada maksājums: ${a.name} — ${eur(a.amount)} (rezervē ${eur(a.reserved)})`]));
  if(d.free<0)out.push(['danger',`Šomēnes plāns pārsniedz ienākumus par ${eur(-d.free)}`]);
  document.getElementById('alerts').innerHTML=out.map(([t,m,id])=>`<div class="alert ${t}"><span class="dot"></span><span>${esc(m)}</span>${id?`<button class="btn sm" onclick="togglePaid('${id}','${CUR}')">Samaksāts</button>`:''}</div>`).join('');
}

/* ---------- skati ---------- */
const TABS=[['overview','Pārskats'],['bills','Ikmēneša maksājumi'],['spend','Tēriņi un budžeti'],['save','Krājumi'],['income','Ienākumi']];
function render(){
  document.getElementById('mLabel').textContent=mLabel(M);
  document.getElementById('tabs').innerHTML=TABS.map(([k,l])=>`<button class="${TAB===k?'on':''}" onclick="TAB='${k}';render()">${l}</button>`).join('');
  alerts();
  const d=monthData(M);
  document.getElementById('view').innerHTML={overview:vOverview,bills:vBills,spend:vSpend,save:vSave,income:vIncome}[TAB](d);
}

function vOverview(d){
  const parts=[['Maksājumi',d.tBills,'#3b5fb8'],['Budžeti',d.tBudget,'#2f6f5e'],['Vienreizējie',d.tOne,'#b7791f'],['Krājumi',d.tGoals+d.tReserve,'#7a5cb8'],['Brīvs',Math.max(d.free,0),'#d9d4c7']];
  const tot=Math.max(d.tInc,d.tBills+d.tBudget+d.tOne+d.tGoals+d.tReserve)||1;
  const past=M<CUR, daysLeft=M===CUR?daysIn(M)-TODAY+1:daysIn(M);
  const daily=Math.max(d.free,0)/daysLeft;
  const hero=past?`
      <small>Brīvā nauda — ${mLabel(M)}</small>
      <div class="big">${eur(d.free)}</div>
      <div class="sub">Mēneša rezultāts pēc maksājumiem, budžetiem, tēriņiem un krājumiem</div>`:`
      <small>${M===CUR?'Šodien droši vari tērēt':'Dienā droši varēsi tērēt'}</small>
      <div class="big">${eur(daily)}</div>
      <div class="sub">Brīvā nauda ${eur(d.free)} · ${daysLeft} d. līdz mēneša beigām${d.bRemain?' · budžetos vēl '+eur(d.bRemain):''}</div>
      ${forecast(d)}`;
  const upcoming=d.bills.filter(b=>!billPaid(b,M)).slice(0,5);
  const planned=d.exp.filter(e=>e.planned);
  return `
  <div class="grid g2">
    <div class="card hero ${d.free<0?'neg':''}">
${hero}
    </div>
    <div class="card">
      <h2>Kur aiziet nauda</h2>
      <div class="split">${parts.map(([,v,c])=>`<i style="width:${v/tot*100}%;background:${c}"></i>`).join('')}</div>
      <div class="legend">${parts.map(([l,v,c])=>`<span style="--c:${c}">${l} ${eur(v)}</span>`).join('')}</div>
      <div class="meta" style="font-size:13px;color:var(--muted);margin-top:12px">Faktiski iztērēts līdz šim: <b style="color:var(--ink)">${eur(d.spentAll)}</b></div>
    </div>
  </div>
  <div class="grid g4 sec">
    <div class="card stat"><small>Ienākumi</small><div class="v">${eur(d.tInc)}</div><div class="s">${d.inc.length} ieraksti</div></div>
    <div class="card stat"><small>Maksājumi</small><div class="v">${eur(d.tBills)}</div><div class="s">samaksāts ${eur(d.tBillsPaid)}</div></div>
    <div class="card stat"><small>Budžeti</small><div class="v">${eur(d.tBudget)}</div><div class="s">iztērēts ${eur(d.tBudgetSpent)}</div></div>
    <div class="card stat"><small>Vienreizējie</small><div class="v">${eur(d.tOne)}</div><div class="s">iztērēts ${eur(d.tOneSpent)}</div></div>
  </div>
  <div class="grid g2 sec">
    <div class="card"><h2>Vēl jāsamaksā</h2>${upcoming.length?upcoming.map(b=>billRow(b,M)).join(''):'<div class="empty">Viss samaksāts 🎉</div>'}</div>
    <div class="card"><h2>Ieplānotie tēriņi</h2>${planned.length?planned.map(expRow).join(''):'<div class="empty">Nav ieplānotu tēriņu</div>'}</div>
  </div>`;
}

function billRow(b,ym){
  const paid=billPaid(b,ym);const day=dayOf(b,ym);
  const late=!paid&&ym===CUR&&day<TODAY&&!b.auto || !paid&&ym<CUR;
  const autoPaid=paid&&b.auto&&!(S.paid[ym]&&S.paid[ym][b.id]!==undefined);
  return `<div class="row ${paid?'done':''}">
    <div class="chk ${paid?(autoPaid?'autoon':'on'):''}" onclick="togglePaid('${b.id}','${ym}')" title="Atzīmēt kā samaksātu">${paid?'✓':''}</div>
    <div class="main"><div class="name">${esc(b.name)}${b.auto?'<span class="badge auto">Auto</span>':''}${late?'<span class="badge late">Nokavēts</span>':''}</div>
    <div class="meta">${pad(day)}. datumā${b.note?' · '+esc(b.note):''}</div></div>
    <div class="amt">${eur(b.amount)}</div>
    <button class="icon" onclick="editBill('${b.id}')" title="Labot">✎</button></div>`;
}
/* prognoze pēc līdzšinējā tēriņu tempa (tikai šim mēnesim) */
function forecast(d){
  if(M!==CUR||TODAY<3)return '';
  const pace=(d.tBudgetSpent+d.tOneSpent)/TODAY;
  if(!pace)return '';
  const avail=d.tInc-d.tBills-d.tGoals-d.tReserve, proj=pace*daysIn(M);
  let t;
  if(proj<=avail)t=`Ar šo tempu mēneša beigās paliks ~${eur(avail-proj)}`;
  else{const day=Math.floor(avail/pace);t=day<=TODAY?'Ar šo tempu nauda šomēnes jau ir iztērēta':`⚠ Ar šo tempu nauda beigsies ap ${day}. datumu`;}
  return `<div class="forecast">${t}</div>`;
}

function goalRow(g,ym){
  return `<div class="row ${g.doneThis?'done':''}">
    <div class="chk ${g.doneThis?'on':''}" onclick="toggleGoal('${g.id}','${ym}')" title="Atzīmēt iemaksu">${g.doneThis?'✓':''}</div>
    <div class="main"><div class="name">${esc(g.name)}<span class="badge save">Krājums</span></div>
    <div class="meta">iekrāts ${eur(g.saved)} no ${eur(g.target)}</div></div>
    <div class="amt">${eur(g.doneThis?g.doneAmt:g.monthly)}</div></div>`;
}

function vSave(d){
  const goals=S.goals.filter(g=>active(g,M)).map(g=>goalInfo(g,M));
  const annual=S.annual.filter(a=>active(a,M)).map(a=>annualInfo(a,M));
  return `<div class="card">
    <h2>Krājmērķi <button class="btn sm" onclick="editGoal()">+ Mērķis</button></h2>
    <div class="meta" style="font-size:13px;color:var(--muted);margin-bottom:8px">Ikmēneša iemaksa tiek aprēķināta pati pēc termiņa. Atzīmē ķeksīti, kad pārskaitīji naudu uz krājkontu.</div>
    ${goals.length?goals.map(g=>{const pct=g.target>0?g.saved/g.target*100:0;return `
      <div class="row" style="flex-wrap:wrap">
        <div class="chk ${g.doneThis?'on':''}" onclick="toggleGoal('${g.id}','${M}')">${g.doneThis?'✓':''}</div>
        <div class="main"><div class="name">${esc(g.name)}${pct>=100?'<span class="badge ok">Sasniegts 🎉</span>':''}</div>
        <div class="meta">${eur(g.saved)} no ${eur(g.target)}${g.deadline?' · līdz '+mLabel(g.deadline):''}${g.monthly?' · šomēnes '+eur(g.doneThis?g.doneAmt:g.monthly):''}</div>
        <div class="bar"><i class="save" style="width:${Math.min(pct,100)}%"></i></div></div>
        <button class="icon" onclick="editGoal('${g.id}')">✎</button></div>`}).join(''):'<div class="empty">Piemēram: Atvaļinājums 1200 € līdz jūlijam, Drošības spilvens 3000 €</div>'}
  </div>
  <div class="card sec">
    <h2>Gada maksājumi <button class="btn sm" onclick="editAnnual()">+ Gada maksājums</button></h2>
    <div class="meta" style="font-size:13px;color:var(--muted);margin-bottom:8px">Lielie maksājumi reizi gadā — katru mēnesi tiek rezervēta 1/12 daļa (kopā ${eur(sum(annual,a=>a.monthly))}/mēn.).</div>
    ${annual.length?annual.map(a=>`
      <div class="row" style="flex-wrap:wrap">
        ${a.due?`<div class="chk ${a.paidNow?'on':''}" onclick="toggleAnnual('${a.id}','${M}')">${a.paidNow?'✓':''}</div>`:''}
        <div class="main"><div class="name">${esc(a.name)}${a.due?'<span class="badge plan">Šomēnes</span>':''}</div>
        <div class="meta">${eur(a.amount)} · ${MONTHS[a.month-1].toLowerCase()} · rezervē ${eur(a.reserved)} · ${eur(a.monthly)}/mēn.</div>
        <div class="bar"><i class="save" style="width:${a.reserved/a.amount*100}%"></i></div></div>
        <button class="icon" onclick="editAnnual('${a.id}')">✎</button></div>`).join(''):'<div class="empty">Piemēram: OCTA, KASKO, apdrošināšana, Ziemassvētku dāvanas, nekustamā īpašuma nodoklis</div>'}
  </div>`;
}

function vBills(d){
  const autoT=sum(d.bills.filter(b=>b.auto),b=>b.amount);
  return `${d.goals.length?`<div class="card" style="margin-bottom:12px"><h2>Maksā sev vispirms</h2>${d.goals.map(g=>goalRow(g,M)).join('')}</div>`:''}
  <div class="card">
    <h2>Ikmēneša maksājumi <button class="btn sm" onclick="editBill()">+ Pievienot</button></h2>
    <div class="meta" style="font-size:13px;color:var(--muted);margin-bottom:8px">Kopā ${eur(d.tBills)} · samaksāts ${eur(d.tBillsPaid)} · automātiskie ${eur(autoT)}. Ķeksīši katram mēnesim ir atsevišķi — jaunā mēnesī tie sākas no jauna.</div>
    ${d.bills.length?d.bills.map(b=>billRow(b,M)).join(''):'<div class="empty">Pievieno īri, internetu, telefonu, abonementus…</div>'}
  </div>`;
}

function expRow(e){
  const b=S.budgets.find(x=>x.id===e.budgetId);
  return `<div class="row">
    <div class="main"><div class="name">${esc(e.name)}${e.planned?'<span class="badge plan">Ieplānots</span>':''}${b?`<span class="badge">${esc(b.name)}</span>`:''}</div>
    <div class="meta">${fmtDate(e.date)}</div></div>
    ${e.planned?`<button class="btn sm ghost" onclick="markSpent('${e.id}')">Iztērēts</button>`:''}
    <div class="amt">${eur(e.amount)}</div>
    <button class="icon" onclick="editExp('${e.id}')" title="Labot">✎</button></div>`;
}
function vSpend(d){
  return `<div class="card">
    <h2>Mēneša budžeti <button class="btn sm" onclick="editBudget()">+ Budžets</button></h2>
    ${d.bInfo.length?`<div class="grid g2">${d.bInfo.map(b=>{
      const pct=b.amount>0?b.used/b.amount*100:0;
      return `<div class="card budget" onclick="editExp(null,'${b.id}')">
        <div class="top"><b>${esc(b.name)}</b><span><b>${eur(b.used)}</b> <span style="color:var(--muted);font-size:13px">/ ${eur(b.amount)}</span></span></div>
        <div class="bar"><i class="${pct>100?'over':pct>85?'near':''}" style="width:${Math.min(pct,100)}%"></i></div>
        <div class="left">${b.used>b.amount?'Pārsniegts par '+eur(b.used-b.amount):'Atlicis '+eur(b.amount-b.used)}${b.planned?' · ieplānots '+eur(b.planned):''}
        <button class="icon" style="float:right;margin-top:-4px" onclick="event.stopPropagation();editBudget('${b.id}')" title="Labot budžetu">✎</button></div>
      </div>`}).join('')}</div>`:'<div class="empty">Izveido budžetus, piemēram, Ēdiens 300 €, Suns 60 €, Degviela 120 €</div>'}
    <div class="meta" style="font-size:12px;color:var(--muted);margin-top:10px">Uzspied uz budžeta, lai pievienotu tēriņu tajā.</div>
  </div>
  <div class="card sec">
    <h2>Tēriņi — ${mLabel(M)} <button class="btn sm" onclick="editExp()">+ Tēriņš</button></h2>
    ${d.exp.length?d.exp.map(expRow).join(''):'<div class="empty">Šomēnes nav tēriņu. Vari arī ieplānot nākotnes pirkumus!</div>'}
  </div>`;
}

function vIncome(d){
  return `<div class="card">
    <h2>Ienākumi — ${eur(d.tInc)} <button class="btn sm" onclick="editInc()">+ Ienākums</button></h2>
    ${d.inc.length?d.inc.map(i=>`<div class="row">
      <div class="main"><div class="name">${esc(i.name)}${i.recurring?'<span class="badge ok">Katru mēnesi</span>':''}</div>
      <div class="meta">${i.recurring?pad(dayOf(i,M))+'. datumā':fmtDate(i.date)}</div></div>
      <div class="amt" style="color:var(--accent)">+${eur(i.amount)}</div>
      <button class="icon" onclick="editInc('${i.id}')">✎</button></div>`).join(''):'<div class="empty">Pievieno algu un citus ienākumus</div>'}
  </div>`;
}

/* ---------- darbības ---------- */
function togglePaid(id,ym){
  const b=S.bills.find(x=>x.id===id);
  S.paid[ym]=S.paid[ym]||{};
  S.paid[ym][id]=!billPaid(b,ym);
  save();render();
document.getElementById('ver').textContent='v'+APP_VERSION;

/* ---------- PWA ---------- */
if('serviceWorker' in navigator){
  navigator.serviceWorker.register('./sw.js').catch(()=>{});
}
}
function markSpent(id){const e=S.expenses.find(x=>x.id===id);e.planned=false;save();render();toast('Atzīmēts kā iztērēts')}

function toggleGoal(id,ym){
  const i=S.contrib.findIndex(c=>c.goalId===id&&c.ym===ym);
  if(i>=0)S.contrib.splice(i,1);
  else{const g=goalInfo(S.goals.find(x=>x.id===id),ym);if(!g.monthly){toast('Mērķis jau sasniegts');return}S.contrib.push({id:uid(),goalId:id,ym,amount:g.monthly});toast('Iemaksa '+eur(g.monthly)+' atzīmēta')}
  save();render();
}
function toggleAnnual(id,ym){S.paid[ym]=S.paid[ym]||{};S.paid[ym]['a_'+id]=!S.paid[ym]['a_'+id];save();render()}

function removeRecurring(list,id){
  const it=S[list].find(x=>x.id===id);
  if(it.from&&it.from<CUR){it.to=addMonths(CUR,-1);toast('Beigts no šī mēneša — vēsture saglabāta')}
  else S[list]=S[list].filter(x=>x.id!==id);
}

/* ---------- formas ---------- */
let onSave=null,onDel=null;
function modal(title,fields,obj,save,del){
  onSave=save;onDel=del;
  document.getElementById('modal').innerHTML=`<h3>${title}</h3><form onsubmit="event.preventDefault();submitModal()">
  ${fields.map(f=>{
    const v=obj[f.k]??f.def??'';
    if(f.type==='cb')return `<div class="f cb"><label><input type="checkbox" name="${f.k}" ${v?'checked':''}>${f.label}</label>${f.hint?`<div class="hint">${f.hint}</div>`:''}</div>`;
    if(f.type==='select')return `<div class="f"><label>${f.label}</label><select name="${f.k}">${f.opts.map(([ov,ol])=>`<option value="${ov}" ${ov===v?'selected':''}>${esc(ol)}</option>`).join('')}</select></div>`;
    return `<div class="f"><label>${f.label}</label><input type="${f.type||'text'}" name="${f.k}" value="${esc(v)}" ${f.type==='number'?'step="0.01" min="0"':''} ${f.min?`min="${f.min}" max="${f.max}"`:''} ${f.req?'required':''}>${f.hint?`<div class="hint">${f.hint}</div>`:''}</div>`;
  }).join('')}
  <div class="actions">${del?'<button type="button" class="btn danger del" onclick="delModal()">Dzēst</button>':''}
  <button type="button" class="btn ghost" onclick="closeModal()">Atcelt</button><button class="btn">Saglabāt</button></div></form>`;
  document.getElementById('mbg').classList.add('on');
  setTimeout(()=>{const i=document.querySelector('#modal input');i&&i.focus()},50);
}
function submitModal(){
  const fd={};document.querySelectorAll('#modal [name]').forEach(el=>{fd[el.name]=el.type==='checkbox'?el.checked:el.type==='number'?parseFloat(el.value)||0:el.value});
  onSave(fd);save();closeModal();render();
document.getElementById('ver').textContent='v'+APP_VERSION;

/* ---------- PWA ---------- */
if('serviceWorker' in navigator){
  navigator.serviceWorker.register('./sw.js').catch(()=>{});
}
}
function delModal(){if(confirm('Tiešām dzēst?')){onDel();save();closeModal();render()}}
function closeModal(){document.getElementById('mbg').classList.remove('on')}
const defDate=()=>M===CUR?CUR+'-'+pad(TODAY):M+'-01';

function editBill(id){
  const b=id?S.bills.find(x=>x.id===id):{};
  modal(id?'Labot maksājumu':'Jauns ikmēneša maksājums',[
    {k:'name',label:'Nosaukums',req:1},{k:'amount',label:'Summa (€)',type:'number',req:1},
    {k:'day',label:'Maksājuma datums (mēneša diena)',type:'number',min:1,max:31,def:1,req:1},
    {k:'auto',label:'Automātiskais maksājums',type:'cb',hint:'Pienākot datumam, atzīmējas kā samaksāts pats'},
    {k:'note',label:'Piezīme (nav obligāti)'}],b,
    fd=>{fd.day=Math.max(1,Math.min(31,Math.round(fd.day)));if(id)Object.assign(b,fd);else S.bills.push({id:uid(),from:M,...fd})},
    id?()=>removeRecurring('bills',id):null);
}
function editBudget(id){
  const b=id?S.budgets.find(x=>x.id===id):{};
  modal(id?'Labot budžetu':'Jauns mēneša budžets',[
    {k:'name',label:'Nosaukums (piem., Ēdiens, Suns)',req:1},{k:'amount',label:'Summa mēnesī (€)',type:'number',req:1}],b,
    fd=>{if(id)Object.assign(b,fd);else S.budgets.push({id:uid(),from:M,...fd})},
    id?()=>removeRecurring('budgets',id):null);
}
function editExp(id,budgetId){
  const e=id?S.expenses.find(x=>x.id===id):{budgetId:budgetId||'',date:defDate()};
  const opts=[['','— Vienreizējs (bez budžeta) —'],...S.budgets.filter(b=>active(b,M)||b.id===e.budgetId).map(b=>[b.id,b.name])];
  modal(id?'Labot tēriņu':'Jauns tēriņš',[
    {k:'name',label:'Kam?',req:1},{k:'amount',label:'Summa (€)',type:'number',req:1},
    {k:'date',label:'Datums',type:'date',req:1},{k:'budgetId',label:'Budžets',type:'select',opts},
    {k:'planned',label:'Ieplānots (vēl nav iztērēts)',type:'cb',hint:'Tiek ieskaitīts plānā, bet ne faktiskajos tēriņos'}],e,
    fd=>{if(id)Object.assign(e,fd);else S.expenses.push({id:uid(),...fd})},
    id?()=>{S.expenses=S.expenses.filter(x=>x.id!==id)}:null);
}
function editGoal(id){
  const g=id?S.goals.find(x=>x.id===id):{};
  modal(id?'Labot krājmērķi':'Jauns krājmērķis',[
    {k:'name',label:'Kam krāj? (piem., Atvaļinājums)',req:1},{k:'target',label:'Mērķa summa (€)',type:'number',req:1},
    {k:'deadline',label:'Līdz kuram mēnesim',type:'month',hint:'Tukšs = visu summu šomēnes'},
    {k:'initial',label:'Jau iekrāts (€)',type:'number',def:0}],g,
    fd=>{if(id)Object.assign(g,fd);else S.goals.push({id:uid(),from:M,...fd})},
    id?()=>{S.goals=S.goals.filter(x=>x.id!==id);S.contrib=S.contrib.filter(c=>c.goalId!==id)}:null);
}
function editAnnual(id){
  const a=id?S.annual.find(x=>x.id===id):{month:+M.slice(5)};
  modal(id?'Labot gada maksājumu':'Jauns gada maksājums',[
    {k:'name',label:'Nosaukums (piem., OCTA)',req:1},{k:'amount',label:'Summa gadā (€)',type:'number',req:1},
    {k:'month',label:'Kurā mēnesī jāmaksā',type:'select',opts:MONTHS.map((m,i)=>[String(i+1),m])}],{...a,month:String(a.month)},
    fd=>{fd.month=+fd.month;if(id)Object.assign(a,fd);else S.annual.push({id:uid(),from:M,...fd})},
    id?()=>removeRecurring('annual',id):null);
}
function editInc(id){
  const i=id?S.income.find(x=>x.id===id):{date:defDate(),recurring:false};
  modal(id?'Labot ienākumu':'Jauns ienākums',[
    {k:'name',label:'Nosaukums (piem., Alga)',req:1},{k:'amount',label:'Summa (€)',type:'number',req:1},
    {k:'recurring',label:'Atkārtojas katru mēnesi',type:'cb'},
    {k:'day',label:'Mēneša diena (ja atkārtojas)',type:'number',min:1,max:31,def:1},
    {k:'date',label:'Datums (ja vienreizējs)',type:'date'}],i,
    fd=>{if(!fd.recurring&&!fd.date)fd.date=defDate();if(id)Object.assign(i,fd);else S.income.push({id:uid(),from:M,...fd})},
    id?()=>{i.recurring?removeRecurring('income',id):S.income=S.income.filter(x=>x.id!==id)}:null);
}

/* ---------- rezerves kopija ---------- */
function exportData(){
  const blob=new Blob([JSON.stringify(S,null,2)],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);
  a.download='budzets-'+new Date().toISOString().slice(0,10)+'.json';a.click();
  toast('Rezerves kopija lejupielādēta');
}
function importData(inp){
  const f=inp.files[0];if(!f)return;const r=new FileReader();
  r.onload=()=>{try{const d=JSON.parse(r.result);if(!d.bills)throw 0;if(confirm('Aizstāt pašreizējos datus ar kopiju?')){S=Object.assign(blank(),d);save();render();toast('Dati ielādēti')}}catch(e){toast('Nederīgs fails')}inp.value=''};
  r.readAsText(f);
}
let tt;function toast(m){const t=document.getElementById('toast');t.textContent=m;t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),2200)}
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeModal()});
render();
document.getElementById('ver').textContent='v'+APP_VERSION;

/* ---------- PWA ---------- */
if('serviceWorker' in navigator){
  navigator.serviceWorker.register('./sw.js').catch(()=>{});
}
