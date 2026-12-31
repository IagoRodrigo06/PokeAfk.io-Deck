'use strict';
// Keys are scoped by DevTools session: worker request IDs can be reused.
class SocketTracker {
 constructor(){this.known=new Set();this.open=new Set();}
 key(session,id){return JSON.stringify([session||'',String(id)]);}
 created(key){this.known.add(key);}
 knows(key){return this.known.has(key);}
 opened(key){if(!this.knows(key))return false;this.open.add(key);return true;}
 closed(key){if(!this.known.delete(key))return false;return this.open.delete(key);}
 hasOpen(){return this.open.size>0;}
 dropSession(session){for(const key of this.known)if(JSON.parse(key)[0]===(session||'')){this.known.delete(key);this.open.delete(key);}}
 clear(){this.open.clear();this.known.clear();}
}
function accountBounds(cell,last){
 if(cell&&Number.isFinite(cell.w)&&Number.isFinite(cell.h)&&cell.w>20&&cell.h>20){
  const bounds={x:Math.round(cell.x),y:Math.round(cell.y),width:Math.round(cell.w),height:Math.round(cell.h)};
  return {bounds,last:{width:bounds.width,height:bounds.height}};
 }
 const size=last||{width:900,height:650};
 return {bounds:{x:-size.width-32,y:-size.height-32,width:size.width,height:size.height},last:size};
}
module.exports={SocketTracker,accountBounds};
