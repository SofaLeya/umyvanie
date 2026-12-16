(function(){
  "use strict";
  const PREFIX = "skin:", DAY = 86400000, C = SkinCore;
  const p2 = n => String(n).padStart(2,"0");
  const fmtK = d => d.getFullYear()+"-"+p2(d.getMonth()+1)+"-"+p2(d.getDate());
  const careDate = t => {
    const date = new Date(t);
    if(date.getHours()<5) date.setDate(date.getDate()-1);
    return date;
  };
  const dayKey = t => fmtK(careDate(t));
  const kDate = k => new Date(k+"T12:00:00");
  const addDays = (k,n) => { const d = kDate(k); d.setDate(d.getDate()+n); return fmtK(d); };
  const addMonths = (k,m) => { const d = kDate(k); d.setMonth(d.getMonth()+m); return fmtK(d); };
  const daysBetween = (a,b) => Math.round((Date.parse(b)-Date.parse(a))/DAY);
  const fmtD = (k,y) => kDate(k).toLocaleDateString("ru-RU", y ? {day:"numeric",month:"long",year:"numeric"} : {day:"numeric",month:"long"}).replace(" г.","");
  const esc = s => String(s==null?"":s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
  const $ = id => document.getElementById(id);

  function load(k){ try{ return JSON.parse(localStorage.getItem(PREFIX+k)) || {}; }catch(e){ return {}; } }
  function save(k,v){ if(migrationError)return; try{ localStorage.setItem(PREFIX+k, JSON.stringify(v)); }catch(e){} }
  function ui(k,v){ try{ if(v===undefined) return localStorage.getItem("skin-ui:"+k); localStorage.setItem("skin-ui:"+k, v); }catch(e){} }
  const DAYRE = /^skin:(\d{4}-\d{2}-\d{2})$/;
  function eachDay(fn){
    try{ for(let i=0;i<localStorage.length;i++){ const key = localStorage.key(i), m = key && key.match(DAYRE); if(m) fn(m[1], key); } }catch(e){}
  }
  function getStart(){
    // начало курса = самый ранний отмеченный адапален (после последнего «Начать заново»)
    let best = null, from = "";
    try{ from = localStorage.getItem(PREFIX+"reset") || ""; }catch(e){}
    eachDay(k=>{ if(k!==today&&k>=from&&load(k)["pm-adapalene"]&&(!best||k<best)) best = k; });
    if(state["pm-adapalene"]&&today>=from&&(!best||today<best)) best = today;
    return best;
  }
  function firstDayWith(ids){
    let best = null;
    eachDay((k,key)=>{ let v={}; try{ v = JSON.parse(localStorage.getItem(key))||{}; }catch(e){} if((!ids || ids.some(id => v[id])) && (!best || k < best)) best = k; });
    return best;
  }

  // ---------- шаги по умолчанию ----------
  const DEF = [
    {id:"am-wash", g:"am", name:"Умыться", prod:"SaliZink на лоб и нос, Kora на щёки и подбородок", next:"SaliZink на лоб и нос, Aravia Galactomyces на щёки и подбородок", notes:[], zone:"split"},
    {id:C.VITAMIN_C_ID, g:"am", name:"Сыворотка с витамином C", prod:C.ARENCIA, planned:true, hidden:true, zone:"full",
      schedule:{mode:"weekdays",days:[1,4]}, notes:["Наноси на сухую кожу. Начни с 2 раз в неделю. Через 2 недели при хорошей переносимости можно увеличить до 3 раз"]},
    {id:"am-brow", g:"am", name:"Сыворотка на брови", prod:"Almea", lash:"am", zone:"brows", notes:["Только брови, ресницы утром не нужно. Если краситься, за 20 минут до макияжа."]},
    {id:"am-eye", g:"am", name:"Крем для век", prod:"Clean+ Total Repair", next:"Vivienne Sabo", zone:"eyecream", notes:["По косточке под глазом и под бровью. Не у самых ресниц."]},
    {id:"am-serum", g:"am", name:"Сыворотка на лоб и нос", prod:"Librederm Seracin", zone:"tzone", notes:["С серой и цинком, щёки и подбородок пропускай."]},
    {id:"am-cream", g:"am", name:"Крем на всё лицо и шею", prod:"Fito гиалуроновый", zone:"fullneck", notes:["На лоб и нос тонко или пропустить, если жирнятся - там уже Seracin.","На шелушащиеся места можно Cerafavit."]},
    {id:"am-spf", g:"am", name:"SPF, если выходишь на улицу", prod:"", opt:true, zone:"fullneck", notes:["На лицо, шею и декольте.","Дома не нужен, если не сидишь у окна на солнце."]},
    {id:"pm-makeup", g:"pm", name:"Если был макияж: мицеллярка", prod:"", opt:true, zone:"wash", notes:["На глаза прижать диск на 10–15 секунд, не тереть. Потом всё равно умыться."]},
    {id:"pm-wash", g:"pm", name:"Умыться", prod:"Aravia Galactomyces Therapy", zone:"wash", notes:["Без SaliZink."]},
    {id:"pm-lash", g:"pm", name:"Сыворотка для ресниц и бровей", prod:"Almea", lash:"pm", zone:"lashbrow", notes:["Тонкая линия по росту верхних ресниц (нижние не трогать) и на брови. На чистую сухую кожу, минимум за 20 минут до сна."]},
    {id:"pm-wait1", g:"pm", kind:"wait", adOnly:true, min:5, name:"Подождать 5–10 минут", notes:["Промокни полотенцем, кожа должна стать полностью сухой."]},
    {id:"pm-buffer", g:"pm", name:"Крем на щёки и подбородок", prod:"Librederm Cerafavit", zone:"cheeks", notes:["Буфер от шелушения. Лоб и нос не трогать."]},
    {id:"pm-wait2", g:"pm", kind:"wait", adOnly:true, min:5, name:"Подождать 5 минут", notes:["Пока крем впитается и перестанет скользить."]},
    {id:"pm-adapalene", g:"pm", name:"Адапален на всё лицо", prod:"Дифферин крем 0,1%", zone:"adapalene", notes:["Горошина на всё лицо, тонким слоем. Мимо глаз, губ и складок у крыльев носа. На шею не наносить."]},
    {id:"pm-dry", g:"pm", name:"Крем на сухие места", prod:"Librederm Cerafavit", opt:true, zone:"cheeks", notes:["Если что-то стянуло или шелушится."]},
    {id:"pm-neck", g:"pm", name:"Крем на шею", prod:"Librederm Cerafavit", zone:"neck", notes:["Тонким слоем, можно захватить декольте. Без адапалена."]}
  ];
  const DEFMAP = Object.fromEntries(DEF.map(s => [s.id, s]));
  const ZONES = [["","без схемы"],["wash","всё лицо"],["full","лицо без глаз и губ"],["fullneck","лицо и шея"],["tzone","лоб и нос"],["cheeks","щёки и подбородок"],["split","лоб и нос + щёки отдельно"],["eyecream","веки"],["brows","брови"],["lashbrow","ресницы и брови"],["adapalene","лицо мимо глаз, губ, складок"],["neck","шея и декольте"]];

  let migrationError = "";
  try { SkinCore.migrate(localStorage, DEF); } catch(e) { migrationError = e.message; try{localStorage.setItem("skin2:safety:corrupt",JSON.stringify({app:"umyvanie",v:1,data:SkinCore.snapshot(localStorage)}))}catch(x){} }
  let cfg = loadCfg();
  function loadCfg(){ const c = load("cfg"); c.steps = c.steps||{}; c.custom = Array.isArray(c.custom)?c.custom:[]; c.order = c.order||{}; return c; }
  function saveCfg(){ save("cfg", cfg); }
  const isCustom = id => cfg.custom.some(s => s.id===id);
  function raw(id){ return DEFMAP[id] || cfg.custom.find(s => s.id===id); }
  function ov(id){ if(isCustom(id)) return cfg.custom.find(s => s.id===id); return cfg.steps[id] || (cfg.steps[id] = {}); }
  function eff(id){
    const d = raw(id); if(!d) return null;
    const e = Object.assign({}, d, DEFMAP[id] ? (cfg.steps[id]||{}) : {});
    e.notes = typeof e.notes === "string" ? e.notes.split("\n").map(s=>s.trim()).filter(Boolean) : (e.notes||[]);
    e.custom = !DEFMAP[id];
    return e;
  }
  function order(g){
    const steps = C.stepDefaults(DEF,cfg).map(s=>eff(s.id)).concat(cfg.custom).filter(s=>s.g===g);
    const ids = steps.map(s=>s.id);
    const vitamin = steps.find(s=>s.id===C.VITAMIN_C_ID||s.personalVitaminC);
    const o = (cfg.order[g]||[]).filter(id => ids.includes(id));
    ids.forEach(id => {
      if(o.includes(id)) return;
      if(id===vitamin?.id&&o.includes("am-wash")) o.splice(o.indexOf("am-wash")+1,0,id);
      else o.push(id);
    });
    return o;
  }
  function expiry(e){
    if(!e.opened) return null;
    const pao = +e.pao || 0;
    if(!pao) return {opened:e.opened};
    const until = addMonths(e.opened, pao), left = daysBetween(today, until);
    return {opened:e.opened, until, left};
  }

  // ---------- схемы лица (рисунок: face.png, 1024×1024) ----------
  let fn = 0;
  const FACE='M358 302 C380 255 440 205 512 194 C584 205 644 255 666 302 L670 332 C672 400 668 465 655 500 C640 555 600 608 562 630 C540 641 484 641 462 630 C424 608 384 555 369 500 C356 465 352 400 354 332 Z';
  const NECK='M416 588 C440 618 480 640 512 641 C544 640 584 618 608 588 L610 700 C616 762 660 806 752 830 L742 858 Q512 878 282 858 L272 830 C364 806 408 762 414 700 Z';
  const P={
    forehead:'<path d="M358 302 C380 255 440 205 512 194 C584 205 644 255 666 302 L670 336 L354 336 Z"/>',
    nose:'<path d="M495 402 L529 402 L550 505 Q512 516 474 505 Z"/>',
    cheeks:'<ellipse cx="418" cy="480" rx="44" ry="38"/><ellipse cx="606" cy="480" rx="44" ry="38"/>',
    chin:'<ellipse cx="512" cy="611" rx="44" ry="20"/>',
    eyes:'<ellipse cx="430" cy="393" rx="56" ry="26"/><ellipse cx="594" cy="393" rx="56" ry="26"/>',
    lips:'<ellipse cx="512" cy="555" rx="62" ry="25"/>',
    folds:'<circle cx="471" cy="505" r="12"/><circle cx="553" cy="505" r="12"/>'
  };
  function masked(cls,holes){ const id='fm'+(++fn);
    return '<mask id="'+id+'"><path d="'+FACE+'" fill="#fff"/><g fill="#000">'+holes.map(h=>P[h]).join('')+'</g></mask><path class="'+cls+'" d="'+FACE+'" mask="url(#'+id+')"/>'; }
  function clip(cls,inner){ const id='fc'+(++fn);
    return '<clipPath id="'+id+'"><path d="'+FACE+'"/></clipPath><g class="'+cls+'" clip-path="url(#'+id+')">'+inner+'</g>'; }
  const browL='M372 362 Q425 340 478 360', browR='M546 360 Q599 340 652 362';
  const lashL='M388 390 Q430 368 470 392', lashR='M554 392 Q594 368 636 390';
  const Z={
    tzone:()=>clip('z1',P.forehead+P.nose),
    adt:()=>clip('z1',P.forehead+P.nose),
    cheeks:()=>clip('z1',P.cheeks+P.chin),
    split:()=>clip('z1',P.forehead+P.nose)+clip('z2',P.cheeks+P.chin),
    full:()=>masked('z1',['eyes','lips']),
    fullneck:()=>masked('z1',['eyes','lips'])+'<path class="z1" d="'+NECK+'"/>',
    wash:()=>masked('z1',[]),
    adapalene:()=>masked('z1',['eyes','lips','folds']),
    neck:()=>'<path class="z1" d="'+NECK+'"/>',
    eyecream:()=>'<path class="hl" d="M392 421 Q430 437 470 421"/><path class="hl" d="M554 421 Q594 437 632 421"/><path class="hl" style="stroke-width:7" d="M394 375 Q430 366 466 373"/><path class="hl" style="stroke-width:7" d="M558 373 Q594 366 630 375"/>',
    brows:()=>'<path class="hl" d="'+browL+'"/><path class="hl" d="'+browR+'"/>',
    lashbrow:()=>'<path class="hl" d="'+browL+'"/><path class="hl" d="'+browR+'"/><path class="hl" style="stroke-width:8" d="'+lashL+'"/><path class="hl" style="stroke-width:8" d="'+lashR+'"/>'
  };
  const VB = {neck:"283 430 458 470", fullneck:"283 100 458 790"};
  function face(z){
    if(!Z[z]) return "";
    return '<svg class="face'+(z==="fullneck"?' tall':'')+'" viewBox="'+(VB[z]||"283 100 458 550")+'" role="img" aria-label="Зона нанесения">'
      +'<image href="face.png" x="0" y="0" width="1024" height="1024"/>'+Z[z]()+'</svg>'
      +(z==="split"?'<span class="legend"><span><i style="background:var(--grad)"></i>SaliZink</span><span><i style="background:#c9932f"></i>Kora / Aravia</span></span>':'');
  }

  // ---------- состояние ----------
  let today = dayKey(Date.now());
  let state = load(today);
  let sel = today, calOffset = 0, calMode = ui("calMode") || "ad";
  let calProduct = ui("calProduct") || "all";
  let cheeksPrev = false;
  const openIds = new Set(), edOpen = new Set(), asking = new Set();
  function syncDay(){ const k = dayKey(Date.now()); if(k!==today){ if(sel===today) sel=k; today=k; state=load(k); } }
  function refreshDay(){ if(dayKey(Date.now())!==today) render(); }
  setInterval(refreshDay,60000);
  const boxes = () => [...document.querySelectorAll(".step input")];
  const isDue = box => box && !box.disabled && !box.closest("li").hidden;
  const groups = ["am","pm"];
  const LASH_START = "2026-10-21";
  const planPrefix = "plan:";
  let plans = [];

  // Store effective dates for days without checkmarks, where there is no completion record.
  function rememberPlan(start,lashStart){
    const plan = {start,lashStart,eod:!!cfg.eod};
    groups.forEach(g=>{
      plan[g] = order(g).map(eff).filter(step=>!step.hidden&&!step.opt).map(step=>({
        id:step.id, schedule:step.schedule, lash:step.lash, adOnly:step.adOnly
      })).sort((a,b)=>a.id.localeCompare(b.id));
    });
    plans = Object.keys(localStorage).filter(k=>k.startsWith(PREFIX+planPrefix))
      .map(k=>k.slice((PREFIX+planPrefix).length)).filter(k=>k<=today).sort().reverse();
    const latest = plans[0];
    if(!latest||JSON.stringify(load(planPrefix+latest))!==JSON.stringify(plan)){
      save(planPrefix+today,plan);
      if(latest!==today) plans.unshift(today);
    }
  }
  function hasPlannedCare(k,g,st){
    const effective = plans.find(date=>date<=k);
    if(!effective) return true;
    const plan = load(planPrefix+effective);
    const n = plan.start ? daysBetween(plan.start,k)+1 : 0;
    const rest = (n<=21||plan.eod)&&n>0&&!!load(addDays(k,-1))["pm-adapalene"]&&!st["pm-adapalene"];
    const lashMaintenance = daysBetween(plan.lashStart,k)>=90;
    return !Array.isArray(plan[g])||plan[g].some(step=>C.careAvailability(step,k,{rest,lashMaintenance})==="due");
  }

  // ---------- списки шагов ----------
  function buildLists(){
    ["am","pm"].forEach(g=>{
      const ol = $("ol-"+g); ol.innerHTML = "";
      order(g).forEach(id=>{
        const e = eff(id), wait = e.kind==="wait";
        const li = document.createElement("li");
        li.dataset.id = id;
        if(wait) li.className = "waitstep";
        const hasMore = e.notes.length || (e.zone && Z[e.zone]) || !wait || DEFMAP[id] && (e.lash || id==="am-spf" || id==="pm-buffer");
        li.innerHTML =
          '<div class="row"><label class="step"><input type="checkbox" id="'+esc(id)+'" data-g="'+g+'"'+(e.opt?' data-opt="1"':'')+'>'
          +'<span class="txt"><span class="name"><span class="nm">'+esc(e.name)+'</span>'+(e.opt?' <span class="tag">необяз.</span>':'')+'<span class="tag exp" hidden>срок</span></span>'
          +'<span class="prod">'+esc(e.prod||"")+'</span>'
          +'</span></label>'
          +(hasMore?'<button type="button" class="where" aria-expanded="false" aria-label="Подробности: '+esc(e.name)+'"><span aria-hidden="true">⌄</span></button>':'')
          +(wait?'<button class="timer" type="button" data-for="'+esc(id)+'" data-min="'+(+e.min||5)+'"></button>':'')
          +'</div>'
          +'<div class="more" hidden>'
          + e.notes.map(n=>'<span class="note">'+esc(n)+'</span>').join('')
          +'<span class="note dyn"></span>'
          +(e.zone && Z[e.zone] ? '<span class="facebox" data-z="'+e.zone+'">'+face(e.zone)+'</span>' : '')
          +(wait ? '' :
            '<div class="pbox"><span class="pinfo"></span><span class="pnext"'+(e.next?'':' hidden')+'>Когда закончится: '+esc(e.next||"")+'</span>'
            +'<div class="btns"><button type="button" class="mini" data-act="out">Закончилось</button><button type="button" class="mini" data-act="new">Открыла новую банку</button></div>'
            +'<div class="pask"'+(asking.has(id)?'':' hidden')+'><input class="inp" placeholder="Чем заменишь?"><button type="button" class="mini acc" data-act="set">Сохранить</button></div></div>')
          +'</div>';
        if(openIds.has(id)){ li.querySelector(".more").hidden = false; const w = li.querySelector(".where"); if(w) w.setAttribute("aria-expanded","true"); }
        ol.appendChild(li);
      });
    });
    updateTimers();
  }

  // ---------- главный рендер ----------
  function render(){
    syncDay();
    const now = careDate(Date.now());
    $("date").textContent = now.toLocaleDateString("ru-RU",{weekday:"long",day:"numeric",month:"long"});
    const start = getStart();
    const n = start ? daysBetween(start, today) + 1 : 0;   // день курса, 0 = ещё не начат
    const yesterdayAd = !!load(addDays(today,-1))["pm-adapalene"];
    const eod = n <= 21 || !!cfg.eod;
    const rest = eod && n > 0 && yesterdayAd && !state["pm-adapalene"];
    cheeksPrev = !!(load(addDays(today,-1))["ad-cheeks"] || load(addDays(today,-2))["ad-cheeks"]);
    const cheekDay = !cfg.cheeks || (state["pm-adapalene"] ? !!state["ad-cheeks"] : !cheeksPrev);

    // этап
    const t = $("phase-title"), pn = $("phase-note");
    let note;
    if(!start){ t.textContent = "Сегодня первый вечер с адапаленом"; note = "Первые 3 недели наносишь через день."; }
    else if(n <= 21){ t.textContent = "День "+n+" · адапален через день"; note = rest ? "Вчера был адапален, сегодня вечером отдых." : "Сегодня вечером адапален."; }
    else if(cfg.eod){ t.textContent = "День "+n+" · через день, пока кожа раздражена"; note = rest ? "Вчера был адапален, сегодня вечером отдых." : "Сегодня вечером адапален."; }
    else if(n <= 30){ t.textContent = "День "+n+" · можно каждый вечер"; note = "Если кожа спокойная, мажь каждый вечер. Если шелушится, включи режим через день."; }
    else { t.textContent = "День "+n+" · кожа привыкла"; note = "Адапален каждый вечер."; }
    if(cfg.cheeks && !rest) note += cheekDay ? " Сегодня и на щёки тоже." : " Щёки сегодня пропускаешь.";
    pn.textContent = note;
    $("sw-eod-wrap").hidden = n <= 21;
    $("sw-eod").checked = !!cfg.eod;
    $("sw-cheeks").checked = !!cfg.cheeks;

    // подсказка из дневника
    const hints = [], IRR = ["шелушится","стянуто","покраснение","жжение"];
    const last = k => load("diary:"+k);
    const irr3 = [0,-1,-2].filter(i => (last(addDays(today,i)).t||[]).some(x => IRR.includes(x))).length;
    const peel3 = [0,-1,-2].filter(i => (last(addDays(today,i)).t||[]).includes("шелушится")).length;
    if(n > 21 && !cfg.eod && irr3 >= 2) hints.push("В дневнике раздражение "+irr3+" дня из 3 последних. Включи режим через день, пусть кожа отдохнёт.");
    if(!cfg.cheeks && peel3 >= 2) hints.push("Шелушится уже "+peel3+" дня. Если это щёки, включи режим для щёк.");
    if(cfg.eod || cfg.cheeks){
      const w = [...Array(7)].map((_,i) => last(addDays(today,-i))).filter(d => d.s);
      const calm = w.length >= 5 && w.every(d => !(d.t||[]).some(x => IRR.includes(x))) && w.reduce((a,d)=>a+d.s,0)/w.length >= 4;
      if(calm) hints.push("Неделю кожа спокойная. Можно выключить "+(cfg.eod&&cfg.cheeks?"оба режима":cfg.eod?"режим через день":"режим для щёк")+".");
    }
    $("phase-hint").hidden = !hints.length;
    $("phase-hint").textContent = hints.join(" ");

    // курс сыворотки для ресниц: 90 дней каждый день, потом пн/ср/пт вечером (начало 21 октября 2026)
    const lsMark = firstDayWith(["pm-lash","am-brow"]) || (state["pm-lash"]||state["am-brow"] ? today : null);
    const ls = (!lsMark || LASH_START < lsMark) ? LASH_START : lsMark;
    const ln = daysBetween(ls, today) + 1;
    const maint = ln > 90;
    rememberPlan(start,ls);
    const lashSt = maint ? "Поддержка: только вечером по пн, ср и пт." : "Курс: день "+ln+" из 90"+(ln>=84 ? ". Скоро переход на поддержку, пн/ср/пт." : ".");

    // SPF по сезону и закат в Петербурге
    const mon = now.getMonth()+1;
    let sun = "";
    (function(){
      const y0=new Date(now.getFullYear(),0,0), dn=Math.floor((now-y0)/DAY), g=2*Math.PI/365*(dn-1), R=Math.PI/180, lat=59.94*R, lon=30.31;
      const eq=229.18*(0.000075+0.001868*Math.cos(g)-0.032077*Math.sin(g)-0.014615*Math.cos(2*g)-0.040849*Math.sin(2*g));
      const dec=0.006918-0.399912*Math.cos(g)+0.070257*Math.sin(g)-0.006758*Math.cos(2*g)+0.000907*Math.sin(2*g)-0.002697*Math.cos(3*g)+0.00148*Math.sin(3*g);
      const ha=Math.acos(Math.cos(90.833*R)/(Math.cos(lat)*Math.cos(dec))-Math.tan(lat)*Math.tan(dec))/R;
      const m=Math.round(720-4*(lon-ha)-eq+180), f=x=>Math.floor(x/60)+":"+p2(x%60);
      const until=(mon>=5 && mon<=8) ? 18*60 : m-60;
      sun = "Закат сегодня в "+f(m)+". После "+f(until)+" солнце уже слабое, SPF не нужен.";
    })();

    // применяем к шагам
    document.querySelectorAll("ol li[data-id]").forEach(li=>{
      const id = li.dataset.id, e = eff(id); if(!e) return;
      const availability = C.careAvailability(e,today,{rest,lashMaintenance:maint});
      let dyn = "", name = e.name, prod = e.prod||"";
      if(e.lash) dyn = lashSt;
      if(id==="am-spf"){ if(!prod) prod = (mon>=10 || mon<=2) ? "Skin1004 Air-Fit Light SPF 30" : "Goodal Heartleaf SPF 50+"; dyn = sun; }
      if(id==="pm-buffer" && rest) dyn = "Сегодня без адапалена, просто увлажнить.";
      if(id==="pm-adapalene"){
        li.classList.toggle("rest", rest);
        li.querySelector("input").disabled = availability!=="due";
        if(rest) name = "Адапален: сегодня отдых";
        else if(cfg.cheeks && !cheekDay){ name = "Адапален на лоб и нос"; dyn = "Щёки сегодня пропускаешь, им хватит 2–3 раз в неделю."; }
        else if(cfg.cheeks) dyn = "Сегодня день для щёк, наносишь на всё лицо.";
        const fb = li.querySelector(".facebox"), z = (cfg.cheeks && !cheekDay) ? "adt" : (e.zone||"adapalene");
        if(fb && fb.dataset.z !== z){ fb.dataset.z = z; fb.innerHTML = face(z); }
      }
      li.hidden = availability==="hidden";
      li.querySelector(".nm").textContent = name;
      li.querySelector(".prod").textContent = prod;
      li.querySelector(".dyn").textContent = dyn;
      // срок годности
      const pi = li.querySelector(".pinfo");
      if(pi){
        const x = expiry(e); let txt = "", warn = false;
        if(!x) txt = 'Дату вскрытия не знаю. Нажми "Открыла новую банку", когда начнёшь новую.';
        else if(!x.until) txt = "Открыто "+fmtD(x.opened)+". Срок после вскрытия можно указать в настройках шагов.";
        else {
          txt = "Открыто "+fmtD(x.opened)+" · годно до "+fmtD(x.until, true)+".";
          if(x.left < 0){ txt = "Срок вышел "+fmtD(x.until)+". Лучше заменить."; warn = true; }
          else if(x.left <= 14){ txt += " Осталось "+x.left+" дн."; warn = true; }
        }
        pi.textContent = txt; pi.classList.toggle("warnline", warn);
        li.querySelector(".tag.exp").hidden = !warn;
      }
    });

    // галочки и счётчики
    const bx = boxes();
    bx.forEach(b => b.checked = !!state[b.id]);
    let changed = false;
    groups.forEach(g=>{
      const gv = bx.filter(b=>b.dataset.g===g&&isDue(b));
      const req = gv.filter(b=>!b.dataset.opt);
      const k = req.filter(b=>b.checked).length;
      const completion = req.length ? Number(k===req.length) : null;
      const el = $("c-"+g);
      el.textContent = completion===null ? "нет процедур" : completion ? "готово" : k+" из "+req.length;
      el.classList.toggle("done", completion===1);
      if(state["_"+g]!==completion){ state["_"+g] = completion; changed = true; }
      const gk = gv.filter(b=>b.checked).length, gb = $("all-"+g);
      const gon = gv.length>0 && gk===gv.length, gmix = gk>0 && !gon;
      gb.hidden = !gv.length;
      gb.classList.toggle("on",gon); gb.classList.toggle("mix",gmix); gb.setAttribute("aria-checked",gmix?"mixed":String(gon));
      gb.querySelector(".gt").textContent = gon ? "Готово" : "Отметить всё: "+(g==="am"?"утро":"вечер");
    });
    if(changed && Object.keys(state).some(k => k[0] !== "_")) save(today, state);

    if(!C.scheduled(eff("pm-adapalene").schedule,today)||eff("pm-adapalene").hidden){
      pn.textContent = "Сегодня адапален не запланирован.";
    }
    renderCal(n, rest, start);
    renderDiary();
    if(window.Skin2 && Skin2.ready) Skin2.render();
  }

  // ---------- отслеживание средств ----------
  function getProducts(){
    try{ const p = JSON.parse(localStorage.getItem(PREFIX+"products")||"[]"); return Array.isArray(p)?p:[]; }
    catch(e){ return []; }
  }
  function setProducts(list){ save("products", list); }
  function stepsById(){
    const map = {};
    order("am").concat(order("pm")).forEach(id=>{ const e = eff(id); if(e) map[id] = e; });
    return map;
  }
  function careCtx(k, st){
    const start = getStart();
    const n = start && k >= start ? daysBetween(start, k) + 1 : 0;
    const eod = n <= 21 || !!cfg.eod;
    const rest = eod && n > 0 && !!load(addDays(k,-1))["pm-adapalene"] && !st["pm-adapalene"];
    const ls = firstDayWith(["pm-lash","am-brow"]) || (state["pm-lash"]||state["am-brow"] ? today : null) || LASH_START;
    return {rest, lashMaintenance: daysBetween(ls, k) >= 90};
  }
  function productStates(product, k, st){
    return C.productStepStates(product, st, stepsById(), k, careCtx(k, st));
  }
  function productApplied(product, st){ return (product.stepIds||[]).some(id => !!st[id]); }
  function setProductApplied(k, product, val){
    const st = k===today ? state : load(k);
    const ctx = careCtx(k, st);
    const map = stepsById();
    const states = C.productStepStates(product, st, map, k, ctx);
    const targets = states.filter(s => s.due);
    const ids = (targets.length ? targets : states).map(s => s.id);
    const applyIds = ids.length ? ids : (product.stepIds||[]).filter(id => map[id]);
    applyIds.forEach(id => {
      st[id] = !!val;
      if(id==="pm-adapalene") st["ad-cheeks"] = val && (k!==today || !cfg.cheeks || !cheeksPrev);
    });
    if(k===today) state = st; else save(k, st);
  }

  // ---------- календарь ----------
  function dayDone(k){
    const st = k===today ? state : load(k);
    return groups.map(g=>{
      const completion = C.careCompletion(st,g);
      if(completion!==undefined) return completion;
      if(!hasPlannedCare(k,g,st)) return null;
      return g==="am" ? !!(st["am-wash"]&&st["am-cream"]) : !!st["pm-wash"];
    });
  }
  const completeDay = periods => periods.includes(true)&&!periods.includes(false);

  const SC = ["#ff5a5a","#ff9a4d","#e8c547","#9bd36b","#46cf8a"];
  const SCL = ["плохо","так себе","норм","хорошо","отлично"];
  const TAGS = ["спокойная","шелушится","стянуто","покраснение","жжение","высыпания","жирнится"];
  const IRRT = ["шелушится","стянуто","покраснение","жжение"];
  const PRODUCT_DOT = ["#c2185b","#7b1fa2","#0288d1","#ef6c00","#2e7d32","#6d4c41","#00838f","#ad1457"];

  function renderCal(n, rest, start){
    const tracked = C.trackedProducts(getProducts());
    if(calProduct!=="all" && !tracked.some(p => p.id===calProduct)) calProduct = "all";
    const bar = $("cal-product-bar");
    if(calMode==="ad"){
      bar.hidden = false;
      bar.innerHTML = '<button type="button" class="cal-chip'+(calProduct==="all"?" on":"")+'" data-product="all">Все средства</button>'
        + tracked.map((p,i)=>'<button type="button" class="cal-chip'+(calProduct===p.id?" on":"")+'" data-product="'+esc(p.id)+'"><i style="background:'+PRODUCT_DOT[i%PRODUCT_DOT.length]+'"></i>'+esc(p.name)+'</button>').join("");
    } else { bar.hidden = true; bar.innerHTML = ""; }

    const wrap = $("days"); wrap.innerHTML = "";
    const now = careDate(Date.now());
    const vm = new Date(now.getFullYear(), now.getMonth()+calOffset, 1);
    const title = vm.toLocaleDateString("ru-RU",{month:"long", year:"numeric"}).replace(" г.","");
    $("cal-title").textContent = title.charAt(0).toUpperCase()+title.slice(1);
    $("cal-next").disabled = calOffset >= 1;
    document.querySelectorAll("#cal-tabs button").forEach(b => b.classList.toggle("on", b.dataset.m===calMode));
    $("cal-legend").textContent = calMode==="ad" ? (calProduct==="all"
        ? "Точки — отслеживаемые средства: закрашено применено, пунктир по плану. Нажми день, чтобы отметить вручную."
        : "Закрашено — применено, пунктир — по плану или пропуск. Нажми день, чтобы поправить.")
      : calMode==="skin" ? "Цвет - как была кожа, от красного (плохо) до зелёного (отлично). Оранжевая обводка - было раздражение."
      : "Полный кружок — выполнен весь запланированный уход. Половинка — завершена одна из двух частей ухода.";
    const lead = (vm.getDay()+6)%7, dim = new Date(vm.getFullYear(), vm.getMonth()+1, 0).getDate();
    for(let i=0;i<lead;i++) wrap.appendChild(document.createElement("div"));
    for(let d=1; d<=dim; d++){
      const k = fmtK(new Date(vm.getFullYear(), vm.getMonth(), d));
      const isToday = k===today, isFuture = k>today;
      const st = isToday ? state : (isFuture ? {} : load(k));
      const el = document.createElement("div");
      let cls = "dot", style = "", tip = d+"", inner = d+"";
      if(calMode==="ad"){
        if(calProduct==="all"){
          const marks = tracked.map((p,i)=>{
            const mark = C.productDayMark(productStates(p, k, st));
            return mark ? {i, mark, name:p.name} : null;
          }).filter(Boolean);
          if(marks.length){
            cls += " multi";
            inner = '<span class="day-num">'+d+'</span><span class="day-marks">'
              + marks.slice(0,4).map(m=>'<i class="'+m.mark+'" style="--mark:'+PRODUCT_DOT[m.i%PRODUCT_DOT.length]+'" title="'+esc(m.name)+'"></i>').join("")
              + (marks.length>4?'<i class="more">+'+(marks.length-4)+'</i>':'')
              + '</span>';
            tip += " · "+marks.map(m=>m.name).join(", ");
          } else tip += tracked.length ? " · нет отметок" : " · нет отслеживаемых средств";
        } else {
          const product = tracked.find(p => p.id===calProduct);
          const mark = product ? C.productDayMark(productStates(product, k, st)) : "";
          if(mark){ cls += " "+mark; tip += mark==="on" ? " · применено" : " · по плану"; }
        }
      } else if(calMode==="skin"){
        const dd = isFuture ? {} : load("diary:"+k);
        if(dd.s){ cls += " sk"; style = "background:"+SC[dd.s-1]; tip += " · кожа: "+SCL[dd.s-1]; }
        if((dd.t||[]).some(x => IRRT.includes(x))) cls += " irr";
        if(dd.t && dd.t.length) tip += " · "+dd.t.join(", ");
      } else if(!isFuture){
        const [a,p] = dayDone(k);
        if(completeDay([a,p])){ cls += " on"; tip += " · всё сделано"; }
        else if(a||p){ cls += " half"; tip += a ? " · только утро" : " · только вечер"; }
      }
      el.className = "day"+(isToday?" today":"")+(isFuture?" future":"")+(k===sel?" sel":"");
      el.innerHTML = '<span class="'+cls+'"'+(style?' style="'+style+'"':'')+'>'+inner+'</span>';
      el.title = tip;
      if(!isFuture){
        el.setAttribute("role","button"); el.tabIndex = 0;
        const pick = ()=>{ sel = k; render(); };
        el.addEventListener("click", pick);
        el.addEventListener("keydown", e=>{ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); pick(); } });
      }
      wrap.appendChild(el);
    }
    // статистика
    let streak = 0, k = today;
    if(!completeDay(dayDone(today))) k = addDays(today,-1);
    for(let i=0;i<500;i++){
      const periods = dayDone(k);
      if(periods.includes(false)) break;
      if(completeDay(periods)) streak++;
      k = addDays(k,-1);
    }
    const first = firstDayWith(null);
    const mStart = fmtK(vm), mEnd = fmtK(new Date(vm.getFullYear(), vm.getMonth()+1, 0));
    const from = first && first > mStart ? first : mStart;
    let to = mEnd < today ? mEnd : today;
    if(to===today && !completeDay(dayDone(today))) to = addDays(today,-1);
    const totals = [0,0], done = [0,0];
    if(first) for(let x=from;x<=to;x=addDays(x,1)) dayDone(x).forEach((completed,i)=>{
      if(completed!==null){ totals[i]++; done[i]+=Number(completed); }
    });
    const pc = i => totals[i] ? Math.round(done[i]*100/totals[i])+"%" : "—";
    let s = "Серия: <b>"+streak+" "+plural(streak,"день","дня","дней")+"</b> подряд всё сделано.";
    if(Math.max(...totals)>=3){
      s += " За "+(calOffset===0?"этот месяц":"месяц")+": утро <b>"+pc(0)+"</b>, вечер <b>"+pc(1)+"</b>.";
      const missed = totals.map((total,i)=>total-done[i]);
      if(totals.every(Boolean)&&missed[1]-missed[0]>=3) s += " Чаще пропускаешь вечер.";
      else if(totals.every(Boolean)&&missed[0]-missed[1]>=3) s += " Чаще пропускаешь утро.";
    }
    if(calMode==="ad" && calProduct!=="all"){
      const product = tracked.find(p => p.id===calProduct);
      if(product){
        const days = Math.max(1, daysBetween(mStart, to < mStart ? mStart : to) + 1);
        const stats = C.productTrackingStats(localStorage, product, stepsById(), today, Math.min(62, daysBetween(mStart, today)+1), (date,care)=>careCtx(date, care));
        s = "«"+esc(product.name)+"»: план <b>"+stats.planned+"</b>, по плану <b>"+stats.done+"</b>, пропуски <b>"+stats.missed+"</b>, вне плана <b>"+stats.offPlan+"</b>"
          +(stats.adherence==null?"":", соблюдение <b>"+stats.adherence+"%</b>")+".";
      }
    } else if(calMode==="ad" && !tracked.length){
      s = "Включи «Отслеживать в календаре» у средств в косметичке.";
    }
    $("stats").innerHTML = s;
  }
  function plural(n,a,b,c){ const m10=n%10, m100=n%100; return m10===1&&m100!==11 ? a : m10>=2&&m10<=4&&(m100<12||m100>14) ? b : c; }

  // ---------- дневник кожи ----------
  function renderDiary(){
    const d = load("diary:"+sel), isToday = sel===today;
    $("dp-date").textContent = isToday ? "Как кожа сегодня?" : "Кожа "+fmtD(sel);
    $("dp-today").hidden = isToday;
    const tracked = C.trackedProducts(getProducts());
    const st = isToday ? state : load(sel);
    const box = $("dp-products");
    box.hidden = !tracked.length;
    box.innerHTML = tracked.map(p=>{
      const states = productStates(p, sel, st);
      const on = productApplied(p, st);
      const due = states.some(s=>s.due);
      const label = due ? "По плану" : "Вне плана";
      return '<label class="sw dp-product"><input type="checkbox" data-track-product="'+esc(p.id)+'"'+(on?" checked":"")+'>'
        +'<span>'+esc(p.name)+' · '+label+'</span></label>';
    }).join("");
    $("dp-scores").innerHTML = SCL.map((l,i)=>'<button type="button" data-s="'+(i+1)+'"'+(d.s===i+1?' class="on" style="background:'+SC[i]+'"':'')+'><b>'+(i+1)+'</b><span>'+l+'</span></button>').join('');
    $("dp-tags").innerHTML = TAGS.map(t=>'<button type="button" class="chip'+((d.t||[]).includes(t)?' on':'')+'" data-t="'+t+'">'+t+'</button>').join('');
    const ta = $("dp-note"); if(document.activeElement !== ta) ta.value = d.n || "";
  }
  function editDiary(fn){ const d = load("diary:"+sel); fn(d); if(!d.s) delete d.s; if(d.t && !d.t.length) delete d.t; if(!d.n) delete d.n;
    if(Object.keys(d).length) save("diary:"+sel, d); else { try{ localStorage.removeItem(PREFIX+"diary:"+sel); }catch(e){} } }
  $("dp-scores").addEventListener("click", e=>{ const b = e.target.closest("[data-s]"); if(!b) return; const v = +b.dataset.s; editDiary(d=>{ d.s = d.s===v ? 0 : v; }); render(); });
  $("dp-tags").addEventListener("click", e=>{ const b = e.target.closest("[data-t]"); if(!b) return; const t = b.dataset.t;
    editDiary(d=>{ const s = new Set(d.t||[]); if(s.has(t)) s.delete(t); else { s.add(t); if(t==="спокойная") IRRT.concat(["высыпания"]).forEach(x=>s.delete(x)); else if(IRRT.includes(t)) s.delete("спокойная"); } d.t = [...s]; }); render(); });
  $("dp-note").addEventListener("input", e=>{ const v = e.target.value; editDiary(d=>{ d.n = v.trim() ? v : ""; }); });
  $("dp-today").addEventListener("click", ()=>{ sel = today; calOffset = 0; render(); });
  $("dp-products").addEventListener("change", e=>{
    const input = e.target.closest("[data-track-product]");
    if(!input) return;
    const product = getProducts().find(p => p.id===input.dataset.trackProduct);
    if(!product) return;
    setProductApplied(sel, product, input.checked);
    if(sel===today) save(today, state);
    render();
  });
  function setAd(k, val){
    const product = getProducts().find(p => (p.stepIds||[]).includes("pm-adapalene")) || {stepIds:["pm-adapalene"]};
    setProductApplied(k, product, val);
  }

  // ---------- события ----------
  document.addEventListener("change", e=>{
    const b = e.target;
    if(b.matches && b.matches(".step input")){
      const checked = b.checked;
      refreshDay();
      if(!isDue(b)) return;
      if(b.id==="pm-adapalene") setAd(today, checked);
      else state[b.id] = checked;
      render(); save(today,state);
    }
  });
  ["am","pm"].forEach(g=>{
    $("all-"+g).addEventListener("click", ()=>{
      refreshDay();
      const vis = boxes().filter(b => b.dataset.g===g && isDue(b));
      if(!vis.length) return;
      const val = !vis.every(b => b.checked);
      vis.forEach(b => { if(b.id==="pm-adapalene") setAd(today, val); else state[b.id] = val; });
      render(); save(today, state);
    });
  });
  document.addEventListener("click", e=>{
    const w = e.target.closest(".where");
    if(w){
      e.preventDefault(); e.stopPropagation();
      const li = w.closest("li"), more = li.querySelector(".more"), open = more.hidden;
      more.hidden = !open; w.setAttribute("aria-expanded", String(open));
      if(open) openIds.add(li.dataset.id); else openIds.delete(li.dataset.id);
      return;
    }
    const a = e.target.closest("[data-act]");
    if(a && a.closest("ol")){
      const li = a.closest("li"), id = li.dataset.id, e2 = eff(id), o = ov(id), act = a.dataset.act;
      if(act==="new"){ o.opened = today; saveCfg(); buildLists(); render(); buildEditor(); }
      else if(act==="out"){
        if(e2.next){ o.prod = e2.next; o.next = ""; o.opened = today; saveCfg(); buildLists(); render(); buildEditor(); }
        else { asking.add(id); const pa = li.querySelector(".pask"); pa.hidden = false; pa.querySelector("input").focus(); }
      } else if(act==="set"){
        const v = li.querySelector(".pask input").value.trim();
        if(v){ o.prod = v; o.next = ""; o.opened = today; saveCfg(); }
        asking.delete(id); buildLists(); render(); buildEditor();
      }
    }
  });
  document.addEventListener("keydown", e=>{ if(e.key==="Enter" && e.target.closest && e.target.closest(".pask")){ e.preventDefault(); e.target.closest(".pask").querySelector("[data-act=set]").click(); } });

  $("sw-eod").addEventListener("change", e=>{ cfg.eod = e.target.checked; saveCfg(); render(); });
  $("sw-cheeks").addEventListener("change", e=>{ cfg.cheeks = e.target.checked; saveCfg(); render(); });
  $("cal-prev").addEventListener("click",()=>{ calOffset--; render(); });
  $("cal-next").addEventListener("click",()=>{ if(calOffset<1){ calOffset++; render(); } });
  $("cal-tabs").addEventListener("click", e=>{ const b = e.target.closest("[data-m]"); if(!b) return; calMode = b.dataset.m; ui("calMode", calMode); render(); });
  $("cal-product-bar").addEventListener("click", e=>{ const b = e.target.closest("[data-product]"); if(!b) return; calProduct = b.dataset.product; ui("calProduct", calProduct); render(); });
  $("reset").addEventListener("click", async ()=>{
    if(!confirm("Снять все галочки за сегодня? Отметки других дней и записи дневника останутся.")) return;
    await Skin2.safety(); state = {}; save(today,state); render();
  });
  $("restart").addEventListener("click", async ()=>{
    if(!confirm("Начать курс адапалена заново? Старые отметки и дневник сохранятся, но перестанут учитываться для начала курса.")) return;
    await Skin2.safety();
    try{ localStorage.setItem(PREFIX+"reset", today); }catch(e){}
    render();
  });
  document.addEventListener("visibilitychange", ()=>{
    if(document.visibilityState==="visible"){ syncDay(); render(); if(Object.keys(timers).length) wakeOn(); }
  });

  // ---------- таймеры: экран не гаснет, пока идут ----------
  const timers = {}; let tiv = null, wl = null;
  async function wakeOn(){ try{ if("wakeLock" in navigator && !wl){ wl = await navigator.wakeLock.request("screen"); wl.addEventListener("release", ()=>{ wl = null; }); } }catch(e){} }
  function wakeOff(){ try{ if(wl) wl.release(); }catch(e){} wl = null; }
  function updateTimers(){
    document.querySelectorAll(".timer").forEach(btn=>{
      const id = btn.dataset.for, end = timers[id];
      if(end && end !== "done"){ const left = Math.max(0, Math.round((end.at-Date.now())/1000)); btn.textContent = Math.floor(left/60)+":"+p2(left%60); btn.classList.add("running"); }
      else { btn.classList.remove("running"); btn.textContent = end==="done" ? "Готово" : "Таймер "+btn.dataset.min+" мин"; }
    });
  }
  function tick(){
    Object.keys(timers).forEach(id=>{
      const end = timers[id]; if(end==="done" || end.at > Date.now()) return;
      refreshDay();
      if(end.date!==today||!isDue($(id))){ delete timers[id]; return; }
      timers[id] = "done";
      setTimeout(()=>{ if(timers[id]==="done"){ delete timers[id]; updateTimers(); } }, 5000);
      if(!state[id]){ state[id] = true; render(); save(today,state); }
      try{ navigator.vibrate && navigator.vibrate([300,150,300]); }catch(e){}
      try{ const c=new (window.AudioContext||window.webkitAudioContext)(), o=c.createOscillator(), g=c.createGain(); o.frequency.value=880; o.connect(g); g.connect(c.destination); g.gain.setValueAtTime(.2,c.currentTime); g.gain.exponentialRampToValueAtTime(.001,c.currentTime+1); o.start(); o.stop(c.currentTime+1); }catch(e){}
    });
    const running = Object.values(timers).some(v => v !== "done");
    if(!running){ wakeOff(); if(!Object.keys(timers).length){ clearInterval(tiv); tiv = null; } }
    updateTimers();
  }
  document.addEventListener("click", e=>{
    const btn = e.target.closest(".timer"); if(!btn) return;
    const id = btn.dataset.for;
    refreshDay();
    if(!isDue($(id))) return;
    if(timers[id] && timers[id] !== "done"){ delete timers[id]; }
    else { timers[id] = {at:Date.now()+(+btn.dataset.min)*60000,date:today}; wakeOn(); if(!tiv) tiv = setInterval(tick, 1000); }
    tick();
  });

  // ---------- настройка шагов ----------
  function scheduleEditor(e){
    const schedule = e.schedule||{mode:"daily"};
    const days = schedule.days?.length ? schedule.days : [kDate(today).getDay()];
    const options = [["daily","Каждый день"],["alternate","Через день"],["weekdays","По дням недели"]];
    const labels = ["Пн","Вт","Ср","Чт","Пт","Сб","Вс"];
    return '<div class="step-schedule"><label class="fld">Периодичность<select data-schedule="mode">'
      +options.map(([value,label])=>'<option value="'+value+'"'+(schedule.mode===value?' selected':'')+'>'+label+'</option>').join('')
      +'</select></label><label class="fld" data-schedule-panel="alternate"'+(schedule.mode==="alternate"?'':' hidden')
      +'>Дата начала<input type="date" required data-schedule="start" value="'+esc(schedule.start||today)+'"></label>'
      +'<fieldset class="schedule-days" data-schedule-panel="weekdays"'+(schedule.mode==="weekdays"?'':' hidden')
      +'><legend>Дни недели</legend><div>'+C.weekdays.map((day,i)=>'<label><input type="checkbox" data-schedule="day" value="'+day+'"'
        +(days.includes(day)?' checked':'')+(days.length===1&&days.includes(day)?' disabled':'')+'><span>'+labels[i]+'</span></label>').join('')+'</div></fieldset></div>';
  }
  function buildEditor(){
    const box = $("ed"); box.innerHTML = "";
    ["am","pm"].forEach(g=>{
      const h = document.createElement("h4"); h.textContent = g==="am" ? "Утро" : "Вечер"; box.appendChild(h);
      const ul = document.createElement("ul");
      order(g).forEach((id, i, arr)=>{
        const e = eff(id), wait = e.kind==="wait", li = document.createElement("li");
        li.className = "ed-item"+(e.hidden?" off":""); li.dataset.id = id;
        const zsel = ZONES.map(([v,l])=>'<option value="'+v+'"'+((e.zone||"")===v?' selected':'')+'>'+l+'</option>').join('');
        li.innerHTML =
          '<div class="ed-row"><button type="button" class="mini" data-ed="up"'+(i?'':' disabled')+' aria-label="Выше">↑</button><button type="button" class="mini" data-ed="down"'+(i<arr.length-1?'':' disabled')+' aria-label="Ниже">↓</button>'
          +'<button type="button" class="ed-name" data-ed="open">'+esc(e.name)+'</button>'
          +'<label class="fchk"><input type="checkbox" data-f="show"'+(e.hidden?'':' checked')+'>видно</label></div>'
          +'<div class="ed-form"'+(edOpen.has(id)?'':' hidden')+'>'
          +'<label class="fld">Название<input data-f="name" value="'+esc(e.name)+'"></label>'
          +(wait ? '<label class="fld">Таймер, минут<input type="number" min="1" max="60" data-f="min" value="'+esc(e.min||5)+'"></label>' :
            '<label class="fld">Средство<input data-f="prod" value="'+esc(e.prod||"")+'"'+(id==="am-spf"?' placeholder="пусто - по сезону"':'')+'></label>'
            +'<label class="fld">Когда закончится, перейду на<input data-f="next" value="'+esc(e.next||"")+'"></label>'
            +'<div class="fld2"><label class="fld">Дата вскрытия<input type="date" data-f="opened" value="'+esc(e.opened||"")+'"></label>'
            +'<label class="fld">Годно после вскрытия, мес<input type="number" min="1" max="60" data-f="pao" value="'+esc(e.pao||"")+'" placeholder="на банке: 6M, 12M"></label></div>')
          +'<label class="fld">Подсказки (каждая с новой строки)<textarea rows="3" data-f="notes">'+esc(e.notes.join("\n"))+'</textarea></label>'
          +(wait ? '' : '<label class="fld">Схема на лице<select data-f="zone">'+zsel+'</select></label>'
            +'<label class="fchk"><input type="checkbox" data-f="opt"'+(e.opt?' checked':'')+'>необязательный шаг</label>')
          +(e.planned?'<p class="note">После покупки включи «видно».</p>':'')
          +scheduleEditor(e)
          +'<div class="btns">'+(e.custom ? '<button type="button" class="mini danger" data-ed="del">Удалить шаг</button>'
            : '<button type="button" class="mini" data-ed="reset">Вернуть как было</button>')+'</div>'
          +'</div>';
        ul.appendChild(li);
      });
      box.appendChild(ul);
      const add = document.createElement("button"); add.type = "button"; add.className = "mini acc"; add.dataset.ed = "add"; add.dataset.g = g;
      add.textContent = "+ Добавить шаг: "+(g==="am"?"утро":"вечер"); box.appendChild(add);
    });
  }
  function setField(id, f, v){
    const o = ov(id);
    if(f==="show"){
      o.hidden = !v;
      if(v&&eff(id).planned){
        o.planned = false;
        saveCfg();
        C.reconcileProducts(localStorage,DEF,id);
        return;
      }
    }
    else if(f==="pao" || f==="min"){ const x = parseInt(v,10); if(x>0) o[f] = x; else delete o[f]; }
    else o[f] = v;
    saveCfg();
  }
  const edBox = $("ed");
  edBox.addEventListener("input", e=>{
    const f = e.target.dataset.f; if(!f) return;
    const li = e.target.closest(".ed-item"), id = li.dataset.id;
    setField(id, f, e.target.type==="checkbox" ? e.target.checked : e.target.value);
    if(f==="name") li.querySelector(".ed-name").textContent = e.target.value;
    if(f==="show") li.classList.toggle("off", !e.target.checked);
    buildLists(); render();
  });
  edBox.addEventListener("change", e=>{
    if(!e.target.dataset.schedule) return;
    const form = e.target.closest(".step-schedule");
    const id = form.closest(".ed-item").dataset.id;
    const mode = form.querySelector('[data-schedule="mode"]').value;
    const date = form.querySelector('[data-schedule="start"]');
    const selected = [...form.querySelectorAll('[data-schedule="day"]:checked')];
    form.querySelectorAll("[data-schedule-panel]").forEach(panel=>{ panel.hidden = panel.dataset.schedulePanel!==mode; });
    form.querySelectorAll('[data-schedule="day"]').forEach(day=>{ day.disabled = selected.length===1&&day.checked; });
    const schedule = {mode};
    if(mode==="alternate"){
      if(!Number.isFinite(C.dateIndex(date.value))) date.value = eff(id).schedule?.start||today;
      schedule.start = date.value;
    }
    if(mode==="weekdays") schedule.days = selected.map(day=>Number(day.value));
    setField(id,"schedule",schedule);
    render();
  });
  edBox.addEventListener("click", e=>{
    const b = e.target.closest("[data-ed]"); if(!b) return;
    const act = b.dataset.ed, li = b.closest(".ed-item"), id = li && li.dataset.id;
    if(act==="open"){ const f = li.querySelector(".ed-form"); f.hidden = !f.hidden; if(f.hidden) edOpen.delete(id); else edOpen.add(id); return; }
    if(act==="up" || act==="down"){
      const g = raw(id).g, o = order(g), i = o.indexOf(id), j = act==="up" ? i-1 : i+1;
      if(j<0 || j>=o.length) return;
      [o[i],o[j]] = [o[j],o[i]]; cfg.order[g] = o;
    } else if(act==="reset"){ delete cfg.steps[id]; }
    else if(act==="del"){
      if(!b.dataset.armed){ b.dataset.armed = "1"; b.textContent = "Точно удалить?"; setTimeout(()=>{ if(b.isConnected){ delete b.dataset.armed; b.textContent = "Удалить шаг"; } }, 4000); return; }
      cfg.custom = cfg.custom.filter(s => s.id!==id);
    } else if(act==="add"){
      const g = b.dataset.g, nid = "c"+Date.now().toString(36);
      cfg.custom.push({id:nid, g, name:"Новый шаг", prod:"", notes:""});
      cfg.order[g] = order(g); edOpen.add(nid);
      saveCfg(); buildEditor(); buildLists(); render();
      const inp = edBox.querySelector('.ed-item[data-id="'+nid+'"] [data-f=name]'); if(inp){ inp.focus(); inp.select(); }
      return;
    }
    saveCfg(); buildEditor(); buildLists(); render();
  });

  // ---------- резервная копия ----------
  (function(){
    const st = $("bk-status");
    function stamp(){ try{ const d=localStorage.getItem(PREFIX+"lastBackup"); if(d) st.textContent="Последняя копия: "+new Date(d).toLocaleDateString("ru-RU",{day:"numeric",month:"long"})+". Скачивай новую раз в неделю."; }catch(e){} }
    function collect(){ const data={};
      try{ for(let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); if(k && k.startsWith(PREFIX) && k!==PREFIX+"lastBackup") data[k]=localStorage.getItem(k); } }catch(e){}
      return data; }
    try{ if(window.YDS) YDS.init({app:"umyvanie",title:"Уход",cid:"02760b58a041462481b0b3fd09c33d7b",redir:"https://sofaleya.github.io/umyvanie/",prefix:PREFIX,exclude:[PREFIX+"lastBackup"],upgrade:data=>C.upgradeBackupData(data,DEF),normalize:data=>C.normalizeBackupData(data,DEF),accent:"#ff4fa0",accentText:"#fff"}); }catch(e){}
    try{ if(window.TGBK) TGBK.init({app:"umyvanie",title:"Уход",accent:"var(--accent)",accentText:"var(--bg)",
      file:d=>"uhod-kopiya-"+d+".json",
      data:async()=>{ const data=collect(); if(!Object.keys(data).length)return "";const payload=JSON.stringify({app:"umyvanie",v:2,data,photos:await Skin2.photosExport()});if(payload.length>24*1024*1024)throw Error('Копия больше 24 МБ. Уменьши фотографии.');return payload; }}); }catch(e){}
    $("bk-save").addEventListener("click",()=>Skin2.exportBackup().catch(error=>alert('Не удалось создать копию: '+error.message)));
    $("bk-file").addEventListener("change",async e=>{
      const f=e.target.files[0]; if(!f)return;
      try { if(f.size>24*1024*1024)throw Error('Копия больше 24 МБ. Уменьши фотографии.');await Skin2.importBackup(JSON.parse(await f.text())); }
      catch(err){ st.textContent="Ошибка восстановления: "+err.message; }
      e.target.value="";
    });
    stamp();
  })();

  buildLists(); buildEditor(); render();
  Skin2.init({DEF,eff,order,isDue,careCtx,get cfg(){return cfg},get state(){return state},get today(){return today},get sel(){return sel},select(k){sel=k;calOffset=(kDate(k).getFullYear()-kDate(today).getFullYear())*12+kDate(k).getMonth()-kDate(today).getMonth();render();},saveCfg,buildLists,buildEditor,render,reload(){cfg=loadCfg();state=load(today);buildLists();buildEditor();render()},clearMigrationError(){migrationError=""},migrationError});
})();
