"use strict";
// Live reward automation. Independent from the games and the extension Input API.
// Only uses the normal channel page, in an isolated world, without changing playback
// or calling private platform APIs. Points redemption is capped and session-only.
const WORLD = 1217;
const INTERVAL = 15000;
const CLAIM_WAIT = 60000;
const STAGES = new Set(["open","select","confirm","verify"]);

function pageAction(input) {
  const {platform,channel,phase,rule,claim} = input;
  const host = location.hostname.toLowerCase();
  const expected = platform === "twitch" ? "twitch.tv" : "kick.com";
  if (![expected,"www."+expected,"m."+expected].includes(host) ||
      location.protocol !== "https:" ||
      location.pathname.replace(/^\/|\/$/g,"").toLowerCase() !== channel)
    return {status:"wrong-page"};
  const norm = v => String(v||"").replace(/\s+/g," ").trim().toLowerCase();
  const visible = el => {
    if (!el || !el.isConnected || el.closest('[hidden],[aria-hidden="true"]')) return false;
    const r=el.getBoundingClientRect(), s=getComputedStyle(el);
    return r.width>0 && r.height>0 && s.display!=="none" && s.visibility!=="hidden";
  };
  const enabled = el => visible(el) && !el.disabled &&
    el.getAttribute("aria-disabled")!=="true" && !el.closest('[inert]');
  const label = el => norm([el.getAttribute("aria-label"),el.getAttribute("title"),el.innerText].filter(Boolean).join(" "));
  const all = (scope,selector) => Array.from(scope.querySelectorAll(selector)).filter(visible);
  const unique = arr => [...new Set(arr)];
  const exactNumber = str => {
    const v=String(str||"").trim().replace(/\u00a0/g," ");
    if (!/^(?:\d+|\d{1,3}(?:[., ]\d{3})+)$/.test(v)) return null;
    const n=Number(v.replace(/[., ]/g,""));
    return Number.isSafeInteger(n) ? n : null;
  };
  const balanceSelectors = platform === "twitch"
    ? '[data-test-selector="copo-balance-string"],[data-a-target="community-points-balance"]'
    : '[data-testid="channel-points-balance"],[data-testid="points-balance"]';
  const balances=unique(all(document,balanceSelectors).map(el=>exactNumber(el.innerText||el.textContent)).filter(n=>n!==null));
  const balance=balances.length===1?balances[0]:null;
  const base={balance,status:"observed"};
  // No generic text clicks, no paid reward buttons in the bonus path.
  const bonusLabel = /^(?:claim(?: your)?(?: bonus| bonus points| channel points)|claim reward|resgatar b[oô]nus(?: de pontos)?|coletar b[oô]nus|reivindicar b[oô]nus|receber b[oô]nus)$/i;
  const isFreeLabel=el=>[el.getAttribute("aria-label"),el.getAttribute("title"),el.innerText].some(v=>bonusLabel.test(norm(v)));
  const twitchIcons=platform==="twitch"?all(document,'.community-points-summary .claimable-bonus__icon').map(el=>el.closest("button")).filter(enabled):[];
  const exactButtons=platform==="twitch"
    ? all(document,'.community-points-summary button').filter(el=>enabled(el)&&isFreeLabel(el))
    : all(document,'button[data-testid="claim-bonus"],button[data-testid="channel-points-claim"],button[data-testid="claim-channel-points"]').filter(el=>enabled(el)&&isFreeLabel(el));
  const free=unique([...twitchIcons,...exactButtons]).filter(el=>!/(?:\bbits\b|\bcomprar\b|\bbuy\b|\bsubscribe\b|\binscrever\b|[$€])/i.test(label(el)));
  if (phase==="scan") {
    if (claim && free.length===1) {free[0].click(); return {...base,status:"bonus-clicked",bonusPresent:true};}
    return {...base,bonusPresent:free.length===1,status:free.length>1?"ambiguous-bonus":"observed"};
  }
  if(platform!=="twitch"||!rule) return {...base,status:"unsupported"};
  // Paid rewards are exclusively Twitch channel points, with exact name and price.
  // A different interface must fail closed rather than guessing a button.
  const stores=all(document,'.reward-center-body,[data-a-target="reward-center-body"]');
  const roots=stores.filter(el=>!stores.some(other=>other!==el&&other.contains(el)));
  const store=roots.length===1?roots[0]:null;
  if(phase==="verify") return {...base,status:"verify"};
  if(phase==="open") {
    if(balance===null || balance<rule.cost) return {...base,status:"waiting-points"};
    if(roots.length) return {...base,status:"shop-already-open"};
    const btns=unique(all(document,'.community-points-summary button').filter(el=>enabled(el)&&
      !free.includes(el)&&!!el.querySelector(balanceSelectors)));
    if(btns.length!==1) return {...base,status:"shop-not-found"};
    btns[0].click();return {...base,status:"opened"};
  }
  if(!store) return {...base,status:"shop-not-found"};
  if(balance===null||balance<rule.cost|| (Number.isSafeInteger(rule.minBalance)&&balance<rule.minBalance)) return {...base,status:"balance-changed"};
  const money = /(?:\bbits\b|\bUSD\b|\bBRL\b|R\$|[$€]|\bsubscribe\b|\bsubscription\b|\bassinatura\b)/i;
  const named = root => {
    const target=norm(rule.name);
    return [root,...Array.from(root.querySelectorAll("*"))].some(el=>visible(el)&&
      [el.getAttribute("aria-label"),el.getAttribute("title"),el.childElementCount===0?el.textContent:""].some(v=>norm(v)===target));
  };
  const costMatch = root => {
    // Require a visible, exact, unambiguous cost, not a formatted/abbreviated balance.
    const costs=all(root,'[data-test-selector*="cost"],[data-a-target*="cost"],[class*="reward-cost"],[class*="reward-price"]');
    const nums=unique(costs.map(el=>exactNumber(el.innerText||el.textContent)).filter(n=>n!==null));
    return nums.length===1 && nums[0]===rule.cost;
  };
  if(phase==="select") {
    const cards=all(store,'.reward-list-item,[data-test-selector="reward-list-item"]');
    const dedup=cards.filter(el=>!cards.some(other=>other!==el&&other.contains(el)));
    const matches=dedup.filter(el=>named(el)&&costMatch(el)&&!money.test(el.innerText||""));
    if(matches.length!==1) return {...base,status:"reward-not-verified"};
    const card=matches[0], buttons=unique([...(card.matches("button")?[card]:[]),...all(card,"button")]).filter(enabled);
    if(buttons.length!==1) return {...base,status:"reward-not-verified"};
    buttons[0].click();return {...base,status:"selected"};
  }
  if(phase==="confirm") {
    if(balance===null||balance<rule.cost||!named(store)||!costMatch(store)||money.test(store.innerText||"")||
       all(store,'textarea,input:not([type="hidden"])').length||
       all(store,'.reward-list-item,[data-test-selector="reward-list-item"]').length)
      return {...base,status:"confirmation-not-verified"};
    const btns=unique(all(store,'button[data-test-selector="reward-fulfillment-submit"],button[data-a-target="reward-fulfillment-submit"],button[data-test-selector="redeem-button"]').filter(enabled));
    if(btns.length!==1) return {...base,status:"confirmation-not-verified"};
    // Confirm only the specifically identified, exact-price points redemption.
    btns[0].click();return {...base,status:"submitted"};
  }
  return {...base,status:"unsupported"};
}
function codeFor(input) {return "(" + pageAction.toString() + ")(" + JSON.stringify(input) + ")";}
function validRule(name,cost,limit=1,interval=60) {
  const n=typeof name==="string"?name.trim():"";
  return n.length>0&&n.length<=100&&Number.isSafeInteger(cost)&&cost>=1&&cost<=10000000&&Number.isInteger(limit)&&limit>=1&&limit<=20&&Number.isInteger(interval)&&interval>=5&&interval<=1440?{name:n,cost,limit,interval}:null;
}
class LiveRewards {
  constructor(manager) {this.manager=manager;this.records=new Map();}
  record(id) {
    if(!this.records.has(id))this.records.set(id,{balance:null,bonuses:0,status:"Aguardando live",next:0,claimNext:0,pending:null,rule:null});
    return this.records.get(id);
  }
  public(id) {
    const r=this.records.get(id);
    return r?{balance:r.balance,bonuses:r.bonuses,status:r.status,rule:r.rule?{name:r.rule.name,cost:r.rule.cost,phase:r.rule.phase,limit:r.rule.limit,interval:r.rule.interval,done:r.rule.done,notBefore:r.rule.notBefore}:null}: null;
  }
  arm(id,name,cost,limit,interval) {
    const owner=this.manager.owners().find(o=>(o.lives||[]).some(l=>l.id===id&&l.platform==="twitch"));
    const rule=validRule(name,cost,limit,interval);
    if(!owner||!rule)return {ok:false,error:"Informe o nome exato da recompensa Twitch e seu custo em pontos."};
    const r=this.record(id);
    if(r.busy||r.rule&&STAGES.has(r.rule.phase))return {ok:false,error:"Aguarde a tentativa atual ou desarme antes."};
    r.rule={...rule,phase:"waiting",tries:0,done:0,notBefore:0,minBalance:null};r.status="Resgate armado: aguardando saldo";r.next=0;
    this.manager.onChange();return {ok:true};
  }
  disarm(id) {
    const r=this.records.get(id);
    if(r){if(r.busy&&r.rule&&STAGES.has(r.rule.phase))return {ok:false,error:"Aguarde a operação em andamento (até 5 segundos)."};r.rule=null;r.status="Resgate desarmado";this.manager.onChange();}
    return {ok:true};
  }
  stopRun(id) {
    const r=this.records.get(id);
    if(r){r.pending=null;r.next=0;if(r.rule&&STAGES.has(r.rule.phase)){r.rule.phase="blocked";r.status="Interrompido; confira o saldo antes de rearmar";}}
  }
  forget(id){this.records.delete(id);}
  async tick(run) {
    const m=this.manager;
    if(!m.enabled||run.status!=="live"||run.checking||run.failed||m.runs.get(run.id)!==run)return;
    const r=this.record(run.id), now=Date.now();
    if(r.busy||now<r.next)return;
    const wc=run.view.webContents;
    if(wc.isDestroyed()||wc.isLoading())return;
    const account=m.accounts.get(run.slotId+":"+run.platform);
    if(!account||!account.loggedIn)return;
    const settings=m.settings();
    const auto=run.platform==="twitch"?settings.autoBonusTwitch:settings.autoBonusKick;
    const rule=r.rule;
    let phase="scan";
    if(rule&&rule.phase==="waiting"&&now>=(rule.notBefore||0)&&!r.pending)phase="open";
    else if(rule&&STAGES.has(rule.phase))phase=rule.phase;
    // Shop automation is done only while this live is not visible to the user.
    if(phase!=="scan"&&phase!=="verify"&&(run.pip||m.bounds[run.id]||m.login||m.auth)) {
      if(phase!=="open"){rule.phase="blocked";r.status="Loja interrompida; confira antes de rearmar";m.onChange();}
      else if(r.status!=="Aguardando live em segundo plano"){r.status="Aguardando live em segundo plano";m.onChange();}
      phase="scan";
    }
    r.busy=true;r.next=now+INTERVAL;
    const previous=JSON.stringify(this.public(run.id));
    const token=rule, url=wc.getURL();
    let timeout;
    try {
      const res=await Promise.race([wc.executeJavaScriptInIsolatedWorld(WORLD,[{code:codeFor({
        platform:run.platform,channel:run.channel,phase,rule:token?{name:token.name,cost:token.cost,minBalance:token.minBalance}:null,
        claim:!!auto&&phase==="scan"&&!r.pending&&now>=r.claimNext
      })}]),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error("timeout")),5000);})]);
      if(m.runs.get(run.id)!==run||wc.isDestroyed()||r.rule!==token)return;
      if(wc.getURL()!==url){if(token&&phase!=="scan"){token.phase="blocked";r.status="Navegação durante resgate; confira o saldo";}return;}
      if(!res||res.status==="wrong-page")return;
      if(Number.isSafeInteger(res.balance)&&res.balance>=0)r.balance=res.balance;
      if(phase==="scan") {
        if(r.pending){
          if(res.bonusPresent===false&&res.balance!==null&&r.pending.balance!==null&&res.balance>r.pending.balance){
            r.bonuses++;r.status="Bônus confirmado pelo saldo";r.pending=null;
          } else if(now-r.pending.at>CLAIM_WAIT){r.pending=null;r.status="Bônus clicado; saldo não confirmado";}
        }
        if(res.status==="bonus-clicked"){r.pending={at:now,balance:res.balance};r.claimNext=now+CLAIM_WAIT;r.status="Bônus acionado; aguardando saldo";}
        else if(res.status==="ambiguous-bonus")r.status="Bônus ambíguo; nenhum clique";
        else if(!r.pending&&!r.bonuses&&!r.rule)r.status=auto?"Monitorando bônus e saldo":"Monitorando saldo";
      } else if(token) {
        if(res.status==="waiting-points"){token.phase="waiting";r.status="Aguardando pontos suficientes";}
        else if(res.status==="opened"){token.phase="select";token.minBalance=res.balance;r.status="Loja aberta; verificando recompensa";}
        else if(res.status==="selected"){token.phase="confirm";token.minBalance=res.balance;r.status="Recompensa localizada; verificando confirmação";}
        else if(res.status==="submitted"){token.phase="verify";token.before=res.balance;token.tries=0;r.status="Pedido enviado; conferindo saldo";}
        else if(phase==="verify"){
          if(res.balance!==null&&token.before!==null&&res.balance===token.before-token.cost){token.done++;token.phase=token.done>=token.limit?"done":"waiting";token.notBefore=now+token.interval*60000;token.minBalance=null;r.status="Resgate confirmado pelo saldo ("+token.done+"/"+token.limit+")";}
          else if(++token.tries>=4){token.phase="blocked";r.status="Saldo não confirmou; não será repetido";}
        } else {token.phase="blocked";r.status="Resgate pausado: "+({
          "shop-already-open":"loja já estava aberta","shop-not-found":"loja não identificada","reward-not-verified":"nome/preço não confirmados","confirmation-not-verified":"confirmação não identificada","balance-changed":"saldo alterado durante a operação"
        }[res.status]||"interface não reconhecida");}
      }
    } catch {
      if(token&&phase!=="scan"&&r.rule===token){token.phase="blocked";r.status="Resposta incerta; confira o saldo antes de rearmar";}
      else {r.claimNext=now+CLAIM_WAIT;r.status="Leitura da live indisponível";}
    } finally {
      clearTimeout(timeout);r.busy=false;
      if(previous!==JSON.stringify(this.public(run.id)))m.onChange();
    }
  }
}
module.exports={LiveRewards,pageAction,codeFor,validRule};
