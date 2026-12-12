/* Gestão de Retrabalho E009 — cartografia isolada em OffscreenCanvas.
   O Worker redesenha o globo sem bloquear hover, formulários e tema.
   Somente dados geográficos sintéticos/ilustrativos. Sem rede externa. */
'use strict';
const TAU=Math.PI*2;
const tiltCos=Math.cos(.13),tiltSin=Math.sin(.13);
const THEMES={
  dark:{water:'#07293f',water2:'#0c4461',land:'#226d82',coast:'#adeaf2',grid:'#68bad0',route:'#76edf7',routeMain:'#d0fff4',halo:'#1ab0e2',dot:'#e2ffff'},
  light:{water:'#aedce7',water2:'#d6eef5',land:'#6daebe',coast:'#2b728d',grid:'#43859d',route:'#1487a7',routeMain:'#0a728f',halo:'#41a8ca',dot:'#056f88'}
};
let canvas=null,ctx=null,land=[],grid=[],routes=[],hubs=[];
let theme='light',slow=false,reduced=false,paused=false,initialized=false;
let w=0,h=0,dpr=1,cx=0,cy=0,r=0,left=0,top=0;
let angle=-30*Math.PI/180,cosAngle=Math.cos(angle),sinAngle=Math.sin(angle),elapsed=0;
let lastTick=0,lastDraw=0,raf=0,timer=0,frames=0,step=1;
let targetMs=slow?44:32,drawTimeSum=0,drawSamples=0,lastQuality=0,lastStatTime=0,lastPaintMs=0;
let cachedOcean=null,cachedShade=null;
function unit(v){const len=Math.hypot(v[0],v[1],v[2])||1;return[v[0]/len,v[1]/len,v[2]/len];}
function project(v){
  const X=v[0]*cosAngle+v[1]*sinAngle,Y=-v[0]*sinAngle+v[1]*cosAngle,Z=v[2];
  const z=X*tiltCos+Z*tiltSin;
  return {x:cx+Y*r,y:cy-(Z*tiltCos-X*tiltSin)*r,z};
}
function clip(){ctx.beginPath();ctx.arc(cx,cy,r,0,TAU);ctx.clip();}
function disc(p){
  ctx.save();
  const halo=ctx.createRadialGradient(cx,cy,r*.72,cx,cy,r*1.25);
  halo.addColorStop(0,'rgba(60,201,241,0)');
  halo.addColorStop(.75,theme==='dark'?'rgba(35,174,217,.15)':'rgba(10,115,162,.13)');
  halo.addColorStop(1,'rgba(25,145,196,0)');
  ctx.fillStyle=halo;ctx.beginPath();ctx.arc(cx,cy,r*1.26,0,TAU);ctx.fill();
  const ocean=ctx.createRadialGradient(cx-r*.36,cy-r*.39,r*.06,cx,cy,r*1.14);
  ocean.addColorStop(0,p.water2);ocean.addColorStop(.62,p.water);ocean.addColorStop(1,'#031727');
  ctx.fillStyle=ocean;ctx.beginPath();ctx.arc(cx,cy,r,0,TAU);ctx.fill();
  ctx.strokeStyle=theme==='dark'?'rgba(127,231,246,.48)':'rgba(7,111,147,.39)';
  ctx.lineWidth=1.1;ctx.stroke();ctx.restore();
}
function landLayer(p){
  ctx.save();clip();ctx.fillStyle=p.land;ctx.strokeStyle=p.coast;
  ctx.lineWidth=slow?.55:.65;ctx.globalAlpha=.84;
  for(const ring of land){
    if(ring.length<3)continue;
    const projected=ring.map(project);
    const visible=[];
    for(let i=0;i<projected.length;i++){
      const a=projected[i],b=projected[(i+1)%projected.length];
      if(a.z>=0)visible.push(a);
      if((a.z>=0)!==(b.z>=0)){
        let lo=0,hi=1,hit=a;
        const av=ring[i],bv=ring[(i+1)%ring.length];
        for(let j=0;j<7;j++){
          const t=(lo+hi)*.5;
          hit=project(unit([av[0]*(1-t)+bv[0]*t,av[1]*(1-t)+bv[1]*t,av[2]*(1-t)+bv[2]*t]));
          if((hit.z>=0)===(a.z>=0))lo=t;else hi=t;
        }
        visible.push(hit);
      }
    }
    if(visible.length<3)continue;
    ctx.beginPath();ctx.moveTo(visible[0].x,visible[0].y);
    for(let j=1;j<visible.length;j++)ctx.lineTo(visible[j].x,visible[j].y);
    ctx.closePath();ctx.fill();ctx.stroke();
  }
  ctx.restore();
}
function gridLayer(p){
  ctx.save();clip();ctx.strokeStyle=p.grid;ctx.globalAlpha=.30;ctx.lineWidth=slow?.45:.58;
  for(const vertices of grid){
    ctx.beginPath();let visible=false;
    for(const vertex of vertices){
      const q=project(vertex);
      if(q.z>.003){if(!visible)ctx.moveTo(q.x,q.y);else ctx.lineTo(q.x,q.y);visible=true;}
      else visible=false;
    }
    ctx.stroke();
  }
  ctx.restore();
}
function routesLayer(p){
  ctx.save();clip();ctx.lineCap='round';
  const vertexStep=slow?2:step;
  for(const route of routes){
    ctx.beginPath();let visible=false;
    for(let i=0;i<route.vertices.length;i+=vertexStep){
      const q=project(route.vertices[i]);
      if(q.z>.012){if(!visible)ctx.moveTo(q.x,q.y);else ctx.lineTo(q.x,q.y);visible=true;}
      else visible=false;
    }
    ctx.lineWidth=route.main?.92:.54;
    ctx.strokeStyle=route.main?p.routeMain:p.route;
    ctx.globalAlpha=route.main?.48:.22;
    ctx.stroke();
    if(route.main&&!slow){ctx.lineWidth=2.2;ctx.globalAlpha=.024;ctx.stroke();}
  }
  ctx.restore();
}
function finish(){
  ctx.save();const shade=ctx.createLinearGradient(cx-r,cy-r*.5,cx+r,cy+r*.6);
  shade.addColorStop(0,'rgba(255,255,255,.14)');shade.addColorStop(.36,'rgba(255,255,255,0)');shade.addColorStop(1,'rgba(0,5,17,.55)');
  ctx.fillStyle=shade;ctx.beginPath();ctx.arc(cx,cy,r-.1,0,TAU);ctx.fill();
  ctx.strokeStyle=theme==='dark'?'rgba(123,233,253,.47)':'rgba(27,124,160,.28)';
  ctx.lineWidth=slow?1.4:2;ctx.beginPath();ctx.arc(cx,cy,r+1,0,TAU);ctx.stroke();
  ctx.restore();
}
function hubLayer(p){
  ctx.save();clip();ctx.fillStyle=p.dot;ctx.globalAlpha=.70;
  for(let i=0;i<hubs.length;i++){
    if(slow&&i%2)continue;
    const q=project(hubs[i]);if(q.z<=.035)continue;
    ctx.beginPath();ctx.arc(q.x,q.y,1.1+q.z*.85,0,TAU);ctx.fill();
  }
  ctx.restore();
}
function rebuildStaticLayers(){
  // Oceano, halo, iluminacao e borda sao dependentes apenas do tema/tamanho.
  // Guarda os gradientes uma vez; os continentes e rotas continuam girando.
  const make=(paint)=>{
    const layer=new OffscreenCanvas(canvas.width,canvas.height);
    const layerCtx=layer.getContext('2d',{alpha:true,desynchronized:true});
    layerCtx.setTransform(dpr,0,0,dpr,-left*dpr,-top*dpr);
    const displayCtx=ctx;ctx=layerCtx;
    try{paint();}finally{ctx=displayCtx;}
    return layer;
  };
  cachedOcean=make(()=>disc(THEMES[theme]||THEMES.light));
  cachedShade=make(finish);
}
function draw(){
  if(!initialized||paused||!w||!ctx)return;
  const t0=performance.now(),p=THEMES[theme]||THEMES.light;
  ctx.save();ctx.setTransform(1,0,0,1,0,0);
  ctx.clearRect(0,0,canvas.width,canvas.height);
  if(cachedOcean)ctx.drawImage(cachedOcean,0,0);
  ctx.restore();
  gridLayer(p);landLayer(p);routesLayer(p);
  if(cachedShade){
    ctx.save();ctx.setTransform(1,0,0,1,0,0);
    ctx.drawImage(cachedShade,0,0);
    ctx.restore();
  }
  hubLayer(p);
  frames++;
  const cost=performance.now()-t0;
  lastPaintMs=cost;drawTimeSum+=cost;drawSamples++;
  if(!lastQuality)lastQuality=t0;
  if(t0-lastQuality>4500 && drawSamples>12){
    const mean=drawTimeSum/drawSamples;
    step=mean>17?2:1;
    targetMs=slow?50:mean>23?48:mean>14?40:33;
    drawTimeSum=0;drawSamples=0;lastQuality=t0;
    self.postMessage({type:'stats',frames,baseInterval:targetMs,routeStride:step,paintMs:mean});
  }
}
function resize(view){
  w=view.w;h=view.h;dpr=view.dpr;cx=view.cx;cy=view.cy;r=view.r;left=view.left;top=view.top;
  canvas.width=view.pxW;canvas.height=view.pxH;
  ctx.setTransform(dpr,0,0,dpr,-left*dpr,-top*dpr);
  rebuildStaticLayers();draw();
}
function schedule(){
  if(paused||reduced||!initialized)return;
  // Timer previsivel em Dedicated Workers, inclusive Chromium headless.
  // A composicao acontece no OffscreenCanvas, fora da thread da UI.
  timer=setTimeout(()=>loop(performance.now()),16);
}
function loop(now){
  raf=0;timer=0;
  if(paused||reduced||!initialized)return;
  if(!lastTick)lastTick=now;
  const dt=Math.min(70,Math.max(0,now-lastTick));lastTick=now;
  elapsed+=dt;angle=(angle+dt*.000009)%TAU;
  cosAngle=Math.cos(angle);sinAngle=Math.sin(angle);
  if(!lastDraw || now-lastDraw>=targetMs){draw();lastDraw=now;}
  if(!lastStatTime||now-lastStatTime>850){
    lastStatTime=now;
    self.postMessage({type:'stats',frames,baseInterval:targetMs,routeStride:step,angle,lastPaintMs});
  }
  schedule();
}
self.onmessage=event=>{
  const d=event.data||{};
  try{
    if(d.type==='init'){
      canvas=d.canvas;ctx=canvas.getContext('2d',{alpha:true,desynchronized:true});
      land=d.land;grid=d.grid;routes=d.routes;hubs=d.hubs;
      theme=d.theme==='dark'?'dark':'light';slow=!!d.slow;reduced=!!d.reduced;
      targetMs=slow?50:33;initialized=true;
      if(!ctx)throw new Error('OffscreenCanvas 2D context unavailable');
      resize(d.view);
      self.postMessage({type:'ready',frames});
      if(!paused&&!reduced)schedule();
    }else if(d.type==='resize' && initialized){resize(d.view);}
    else if(d.type==='theme' && initialized){theme=d.theme==='dark'?'dark':'light';rebuildStaticLayers();draw();}
    else if(d.type==='pause' && initialized){
      paused=!!d.paused;
      if(paused){if(raf)self.cancelAnimationFrame?.(raf);if(timer)clearTimeout(timer);raf=0;timer=0;}
      else{lastTick=0;lastDraw=0;if(reduced)draw();else if(!raf&&!timer)schedule();}
    }else if(d.type==='stats' && initialized){self.postMessage({type:'stats',frames,baseInterval:targetMs,routeStride:step});}
  }catch(error){self.postMessage({type:'error',message:String(error&&error.message||error)});}
};
