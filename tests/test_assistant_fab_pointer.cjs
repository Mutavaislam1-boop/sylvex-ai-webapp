const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('webapp/js/cabinet.js','utf8');
const start=source.indexOf('  function initAiAssistantFab()');
const end=source.indexOf('  function applyAiAssistantVisibility()',start);
function setup(){
  const handlers={},positions=new Map();let opens=0;
  const fab={style:{},classList:{add(){},remove(){}},setPointerCapture(){},
    addEventListener(type,fn){(handlers[type]??=[]).push(fn);}};
  const context={document:{getElementById:()=>fab,documentElement:{classList:{add(){},remove(){}}}},
    isBrowserApp:()=>false,isWebEmbed:()=>false,innerWidth:400,innerHeight:800,
    localStorage:{getItem:k=>positions.get(k)||null,setItem:(k,v)=>positions.set(k,v)},
    S:{tg:{disableVerticalSwipes(){},enableVerticalSwipes(){}}},addEventListener(){},
    applyAiAssistantVisibility(){}};
  vm.runInNewContext(source.slice(start,end)+'\ninitAiAssistantFab();',context);
  function event(type,x=380,y=300){
    let stopped=false;
    const e={type,clientX:x,clientY:y,pointerId:1,isPrimary:true,button:0,detail:1,
      preventDefault(){},stopPropagation(){},stopImmediatePropagation(){stopped=true;}};
    for(const fn of handlers[type]||[])fn(e);
    if(type==='click'&&!stopped)opens++;
  }
  return {event,get opens(){return opens;}};
}
test('a tap with normal finger jitter still opens Assistant',()=>{
  const h=setup();h.event('pointerdown');h.event('pointermove',382,302);h.event('pointerup',382,302);h.event('click');
  assert.equal(h.opens,1);
});
test('a deliberate drag consumes its click and the next tap still opens',()=>{
  const h=setup();h.event('pointerdown');h.event('pointermove',100,420);h.event('pointerup',100,420);h.event('click');
  assert.equal(h.opens,0);
  h.event('pointerdown');h.event('pointerup');h.event('click');assert.equal(h.opens,1);
});
test('a cancelled drag does not consume the next activation',()=>{
  const h=setup();h.event('pointerdown');h.event('pointermove',100,420);h.event('pointercancel',100,420);
  h.event('click');assert.equal(h.opens,1);
});
