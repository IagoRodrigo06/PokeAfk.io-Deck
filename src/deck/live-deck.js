'use strict';
const {BrowserWindow,WebContentsView,session}=require('electron');
const {randomUUID}=require('node:crypto');
const {LiveRewards}=require('./live-rewards');
const GROUPS=['free','0','1','2','3'];
const PLATFORMS=['twitch','kick'];
const RESERVED=new Set('login signup register directory categories browse following settings videos clips dashboard search downloads drops inventory subscriptions auth store api live user'.split(' '));
const initial=()=>({channels:[],enabled:false,limit:2,checkMin:5,autoBonusTwitch:false,autoBonusKick:false});
function parseChannel(platform,raw){
 if(!PLATFORMS.includes(platform)||typeof raw!=='string')return null;
 let channel=raw.trim().replace(/^@/,'');
 if(channel.includes('/')){try{const u=new URL(channel.startsWith('https://')?channel:'https://'+channel);const hosts=platform==='twitch'?['twitch.tv','www.twitch.tv','m.twitch.tv']:['kick.com','www.kick.com'];if(u.protocol!=='https:'||!hosts.includes(u.hostname)||u.username||u.password||u.port||u.pathname.split('/').filter(Boolean).length!==1)return null;channel=u.pathname.replace(/^\/|\/$/g,'');}catch{return null;}}
 channel=channel.toLowerCase();
 return /^[a-z0-9_][a-z0-9_-]{1,29}$/.test(channel)&&!RESERVED.has(channel)&&(platform!=='twitch'||/^[a-z0-9_]{2,25}$/.test(channel))?channel:null;
}
const urlOf=c=>'https://'+(c.platform==='twitch'?'www.twitch.tv':'kick.com')+'/'+c.channel;
function allowed(url,platform){try{const u=new URL(url);return u.protocol==='https:'&&(u.hostname===(platform==='twitch'?'twitch.tv':'kick.com')||u.hostname.endsWith('.'+(platform==='twitch'?'twitch.tv':'kick.com')));}catch{return false;}}
function cleanConfig(raw={}){
 raw=raw&&typeof raw==="object"?raw:{};const out=initial();Object.assign(out,{enabled:raw.enabled===true,limit:[1,2,3].includes(raw.limit)?raw.limit:2,checkMin:[1,2,5,10,15,30].includes(raw.checkMin)?raw.checkMin:5,autoBonusTwitch:raw.autoBonusTwitch===true,autoBonusKick:raw.autoBonusKick===true});
 for(const c of Array.isArray(raw.channels)?raw.channels:[]){const channel=parseChannel(c.platform,c.channel);if(!channel||!GROUPS.includes(c.slotId)||!c.id||typeof c.id!=='string'||out.channels.some(x=>x.id===c.id||x.channel===channel&&x.slotId===c.slotId&&x.platform===c.platform))continue;out.channels.push({id:c.id,slotId:c.slotId,platform:c.platform,channel,on:c.on!==false,mute:c.mute!==false});if(out.channels.length>=100)break;}
 return out;
}
const probeCode=`(()=>{const v=[...document.querySelectorAll('video')].sort((a,b)=>(!b.paused&&b.readyState>=2)-(!a.paused&&a.readyState>=2))[0];const off=!!document.querySelector('.channel-root__player--offline,.channel-status-info--offline,[data-testid="offline-channel"],[data-testid="channel-offline"]');return {playing:!!v&&!v.paused&&!v.ended&&v.readyState>=2,time:v?.currentTime||0,off,video:!!v}})()`;
class LiveDeck{
 constructor({store,win,send}){this.store=store;this.win=win;this.send=send;this.config=cleanConfig(store.get().deckLives);this.runs=new Map;this.runtime=new Map;this.accounts=new Map;this.bounds={};this.login=null;this.auth=null;this.rewards=new LiveRewards(this);this.selected=null;this.rect=null;this.timer=null;this.closing=false;this.config.enabled=false;}
 get enabled(){return this.config.enabled;}
 settings(){return this.config;}
 owners(){return GROUPS.map(id=>({id,lives:this.config.channels.filter(c=>c.slotId===id)}));}
 persist(){this.store.set('deckLives',this.config);}
 state(){return {...this.config,channels:this.config.channels.map(c=>{const r=this.runtime.get(c.id)||{};return {...c,status:!c.on?'Desligada':!this.enabled?'Pausada':r.status||'Na fila',retryAt:r.retryAt||0,rewards:this.rewards.public(c.id)};})};}
 healthState(){return this.state().channels.map(c=>{const r=this.runs.get(c.id);return {...c,running:!!r,openedAt:r?.openedAt??null,lastProbeAt:r?.lastProbeAt??null,lastAdvance:r?.lastAdvance??null};});}
 onChange(){if(!this.closing)this.send('deck:lives-state',this.state());}
 partition(c){return 'persist:pokeafk-live-'+c.slotId+'-'+c.platform;}
 runtimeOf(id){if(!this.runtime.has(id))this.runtime.set(id,{status:'Na fila',retryAt:0});return this.runtime.get(id);}
 start(){this.timer=setInterval(()=>this.tick().catch(()=>{}),10000);this.timer.unref?.();}
 configure(p){for(const k of ['enabled','autoBonusTwitch','autoBonusKick'])if(typeof p[k]==='boolean')this.config[k]=p[k];if([1,2,3].includes(p.limit))this.config.limit=p.limit;if([1,2,5,10,15,30].includes(p.checkMin))this.config.checkMin=p.checkMin;this.persist();this.reconcile();this.onChange();return this.state();}
 add(p){const channel=parseChannel(p.platform,p.channel);if(!channel||!GROUPS.includes(p.slotId))throw Error('Canal ou conta inválida.');if(this.config.channels.length>=100)throw Error('Limite de canais atingido.');if(!this.config.channels.some(c=>c.slotId===p.slotId&&c.platform===p.platform&&c.channel===channel))this.config.channels.push({id:randomUUID(),slotId:p.slotId,platform:p.platform,channel,on:true,mute:true});this.persist();this.reconcile();this.onChange();return this.state();}
 action(p){const i=this.config.channels.findIndex(c=>c.id===p.id);if(i<0)throw Error('Canal inexistente.');const c=this.config.channels[i];if(p.op==='remove'){this.close(c.id);this.rewards.forget(c.id);this.config.channels.splice(i,1);this.runtime.delete(c.id);}else if(p.op==='toggle'){c.on=!c.on;this.runtimeOf(c.id).retryAt=0;}else if(p.op==='mute'){c.mute=!c.mute;const r=this.runs.get(c.id);if(r)r.view.webContents.setAudioMuted(c.mute);}else if(p.op==='up'||p.op==='down'){const dir=p.op==='up'?-1:1;let j=i+dir;while(j>=0&&j<this.config.channels.length&&(this.config.channels[j].slotId!==c.slotId||this.config.channels[j].platform!==c.platform))j+=dir;if(j>=0&&j<this.config.channels.length)[this.config.channels[i],this.config.channels[j]]=[this.config.channels[j],this.config.channels[i]];}else if(p.op==='check'){this.runtimeOf(c.id).retryAt=0;const r=this.runs.get(c.id);if(r&&!r.view.webContents.isDestroyed())r.view.webContents.reload();}else throw Error('Ação inválida.');this.persist();this.reconcile();this.onChange();return this.state();}
 reconcile(){const wanted=new Set,now=Date.now();if(this.enabled)for(const slotId of GROUPS)for(const platform of PLATFORMS){const group=this.config.channels.filter(c=>c.on&&c.slotId===slotId&&c.platform===platform&&this.runtimeOf(c.id).retryAt<=now);for(const c of group.slice(0,this.config.limit)){if(wanted.size<8)wanted.add(c.id);}}
  for(const id of [...this.runs.keys()])if(!wanted.has(id))this.close(id);
  for(const c of this.config.channels){if(wanted.has(c.id)&&!this.runs.has(c.id)){try{this.open(c);}catch{const s=this.runtimeOf(c.id);s.status='Falha ao abrir';s.retryAt=now+60000;}}else if(!wanted.has(c.id)&&c.on&&this.runtimeOf(c.id).retryAt<=now)this.runtimeOf(c.id).status='Na fila';}
  this.applyLayout();}
 open(c){const parent=this.win();if(!parent||parent.isDestroyed())return;const ses=session.fromPartition(this.partition(c));const view=new WebContentsView({webPreferences:{session:ses,contextIsolation:true,nodeIntegration:false,sandbox:true,backgroundThrottling:false,webviewTag:false}});view.setBounds({x:0,y:0,width:640,height:360});view.setVisible(false);parent.contentView.addChildView(view);const wc=view.webContents;wc.setAudioMuted(c.mute);wc.setWindowOpenHandler(()=>({action:'deny'}));const guard=(e,url)=>{if(!allowed(typeof url==='string'?url:url?.url,c.platform))e.preventDefault();};wc.on('will-navigate',guard);wc.on('will-redirect',guard);
  const run={...c,view,status:'loading',checking:false,failed:false,openedAt:Date.now(),lastTime:-1,lastAdvance:Date.now(),lastProbeAt:null,busy:false};this.runs.set(c.id,run);this.runtimeOf(c.id).status='Carregando';
  wc.on('render-process-gone',()=>this.sleep(c.id,'Player caiu',60000));wc.on('did-fail-load',(_e,code,_desc,_url,main)=>{if(main&&code!==-3)this.sleep(c.id,'Falha de conexão',60000);});wc.loadURL(urlOf(c)).catch(()=>{if(this.runs.get(c.id)===run)this.sleep(c.id,'Falha de conexão',60000);});}
 close(id){const r=this.runs.get(id);if(!r)return;this.runs.delete(id);this.rewards.stopRun(id);delete this.bounds[id];try{const w=this.win();if(w&&!w.isDestroyed())w.contentView.removeChildView(r.view);if(!r.view.webContents.isDestroyed())r.view.webContents.close();}catch{}}
 sleep(id,status,delay){this.close(id);Object.assign(this.runtimeOf(id),{status,retryAt:Date.now()+delay});this.onChange();}
 async probe(r){if(r.busy||this.runs.get(r.id)!==r)return;r.busy=true;let timer;try{const wc=r.view.webContents;if(wc.isDestroyed())return;if(!allowed(wc.getURL(),r.platform))return;
  const loc=new URL(wc.getURL());if(loc.pathname.replace(/^\/|\/$/g,'').toLowerCase()!==r.channel){if(Date.now()-r.openedAt>30000&&!this.login){wc.loadURL(urlOf(r)).catch(()=>{});r.openedAt=Date.now();}return;}
  const data=await Promise.race([wc.executeJavaScriptInIsolatedWorld(1216,[{code:probeCode}]),new Promise(resolve=>timer=setTimeout(()=>resolve(null),5000))]);if(!data||this.runs.get(r.id)!==r)return;
  const now=Date.now(),s=this.runtimeOf(r.id);r.lastProbeAt=now;if(data.off&&now-r.openedAt>25000){this.sleep(r.id,'Fora do ar',this.config.checkMin*60000);return;}
  if(data.playing&&Math.abs(data.time-r.lastTime)>.15){r.lastAdvance=now;r.status='live';s.status='Ao vivo';}else if(now-r.openedAt>120000&&now-r.lastAdvance>90000){this.sleep(r.id,'Player sem resposta',60000);return;}else if(r.status!=='live')s.status=data.video?'Aguardando vídeo':'Aguardando live';
  r.lastTime=data.time;const cookies=await wc.session.cookies.get({url:urlOf(r)}).catch(()=>[]);this.accounts.set(r.slotId+':'+r.platform,{loggedIn:cookies.some(c=>c.name===(r.platform==='twitch'?'auth-token':'session_token')&&!!c.value)});await this.rewards.tick(r);
  }catch{}finally{clearTimeout(timer);r.busy=false;}}
 async tick(){if(this.closing)return;this.reconcile();await Promise.allSettled([...this.runs.values()].map(r=>this.probe(r)));this.reconcile();this.onChange();}
 layout(id,rect){this.selected=typeof id==='string'?id:null;this.rect=rect&&['x','y','w','h'].every(k=>Number.isFinite(rect[k]))?rect:null;this.applyLayout();}
 applyLayout(){const w=this.win();if(!w||w.isDestroyed())return;const [width,height]=w.getContentSize();this.bounds={};for(const [id,r] of this.runs){const a=this.rect,visible=id===this.selected&&a&&a.x>=0&&a.y>=0&&a.w>30&&a.h>30&&a.x+a.w<=width+2&&a.y+a.h<=height+2;if(visible){const b={x:Math.round(a.x),y:Math.round(a.y),width:Math.round(a.w),height:Math.round(a.h)};r.view.setBounds(b);r.view.setVisible(true);this.bounds[id]=b;}else r.view.setVisible(false);}}
 loginFor(slotId,platform){if(!GROUPS.includes(slotId)||!PLATFORMS.includes(platform))throw Error('Conta inválida.');if(this.login&&!this.login.isDestroyed()){this.login.focus();return;}
  const ses=session.fromPartition(this.partition({slotId,platform}));const w=new BrowserWindow({width:950,height:760,title:'PokeAfk Deck · '+platform,autoHideMenuBar:true,webPreferences:{session:ses,sandbox:true,contextIsolation:true,nodeIntegration:false,webviewTag:false}});this.login=w;w.webContents.setWindowOpenHandler(()=>({action:'deny'}));const guard=(e,url)=>{if(!allowed(typeof url==='string'?url:url?.url,platform))e.preventDefault();};w.webContents.on('will-navigate',guard);w.webContents.on('will-redirect',guard);w.on('closed',()=>{this.login=null;for(const r of this.runs.values())if(r.slotId===slotId&&r.platform===platform&&!r.view.webContents.isDestroyed())r.view.webContents.reload();});w.loadURL(platform==='twitch'?'https://www.twitch.tv/login':'https://kick.com/').catch(()=>{});}
 stop(){this.closing=true;clearInterval(this.timer);for(const id of [...this.runs.keys()])this.close(id);if(this.login&&!this.login.isDestroyed())this.login.destroy();}
}
module.exports={LiveDeck,parseChannel,cleanConfig};
