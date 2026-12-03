'use strict';
const $ = (selector) => document.querySelector(selector);
const parts=[
  ['Outer ring','The outer ring seats in the housing. Its raceway guides the balls around the bearing.'],
  ['Rolling elements','The steel balls roll between the two raceways and transmit load from one ring to the other.'],
  ['Cage','The cage spaces the balls around the bearing and guides them as they move.'],
  ['Inner ring','The inner ring fits around the shaft. Its raceway forms the inner track for the balls.']
];
function choice(label,fn){
  const button=document.createElement('button');
  button.type='button';button.textContent=label;
  button.addEventListener('click',fn);
  return button;
}
function mark(buttons,index){Array.from(buttons).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));}
let selectedPart=0;
const journey=$('.journey'),panel=$('.inspect-panel'),copy=$('.hero-copy'),sceneHost=$('#scene'),still=$('.fallback');
const dock=$('#bearing-dock'), stageGrid=$('.stage-grid');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let progress=0,draw=null,loading=false,failed=false,trigger=null;
function staticMode(){return reduced.matches || failed || !window.ScrollTrigger;}
function selectPart(index){
  selectedPart=index;
  mark($('.part-choices').children,index);
  $('.explanation').textContent=parts[index][1];
  $('.callout span').textContent=parts[index][0];
  if(staticMode())still.src='assets/part-'+index+'.webp';
  else paint(progress);
}
parts.forEach(([name],i)=>$('.part-choices').append(choice(name,()=>selectPart(i))));
const clamp=x=>Math.max(0,Math.min(1,x));
function smooth(start,end,p){const t=clamp((p-start)/(end-start));return t*t*(3-2*t);}
function paint(p){
  progress=p;
  if(staticMode())return;
  const compact=innerWidth<=700;
  const introFade=smooth(.025,.17,p);
  const spread=smooth(.22,.54,p)*(1-smooth(.69,.80,p));
  const panelOpacity=smooth(.40,.53,p)*(1-smooth(.70,.79,p));
  const inspect=p>.46 && p<.77;
  const travel=smooth(.79,1,p);
  copy.style.opacity=1-introFade;copy.inert=introFade>.94;
  copy.style.translate='0 '+(-introFade*18)+'px';
  $('.figure-tag').style.opacity=1-introFade;
  panel.inert=!inspect;panel.style.opacity=panelOpacity;
  $('.scroll-label').textContent=p>=.77?'Explore bearing range':inspect?'Scroll to reassemble':'Scroll to disassemble';
  $('.hero-foot a').href=p>.46?'#range':'#inside';
  $('.hero-foot').style.opacity=1-smooth(.76,.85,p);
  $('.hero-foot').inert=p>.85;
  $('.track i').style.transform='scaleX('+Math.max(.07,p)+')';
  const flying=Boolean(draw && p<1);
  document.body.classList.toggle('bearing-in-flight',flying && p>.79);
  sceneHost.parentElement.classList.toggle('hero-complete',p===1);
  stageGrid.style.opacity=1-smooth(.79,.995,p);
  sceneHost.classList.toggle('ready',flying);
  if(flying){
    const frame=sceneHost.getBoundingClientRect();
    const target=dock.getBoundingClientRect();
    const landing=travel ? {
      progress:travel, x:target.left+target.width/2-frame.left,
      y:target.top+target.height/2-frame.top, size:target.width
    } : null;
    const point=draw({spread,turn:smooth(0,.48,p)*(1-smooth(.69,.80,p)),
      zoom:0,selected:inspect?selectedPart:-1,compact,landing});
    if(point){
      const tag=$('.callout');
      tag.style.display=inspect && panelOpacity>.8?'flex':'none';
      tag.style.left=Math.max(6,Math.min(sceneHost.clientWidth-tag.offsetWidth-6,point.x))+'px';
      tag.style.top=point.y+'px';
    }
  }else $('.callout').style.display='none';
  if(p>.005 && p<1 && !draw)loadScene();
}
function mode(){
  trigger?.kill();trigger=null;
  const simple=staticMode();
  document.body.classList.toggle('static-view',simple);
  document.body.classList.toggle('dock-motion',!simple);
  still.hidden=!simple;
  panel.inert=!simple;copy.inert=false;
  if(simple){
    copy.style.cssText='';panel.style.cssText='';$('.portrait').style.cssText='';$('.callout').style.display='none';
    stageGrid.style.opacity='';
    document.body.classList.remove('bearing-in-flight');
    still.src='assets/part-'+selectedPart+'.webp';
  }else{
    gsap.registerPlugin(ScrollTrigger);
    trigger=ScrollTrigger.create({trigger:journey,start:()=> 'top '+getComputedStyle(document.documentElement).getPropertyValue('--nav').trim(),end:()=>'+='+(journey.offsetHeight-$('.stage').offsetHeight),invalidateOnRefresh:true,onUpdate:self=>paint(self.progress),onRefresh:self=>paint(self.progress)});
    paint(trigger.progress);
  }
}
function loadScene(){
  if(loading || draw || staticMode())return;
  loading=true;
  const script=document.createElement('script');script.src='vendor/assembly.js';
  const fallback=()=>{failed=true;mode();};
  script.onload=async()=>{
    try{draw=await window.createBearingScene(sceneHost);sceneHost.querySelector('canvas').addEventListener('webglcontextlost',fallback,{once:true});paint(progress);}
    catch{fallback();}
  };
  script.onerror=fallback;document.head.append(script);
}
document.querySelectorAll('[data-inspect]').forEach(link=>link.addEventListener('click',e=>{
  if(link.getAttribute('href')==='#range')return;
  e.preventDefault();
  if(staticMode())panel.scrollIntoView({block:'center'});
  else {loadScene();window.scrollTo({top:trigger.start+.61*(trigger.end-trigger.start),behavior:'instant'});paint(.61);}
  panel.querySelector('h2').focus({preventScroll:true});
}));
reduced.addEventListener('change',()=>{mode();loadScene();});
window.addEventListener('resize',()=>{if(!staticMode())paint(progress);});
selectPart(0);mode();
loadScene();

