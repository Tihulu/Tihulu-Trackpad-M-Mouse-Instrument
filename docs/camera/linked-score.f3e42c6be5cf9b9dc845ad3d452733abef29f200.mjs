// SPDX-License-Identifier: AGPL-3.0-or-later
// Standalone instruments and the normal Performance workspace use the local
// clock unchanged. Only a studio opened explicitly by the paired phone has a
// second destination for its song or custom-set arrangement.
function destination(){
  try{return globalThis.frameElement?.tihuluScoreLink;}catch{return null;}
}

export function syncLinkedScore(){destination()?.sync();}

export function linkScoreClock(clock,getSettings,resolveNotes=step=>step.notes){
  const link=destination();
  if(!link)return clock;
  let current=null;
  const cancel=()=>{
    if(current)link.stop(current);
    current=null;
    clock.cancel();
  };
  return {
    cancel,
    play(next,stop,describe){
      if(current)cancel();
      const run=current={getSettings};
      let first=true;
      clock.play(()=>{
        const event=next();
        if(!event)return null;
        const start=first;
        first=false;
        return {beats:event.beats,play(){
          if(current!==run)return;
          if(start && describe){
            const data=describe();
            const steps=data?.steps.map(step=>({beats:step.beats,notes:resolveNotes(step)}));
            link.start(run,data && {steps,loop:data.loop,startAt:data.startAt,single:data.single});
          }
          if(run.reordered)link.stop(run,true);
          event.play();
        }};
      },stop);
    },
    setLoop(loop){if(current)link.loop(current,loop);},
    orderChanged(){if(current)current.reordered=true;},
  };
}
