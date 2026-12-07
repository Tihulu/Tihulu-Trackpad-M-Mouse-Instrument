// SPDX-License-Identifier: AGPL-3.0-or-later
const clamp=v=>Math.max(0,Math.min(1,v));
const pick=(v,list,f)=>list.includes(v)?v:f;
export function helperPedal(raw={}) {
  if(!raw || typeof raw!=='object')raw={};
  return {gesture:pick(raw.gesture,['off','size','pressure','hold','toggle','clickHold','clickToggle'],'off'),
    threshold:Number.isFinite(raw.threshold)?clamp(raw.threshold):.55,share:raw.share===true};
}
// State belongs to a physical surface, so a second finger cannot accidentally toggle the pedal.
export class SurfacePedals {
  constructor(change){this.change=change;this.state=new Map();}
  update(source,points,config) {
    const prev=this.state.get(source) || {touch:false,click:false,active:false};
    const touch=points.length>0,click=points.some(p=>p.pressed===true);
    const size=Math.max(-1,...points.map(p=>Number.isFinite(p.size)?p.size:-1));
    const pressure=Math.max(-1,...points.map(p=>p.pressed&&Number.isFinite(p.pressure)?p.pressure:-1));
    let active=false;
    if(config.gesture==='hold')active=touch;
    if(config.gesture==='clickHold')active=click;
    if(config.gesture==='toggle')active=prev.active!==(!prev.touch&&touch&&(source!=='mouse'||config.threshold===0||size>=config.threshold));
    if(config.gesture==='clickToggle')active=prev.active!==(!prev.click&&click);
    if(['size','pressure'].includes(config.gesture)){
      const value=config.gesture==='size'?size:pressure;
      active=value>=Math.max(0,config.threshold-(prev.active?.08:0));
    }
    this.state.set(source,{touch,click,active});
    if(active!==prev.active)this.change(source,active);
  }
  clear(source){if(this.state.get(source)?.active)this.change(source,false);this.state.delete(source);}
}
// Use the original Mac controller's resting positions. The simulator displays
// the corresponding physical angle even with an inverted or curved response.
export function lidNeutralPosition(cfg) {
  if (cfg.target==='pitch') return .5;
  if (cfg.target==='expression' || (cfg.target==='cc' && [7,11].includes(cfg.cc))) return 1;
  if (cfg.target==='cc' && cfg.cc===10) return .5;
  return 0;
}
export function lidNeutralAngle(cfg) {
  let input=lidNeutralPosition(cfg);
  if (cfg.curve==='soft') input=Math.sqrt(input);
  if (cfg.curve==='fast') input*=input;
  return cfg.low+(cfg.invert?1-input:input)*(cfg.high-cfg.low);
}
export function calibratedLid(degrees,cfg,previous,time) {
  if(!Number.isFinite(degrees)||!Number.isFinite(time)||(previous && time<=previous.time))return null;
  let value=clamp((degrees-cfg.low)/(cfg.high-cfg.low));
  if(cfg.invert)value=1-value;
  if(cfg.curve==='soft')value*=value;
  if(cfg.curve==='fast')value=Math.sqrt(value);
  if(value!==0&&value!==1&&previous&&cfg.smoothing>0&&time-previous.time<=500){
    value=previous.pos+(value-previous.pos)*(1-Math.exp(-(time-previous.time)/cfg.smoothing));
  }
  return {pos:value,time};
}
export function mapReading(m,c,time) {
  const input=({x:c.x,y:1-c.y,size:c.size,pressure:c.pressure,touch:1})[m.source];
  if(!Number.isFinite(input))return null;
  let position=clamp(input);
  if(m.response==='relative'){
    c.anchors??=new Map();
    let a=c.anchors.get(m);
    if(!a){a={origin:position,time,value:m.reference};c.anchors.set(m,a);return null;}
    const target=clamp(m.reference+(position-a.origin)*m.gain);
    const elapsed=time-a.time;
    position=m.smoothing>0&&elapsed>=0&&elapsed<=500?a.value+(target-a.value)*(1-Math.exp(-elapsed/m.smoothing)):target;
    a.value=position;a.time=time;
  }
  const value=(m.min+position*(m.max-m.min))/127;
  return m.target==='pitch'?value*2-1:value;
}
