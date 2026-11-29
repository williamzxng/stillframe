/* The field map reads the same floor survey used to build the level. */
(() => {
  'use strict';
  const stops = [
    {id:'slabExposure', title:'Quarry', target:'slab', note:'Find the brass mark set into the paving at the left lookout. From there you can frame the long stone slab across the void.'},
    {id:'spanExposure', title:'Broken span', target:'bridge', note:'The matching brass mark faces the gap. Raise the photograph and move until both ends of the stone meet the banks.'},
    {id:'landscapeExposure', title:'Causeway', target:'screen', source:'landscape', note:'Face west to photograph the distant island. At the clay wall, align the open part of that view with the path ahead.'},
    {id:'plate', title:'Weighbridge', target:'specimen', note:'From the button left of the gate, look west across the void and photograph the cube. Place its print overhead and step aside as it falls.'},
    {id:'observatory', title:'Observatory', target:'gate', note:'Leave the weight on the button to hold the gate open. Climb the stair and walk up to the brass rings beneath the dome.'}
  ];
  const svgNS = 'http://www.w3.org/2000/svg';
  function mark(parent, tag, attrs) {
    const item = document.createElementNS(svgNS,tag);
    for (const [key,value] of Object.entries(attrs)) item.setAttribute(key,String(value));
    parent.append(item); return item;
  }
  function label(parent, x, y, value, attrs={}) {
    const t = mark(parent,'text',{x,y,...attrs}); t.textContent = value; return t;
  }
  window.createFieldMap = function createFieldMap(plan, player, state={}) {
    const wrapper = document.createElement('div');
    wrapper.className = 'field-map';
    const portrait = matchMedia('(max-width: 560px) and (orientation: portrait)').matches;
    const width = portrait ? 340 : 660, height = portrait ? 308 : 283;
    const orient = (x,z) => portrait ? [x,z] : [-z,x];
    const ends = plan.floors.flatMap(f => [
      orient(f.x-f.width/2,f.z-f.depth/2), orient(f.x+f.width/2,f.z+f.depth/2)
    ]);
    for (const point of plan.landmarks) ends.push(orient(point.x,point.z));
    const xs = ends.map(p=>p[0]), ys = ends.map(p=>p[1]);
    const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
    const scale = Math.min((width-58)/(right-left),(height-44)/(bottom-top));
    const project = (x,z) => {
      const [u,v] = orient(x,z);
      return [width/2+(u-(left+right)/2)*scale, height/2+(v-(top+bottom)/2)*scale];
    };
    const points = new Map(plan.landmarks.map(p=>[p.id,project(p.x,p.z)]));
    const svg = mark(wrapper,'svg',{class:'map-sheet',viewBox:'0 0 '+width+' '+height,role:'img','aria-label':'Lightwell site plan. A dashed walking route connects the quarry, broken span, causeway, weighbridge and observatory.'});
    const defs = mark(svg,'defs',{});
    const grid = mark(defs,'pattern',{id:'survey-grid',width:16,height:16,patternUnits:'userSpaceOnUse'});
    mark(grid,'circle',{cx:1,cy:1,r:.68,fill:'#b6ad9a'});
    mark(svg,'rect',{x:0,y:0,width,height,fill:'url(#survey-grid)'});
    const floor = mark(svg,'g',{class:'survey-floors'});
    for (const f of plan.floors) {
      const [cx,cy] = project(f.x,f.z);
      const w = (portrait?f.width:f.depth)*scale, h = (portrait?f.depth:f.width)*scale;
      mark(floor,'rect',{x:cx-w/2,y:cy-h/2,width:w,height:h,class:'survey-floor '+f.kind});
      if (f.kind === 'stairs') {
        const longX = w>h, len = Math.max(w,h), count = Math.max(4,Math.round(len/(scale*.5)));
        for (let step=1;step<count;step++) {
          const tick = (step/count-.5)*len;
          mark(floor,'line',{x1:cx+(longX?tick:-w/2),x2:cx+(longX?tick:w/2),y1:cy+(longX?-h/2:tick),y2:cy+(longX?h/2:tick),class:'survey-tread'});
        }
      }
    }
    mark(svg,'polyline',{points:plan.route.map(p=>project(...p).join(',')).join(' '),class:'survey-route'});
    const compass = mark(svg,'g',{transform:'translate('+(portrait?width-24:width-36)+',27)'});
    mark(compass,'path',{d:portrait?'M0 11 V-2 m-4 5 4-7 4 7':'M-10 0 H5 m-5 -4 7 4-7 4',class:'survey-arrow'});
    label(compass,portrait?0:13,portrait?-8:3,'N',{'text-anchor':'middle',class:'survey-north'});
    const sights=mark(svg,'g',{class:'survey-sights'}), markers=mark(svg,'g',{});
    const list=document.createElement('div'); list.className='map-stops';
    list.setAttribute('role','group'); list.setAttribute('aria-label','Places on the map');
    const caption=document.createElement('p');caption.className='map-caption';caption.setAttribute('aria-live','polite');
    const controls=stops.map((stop,i)=>{
      const [x,y]=points.get(stop.id);
      const pin=mark(markers,'g',{transform:'translate('+x+','+y+')',class:'survey-pin'});
      mark(pin,'circle',{r:portrait?10:10.8});
      label(pin,0,3.7,String(i+1),{'text-anchor':'middle'});
      const button=document.createElement('button'); button.type='button';
      const num=document.createElement('b');num.textContent=String(i+1);num.setAttribute('aria-hidden','true');
      button.append(num,document.createTextNode(stop.title));list.append(button);
      const choose=()=>select(i);
      pin.addEventListener('click',choose);button.addEventListener('click',choose);
      return {pin,button};
    });
    function select(index) {
      controls.forEach(({pin,button},i)=>{
        pin.classList.toggle('selected',i===index);button.setAttribute('aria-pressed',String(i===index));
      });
      const stop=stops[index];sights.replaceChildren();caption.textContent=stop.note;
      for (const sight of [stop.source,stop.target].filter(Boolean)) {
        const [x1,y1]=points.get(stop.id),[x2,y2]=points.get(sight);
        mark(sights,'line',{x1,y1,x2,y2});
        mark(sights,'circle',{cx:x2,cy:y2,r:5});
      }
    }
    if(player){
      const [x,y]=project(player.x,player.z);
      const dx=-Math.sin(player.yaw), dz=-Math.cos(player.yaw);
      const [u,v]=orient(dx,dz);
      const angle=Math.atan2(v,u)*180/Math.PI+90;
      const pin=mark(svg,'g',{transform:'translate('+x+','+y+') rotate('+angle+')',class:'survey-player'});
      mark(pin,'path',{d:'M0 -9 5.5 5 0 3 -5.5 5z'});
      const key=mark(svg,'g',{transform:'translate(14,'+(height-13)+')'});
      mark(key,'path',{d:'M0 -6 4 4 0 2 -4 4z',class:'survey-player-key'});
      label(key,9,3,'You are here',{class:'survey-key'});
    }
    wrapper.append(list,caption);
    const stage=state.checkpoint??-1;
    const index=state.completed||state.gateOpen ? 4 : stage>=1 ? 3 : stage===0 ? 2 : state.hasPhoto||state.placements ? 1 : 0;
    select(index);return wrapper;
  };
})();
