/* Globo de engenharia — canvas 2D, dados cartograficos locais, sem SDK/CDN.
   Nao altera o tema automaticamente: a paleta segue somente data-theme.
   A primeira composicao ja usa a paleta definitiva (sem reestilizacao tardia). */
(() => {
  'use strict';
  const DEG = Math.PI / 180;
  const TWO_PI = Math.PI * 2;
  /* E006 — rede mundial ilustrativa. A geografia local inclui 271 polígonos
     terrestres (países, territórios e ilhas), sem IDs de países. Cada região
     disponível recebe ao menos um ponto; grandes áreas recebem pontos extras.
     A seleção pseudoaleatória é determinística para evitar que a rede mude
     ou pisque a cada recarga. Não representa tráfego ou dados operacionais. */
  const landPolygons=window.FACCHINI_WORLD_POLYGONS||[];
  const random=(()=>{let state=0xFAC2026;return()=>{
    state=(state+0x6D2B79F5)|0;
    let value=Math.imul(state^(state>>>15),1|state);
    value^=value+Math.imul(value^(value>>>7),61|value);
    return ((value^(value>>>14))>>>0)/4294967296;
  };})();
  const get3=([lon,lat])=>{
    const a=lon*DEG,b=lat*DEG,c=Math.cos(b);
    return [c*Math.cos(a),c*Math.sin(a),Math.sin(b)];
  };
  const normalized=v=>{
    const n=Math.hypot(...v)||1;
    return [v[0]/n,v[1]/n,v[2]/n];
  };
  const spherical=(start,end,t)=>{
    const a=get3(start),b=get3(end);
    const dot=Math.max(-1,Math.min(1,a[0]*b[0]+a[1]*b[1]+a[2]*b[2]));
    const angle=Math.acos(dot),sinAngle=Math.sin(angle);
    if(sinAngle<.001)return normalized(a.map((v,i)=>v*(1-t)+b[i]*t));
    const wa=Math.sin((1-t)*angle)/sinAngle,wb=Math.sin(t*angle)/sinAngle;
    return [a[0]*wa+b[0]*wb,a[1]*wa+b[1]*wb,a[2]*wa+b[2]*wb];
  };
  function normalizeLongitude(value){
    return ((value+180)%360+360)%360-180;
  }
  function insidePolygon(point,ring){
    let inside=false;
    for(let i=0,j=ring.length-1;i<ring.length;j=i++){
      const xi=ring[i][0],yi=ring[i][1],xj=ring[j][0],yj=ring[j][1];
      if((yi>point[1])!==(yj>point[1]) &&
        point[0]<(xj-xi)*(point[1]-yi)/((yj-yi)||1e-10)+xi)inside=!inside;
    }
    return inside;
  }
  function polygonGeometry(original){
    const lonValues=original.map(p=>p[0]);
    const wrap=Math.max(...lonValues)-Math.min(...lonValues)>185;
    const ring=original.map(([lon,lat])=>[wrap&&lon<0?lon+360:lon,lat]);
    let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
    let doubleArea=0,weightedX=0,weightedY=0;
    ring.forEach(([x,y],i)=>{
      minX=Math.min(minX,x);maxX=Math.max(maxX,x);
      minY=Math.min(minY,y);maxY=Math.max(maxY,y);
      const [nx,ny]=ring[(i+1)%ring.length];
      const delta=x*ny-nx*y;
      doubleArea+=delta;weightedX+=(x+nx)*delta;weightedY+=(y+ny)*delta;
    });
    const area=Math.abs(doubleArea)*.5;
    const candidate=Math.abs(doubleArea)>1e-8 ?
      [weightedX/(3*doubleArea),weightedY/(3*doubleArea)] :
      [(minX+maxX)*.5,(minY+maxY)*.5];
    if(insidePolygon(candidate,ring))return {ring,minX,maxX,minY,maxY,area,point:candidate};
    // Fallback interior: a bounding-box centroid may lie outside a concave territory.
    for(let step=0;step<120;step++){
      const u=step===0?.5:random(),v=step===0?.5:random();
      const point=[minX+(maxX-minX)*u,minY+(maxY-minY)*v];
      if(insidePolygon(point,ring))return {ring,minX,maxX,minY,maxY,area,point};
    }
    const fallback=ring[0];
    return {ring,minX,maxX,minY,maxY,area,point:[fallback[0],fallback[1]]};
  }
  function sector([lon,lat]){
    if(lon<-25)return lat>=0?0:1; // América do Norte/Central e do Sul
    if(lon<45)return lat>=32?2:3; // Europa e África
    if(lon<105)return lat>=0?4:6; // Ásia ocidental; ilhas do Índico com Oceania
    return lat>=0?5:6;            // Ásia oriental e Oceania
  }
  function makeNodes(){
    const nodes=[];
    landPolygons.forEach((ring,polyIndex)=>{
      if(!Array.isArray(ring)||ring.length<3)return;
      const geometry=polygonGeometry(ring);
      const base=[normalizeLongitude(geometry.point[0]),geometry.point[1]];
      nodes.push({position:base,sector:sector(base),polygonIndex:polyIndex,primary:true});
      // Um território extenso não deve ser representado por apenas um ponto.
      /* E007 — densidade ainda mundial, porém mais leve para evitar travamentos. */
      const extra=geometry.area>1100?2:geometry.area>500?1:0;
      const selected=[base];
      for(let i=0;i<extra;i++){
        let found=null;
        for(let tries=0;tries<90;tries++){
          const x=geometry.minX+random()*(geometry.maxX-geometry.minX);
          const y=geometry.minY+random()*(geometry.maxY-geometry.minY);
          const candidate=[normalizeLongitude(x),y];
          if(!insidePolygon([x,y],geometry.ring))continue;
          const farEnough=selected.every(other=>{
            const dx=Math.abs(other[0]-candidate[0]);
            return Math.hypot(Math.min(dx,360-dx)*Math.cos(y*DEG),other[1]-y)>5;
          });
          if(farEnough){found=candidate;break;}
        }
        if(found){nodes.push({position:found,sector:sector(found),polygonIndex:polyIndex,primary:false});selected.push(found);}
      }
    });
    // Fisher-Yates: distribuição espacial balanceada inclusive com stride mobile.
    for(let i=nodes.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[nodes[i],nodes[j]]=[nodes[j],nodes[i]];}
    return nodes;
  }
  const nodes=makeNodes();
  const positions=nodes.map(n=>get3(n.position));
  const angleDistance=(a,b)=>{
    const dot=positions[a][0]*positions[b][0]+positions[a][1]*positions[b][1]+positions[a][2]*positions[b][2];
    return Math.acos(Math.max(-1,Math.min(1,dot)))/DEG;
  };
  function makeRoutes(){
    const results=[],seen=new Set();
    const add=(a,b,main=false)=>{
      if(a===b)return false;
      const key=Math.min(a,b)+':'+Math.max(a,b);
      if(seen.has(key))return false;
      seen.add(key);results.push({a,b,main});return true;
    };
    for(let i=0;i<nodes.length;i++){
      const near=[];
      for(let j=0;j<nodes.length;j++){
        if(i===j)continue;
        const distance=angleDistance(i,j);
        if(distance>=1.5&&distance<55)near.push({j,distance});
      }
      near.sort((a,b)=>a.distance-b.distance);
      const choices=near.length?near:positions.map((_,j)=>({j,distance:i===j?999:angleDistance(i,j)})).sort((a,b)=>a.distance-b.distance).slice(0,8);
      if(!choices.length)continue;
      const pick=()=>choices[Math.floor(Math.pow(random(),1.55)*Math.min(8,choices.length))].j;
      add(i,pick());
      // Conexoes extras distribuídas por todos os continentes (deterministicas).
      if(i%2===0||nodes[i].polygonIndex%11===0){
        for(let attempt=0;attempt<5;attempt++)if(add(i,pick()))break;
      }
    }
    // Corredores inter-regionais ilustrativos; repartidos entre 7 setores.
    const groups=Array.from({length:7},(_,sectorIndex)=>nodes.map((n,i)=>n.sector===sectorIndex?i:-1).filter(i=>i>=0));
    for(let i=0;i<82;i++){
      const sourceSector=i%7,targetSector=(sourceSector+2+Math.floor(random()*4))%7;
      const fromGroup=groups[sourceSector],toGroup=groups[targetSector];
      if(!fromGroup.length||!toGroup.length)continue;
      for(let attempt=0;attempt<22;attempt++){
        const a=fromGroup[Math.floor(random()*fromGroup.length)],b=toGroup[Math.floor(random()*toGroup.length)];
        const distance=angleDistance(a,b);
        if(distance>=27&&distance<=143&&add(a,b,true))break;
      }
    }
    return results;
  }
  const allRoutes=makeRoutes();
  const records=allRoutes.map(({a,b,main})=>({
    main,from:a,to:b,vertices:Array.from({length:main?31:17},(_,i)=>
      spherical(nodes[a].position,nodes[b].position,i/(main?30:16)))
  }));
  const hubVertices=positions;
  /* Conversao 3D unica: evita milhares de chamadas trigonométricas por frame. */
  const landVertices=landPolygons.map(r=>r.map(get3));
  const gridVertices=[];
  for(let lat=-75;lat<=75;lat+=15)
    gridVertices.push(Array.from({length:181},(_,i)=>get3([-180+i*2,lat])));
  for(let lon=-180;lon<180;lon+=20)
    gridVertices.push(Array.from({length:91},(_,i)=>get3([lon,-90+i*2])));
  /* Sinais são exclusivamente pontos que percorrem suas rotas. */
  // E008: mantem TODAS as conexoes fixas, mas anima apenas uma selecao
  // espalhada pelo planeta. Cada ponto luminoso corresponde a uma rota real.
  const movingPoints=records.flatMap((route,routeIndex)=>{
    if(routeIndex%3!==0 && !(route.main&&routeIndex%2===0))return [];
    return [{routeIndex,speed:route.main?.000058:.000086,
      offset:(routeIndex*.287)%1,main:route.main}];
  });
  const THEME={
    dark:{water:'#07293f',water2:'#0c4461',land:'#226d82',coast:'#adeaf2',grid:'#68bad0',
      route:'#76edf7',routeMain:'#d0fff4',halo:'#1ab0e2',dot:'#e2ffff'},
    light:{water:'#aedce7',water2:'#d6eef5',land:'#6daebe',coast:'#2b728d',grid:'#43859d',
      route:'#1487a7',routeMain:'#0a728f',halo:'#41a8ca',dot:'#056f88'}
  };
  const palette=()=>THEME[document.documentElement.dataset.theme==='dark'?'dark':'light'];
  let host=null,header=null,baseCanvas=null,signalCanvas=null,baseCtx=null,signalCtx=null;
  let worker=null,workerEnabled=false,workerReady=false,workerBaseFrames=0;
  let workerInterval=33,workerRouteStride=1,workerAngle=-30*DEG,baseView=null;
  let reduced=false,slow=false,paused=false,disposed=false,raf=0,elapsed=0,angle=-30*DEG;
  let cosAngle=Math.cos(angle),sinAngle=Math.sin(angle);
  const tiltCos=Math.cos(.13),tiltSin=Math.sin(.13);
  let lastTick=0,lastBaseTick=0,lastSignalTick=0,baseFrames=0,signalFrames=0,resizeObserver=null;
  let systemPaused=false,interactionPaused=false,lastReadTheme='';
  let renderInterval=33,lastRafSnapshot=0,frameBudgetSum=0,frameBudgetCount=0;
  let framesAtCurrentQuality=0,qualityCheckTime=0,routeStride=1;
  const size={w:0,h:0,dpr:1,cx:0,cy:0,r:0};
  const signalSprites={};

  function projectionUpdate(){cosAngle=Math.cos(angle);sinAngle=Math.sin(angle);}
  function project(v){
    const X=v[0]*cosAngle+v[1]*sinAngle;
    const Y=-v[0]*sinAngle+v[1]*cosAngle;
    const Z=v[2],z=X*tiltCos+Z*tiltSin;
    return {x:size.cx+Y*size.r,y:size.cy-(Z*tiltCos-X*tiltSin)*size.r,z};
  }
  function routePosition(route,phase){
    const vertices=route.vertices;
    const position=Math.max(0,Math.min(1,phase))*(vertices.length-1);
    const index=Math.min(vertices.length-2,Math.floor(position)),alpha=position-index;
    const a=vertices[index],b=vertices[index+1];
    /* Interpolacao entre amostras das curvas: sem recalculo esferico a cada frame. */
    return project([
      a[0]+(b[0]-a[0])*alpha,
      a[1]+(b[1]-a[1])*alpha,
      a[2]+(b[2]-a[2])*alpha
    ]);
  }
  function clipSphere(context){
    context.beginPath();context.arc(size.cx,size.cy,size.r,0,TWO_PI);context.clip();
  }
  function resize(){
    if(!host||!signalCtx||(!baseCtx&&!workerEnabled))return;
    const rect=host.getBoundingClientRect();
    const w=Math.max(2,rect.width),h=Math.max(2,rect.height);
    const dpr=Math.min(window.devicePixelRatio||1,slow?1:1.2);
    size.w=w;size.h=h;size.dpr=dpr;
    size.cx=w*.5;size.cy=h*.49;size.r=Math.min(w*(w<720?.35:.265),h*.425,430);
    // Canvas recortados em torno do planeta: nenhum repaint transparente
    // em toda a tela. O terreno inclui o halo externo (1.26 raio).
    const fit=(canvas,ctx,padding,forWorker=false)=>{
      const span=size.r+padding;
      const left=Math.max(0,Math.floor(size.cx-span));
      const top=Math.max(0,Math.floor(size.cy-span));
      const right=Math.min(w,Math.ceil(size.cx+span));
      const bottom=Math.min(h,Math.ceil(size.cy+span));
      const pxW=Math.max(2,Math.round((right-left)*dpr));
      const pxH=Math.max(2,Math.round((bottom-top)*dpr));
      if(!forWorker){canvas.width=pxW;canvas.height=pxH;}
      canvas.style.left=left+'px';canvas.style.top=top+'px';
      canvas.style.width=(right-left)+'px';canvas.style.height=(bottom-top)+'px';
      if(ctx)ctx.setTransform(dpr,0,0,dpr,-left*dpr,-top*dpr);
      return {w,h,dpr,cx:size.cx,cy:size.cy,r:size.r,left,top,pxW,pxH};
    };
    baseView=fit(baseCanvas,baseCtx,size.r*.29+4,workerEnabled);
    fit(signalCanvas,signalCtx,20);
    if(workerEnabled&&workerReady)worker.postMessage({type:'resize',view:baseView});
    else if(baseCtx)drawBase(elapsed);
    drawSignals(elapsed);
    lastBaseTick=0;lastSignalTick=0;
  }
  function disc(p){
    const ctx=baseCtx,r=size.r;
    ctx.save();
    const halo=ctx.createRadialGradient(size.cx,size.cy,r*.72,size.cx,size.cy,r*1.25);
    halo.addColorStop(0,'rgba(60,201,241,0)');
    halo.addColorStop(.75,document.documentElement.dataset.theme==='dark'?'rgba(35,174,217,.15)':'rgba(10,115,162,.13)');
    halo.addColorStop(1,'rgba(25,145,196,0)');
    ctx.fillStyle=halo;ctx.beginPath();ctx.arc(size.cx,size.cy,r*1.26,0,TWO_PI);ctx.fill();
    const ocean=ctx.createRadialGradient(size.cx-r*.36,size.cy-r*.39,r*.06,size.cx,size.cy,r*1.14);
    ocean.addColorStop(0,p.water2);ocean.addColorStop(.62,p.water);ocean.addColorStop(1,'#031727');
    ctx.fillStyle=ocean;ctx.beginPath();ctx.arc(size.cx,size.cy,r,0,TWO_PI);ctx.fill();
    ctx.strokeStyle=document.documentElement.dataset.theme==='dark'?'rgba(127,231,246,.48)':'rgba(7,111,147,.39)';
    ctx.lineWidth=1.1;ctx.stroke();ctx.restore();
  }
  function layerLand(p){
    const ctx=baseCtx;
    ctx.save();clipSphere(ctx);
    ctx.fillStyle=p.land;ctx.strokeStyle=p.coast;
    ctx.lineWidth=slow?.55:.65;ctx.globalAlpha=.84;
    for(const ring of landVertices){
      if(ring.length<3)continue;
      const projected=ring.map(project);
      const visible=[];
      for(let i=0;i<projected.length;i++){
        const a=projected[i],b=projected[(i+1)%projected.length];
        if(a.z>=0)visible.push(a);
        if((a.z>=0)!==(b.z>=0)){
          let lo=0,hi=1,hit=a;
          const av=ring[i],bv=ring[(i+1)%ring.length];
          for(let k=0;k<9;k++){
            const t=(lo+hi)*.5;
            hit=project(normalized(av.map((v,j)=>v*(1-t)+bv[j]*t)));
            if((hit.z>=0)===(a.z>=0))lo=t;else hi=t;
          }
          visible.push(hit);
        }
      }
      if(visible.length<3)continue;
      ctx.beginPath();ctx.moveTo(visible[0].x,visible[0].y);
      for(let i=1;i<visible.length;i++)ctx.lineTo(visible[i].x,visible[i].y);
      ctx.closePath();ctx.fill();ctx.stroke();
    }
    ctx.restore();
  }
  function gridLines(p){
    const ctx=baseCtx;
    ctx.save();clipSphere(ctx);ctx.strokeStyle=p.grid;
    ctx.globalAlpha=.30;ctx.lineWidth=slow?.45:.58;
    for(const vertices of gridVertices){
      ctx.beginPath();let visible=false;
      for(const vertex of vertices){
        const q=project(vertex);
        if(q.z>.003){
          if(!visible)ctx.moveTo(q.x,q.y);else ctx.lineTo(q.x,q.y);
          visible=true;
        }else visible=false;
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  function routeLines(p){
    const ctx=baseCtx;
    ctx.save();clipSphere(ctx);ctx.lineCap='round';
    /* Amostragem distribuida por todas as regioes, mesmo em aparelhos lentos. */
    // Mantenha todos os trajetos (inclusive em perfis lentos). Ajuste só
    // a complexidade geométrica, nunca a cobertura mundial.
    const vertexStep=slow?2:routeStride;
    for(let ix=0;ix<records.length;ix++){
      const route=records[ix];
      ctx.beginPath();let visible=false;
      for(let vi=0;vi<route.vertices.length;vi+=vertexStep){
        const q=project(route.vertices[vi]);
        if(q.z>.012){
          if(!visible)ctx.moveTo(q.x,q.y);else ctx.lineTo(q.x,q.y);
          visible=true;
        }else visible=false;
      }
      ctx.lineWidth=route.main ? .92 : .54;
      ctx.strokeStyle=route.main?p.routeMain:p.route;
      ctx.globalAlpha=route.main ? .48 : .22;
      ctx.stroke();
      if(route.main&&!slow){ctx.lineWidth=2.2;ctx.globalAlpha=.024;ctx.stroke();}
    }
    ctx.restore();
  }
  function finishSphere(){
    const ctx=baseCtx,r=size.r;
    ctx.save();
    const shade=ctx.createLinearGradient(size.cx-r,size.cy-r*.5,size.cx+r,size.cy+r*.6);
    shade.addColorStop(0,'rgba(255,255,255,.14)');
    shade.addColorStop(.36,'rgba(255,255,255,0)');
    shade.addColorStop(1,'rgba(0,5,17,.55)');
    ctx.fillStyle=shade;ctx.beginPath();ctx.arc(size.cx,size.cy,r-.1,0,TWO_PI);ctx.fill();
    ctx.strokeStyle=document.documentElement.dataset.theme==='dark'?'rgba(123,233,253,.47)':'rgba(27,124,160,.28)';
    ctx.lineWidth=slow?1.4:2;ctx.beginPath();ctx.arc(size.cx,size.cy,r+1,0,TWO_PI);ctx.stroke();
    ctx.restore();
  }
  function makeSprite(theme){
    const dot=document.createElement('canvas');dot.width=40;dot.height=40;
    const context=dot.getContext('2d');
    const isDark=theme==='dark';
    const core=isDark?[234,255,255]:[4,103,133];
    const halo=isDark?[44,211,238]:[34,154,186];
    const rgba=(rgb,alpha)=>`rgba(${rgb.join(',')},${alpha})`;
    const gradient=context.createRadialGradient(20,20,.5,20,20,19);
    gradient.addColorStop(0,rgba(core,1));
    gradient.addColorStop(.14,rgba(core,.96));
    gradient.addColorStop(.29,rgba(halo,.78));
    gradient.addColorStop(.48,rgba(halo,.24));
    gradient.addColorStop(1,rgba(halo,0));
    context.fillStyle=gradient;context.beginPath();context.arc(20,20,19,0,TWO_PI);context.fill();
    return dot;
  }
  function drawHubs(p){
    const ctx=baseCtx;
    ctx.save();clipSphere(ctx);ctx.fillStyle=p.dot;
    ctx.globalAlpha=.70;
    for(let i=0;i<hubVertices.length;i++){
      if(slow&&i%2)continue;
      const q=project(hubVertices[i]);
      if(q.z<=.035)continue;
      ctx.beginPath();ctx.arc(q.x,q.y,1.1+q.z*.85,0,TWO_PI);ctx.fill();
    }
    ctx.restore();
  }
  function drawBase(t){
    if(!baseCtx||!size.w||disposed)return;
    const p=palette(),ctx=baseCtx;
    ctx.save();ctx.setTransform(1,0,0,1,0,0);
    ctx.clearRect(0,0,baseCanvas.width,baseCanvas.height);ctx.restore();
    disc(p);gridLines(p);layerLand(p);routeLines(p);finishSphere();drawHubs(p);
    baseFrames++;
  }
  function drawSignals(t){
    if(!signalCtx||!size.w||disposed)return;
    const ctx=signalCtx;
    ctx.save();ctx.setTransform(1,0,0,1,0,0);
    ctx.clearRect(0,0,signalCanvas.width,signalCanvas.height);
    ctx.restore();
    ctx.save();clipSphere(ctx);
    const theme=document.documentElement.dataset.theme==='dark'?'dark':'light';
    const sprite=signalSprites[theme]||(signalSprites[theme]=makeSprite(theme));
    if(!reduced){
      for(const point of movingPoints){
        const route=records[point.routeIndex],phase=(t*point.speed+point.offset)%1;
        const q=routePosition(route,phase);
        if(q.z<=.015)continue;
        const endpoints=Math.min(1,phase*16,(1-phase)*16);
        ctx.globalAlpha=(.43+q.z*.54)*Math.min(1,q.z*8)*endpoints;
        const radius=point.main?9.3:7.5;
        ctx.drawImage(sprite,q.x-radius,q.y-radius,2*radius,2*radius);
      }
    }
    ctx.restore();
    // Antes era reatribuido a cada frame, causando invalidacao de estilos.
    if(lastReadTheme!==theme){host.dataset.globeTheme=theme;lastReadTheme=theme;}
    signalFrames++;
  }
  // O angulo evolui em todos os quadros, sem saltos. A cartografia e
  // redesenhada frequentemente; o sinal tem camada independente.
  function tick(timestamp){
    raf=0;
    if(disposed||systemPaused||document.hidden)return;
    if(!lastTick)lastTick=timestamp;
    const dt=Math.min(50,Math.max(0,timestamp-lastTick));
    lastTick=timestamp;
    if(!reduced){
      elapsed+=dt;
      angle=(angle+dt*.000009)%TWO_PI;
      projectionUpdate();
    }
    // Qualidade adaptativa com histerese: em maquinas lentas desenhamos
    // menos vertices por linha (nao removemos conexoes do planeta).
    const dtSample=timestamp-lastRafSnapshot;
    if(lastRafSnapshot&&dtSample>0&&dtSample<160){
      frameBudgetSum+=dtSample;frameBudgetCount++;
    }
    lastRafSnapshot=timestamp;
    if(!qualityCheckTime)qualityCheckTime=timestamp;
    if(timestamp-qualityCheckTime>5000&&frameBudgetCount>55){
      const average=frameBudgetSum/frameBudgetCount;
      const nextStep=slow||average>27?2:1;
      if(nextStep!==routeStride)routeStride=nextStep;
      renderInterval=slow?(workerEnabled?50:95):average>28?46:average>20?40:33;
      qualityCheckTime=timestamp;frameBudgetSum=0;frameBudgetCount=0;
    }
    if(!workerEnabled&&(!lastBaseTick||timestamp-lastBaseTick>=renderInterval)){
      drawBase(elapsed);lastBaseTick=timestamp;
    }
    if(!lastSignalTick||timestamp-lastSignalTick>=(slow?33:24)){
      drawSignals(elapsed);lastSignalTick=timestamp;
    }
    raf=requestAnimationFrame(tick);
  }
  function reconcilePause(){
    const shouldPause=systemPaused||document.hidden;
    const changed=paused!==shouldPause;
    paused=shouldPause;
    if(shouldPause&&raf){cancelAnimationFrame(raf);raf=0;}
    if(workerEnabled&&workerReady&&changed)worker.postMessage({type:'pause',paused:shouldPause});
    if(!shouldPause&&!raf&&!reduced){
      lastTick=0;lastRafSnapshot=0;lastBaseTick=0;lastSignalTick=0;
      raf=requestAnimationFrame(tick);
    }else if(!shouldPause&&changed&&reduced){
      drawBase(elapsed);drawSignals(elapsed);
    }
  }
  function setPaused(value){systemPaused=Boolean(value);reconcilePause();}
  function init(){
    if(baseCanvas)return;
    host=document.getElementById('heavyTransportMap');
    header=document.querySelector('.header');
    if(!host||!header)return;
    reduced=Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    slow=Boolean(window.matchMedia?.('(pointer: coarse)').matches)||Number(navigator.hardwareConcurrency||8)<=4;
    baseCanvas=document.createElement('canvas');baseCanvas.className='facchini-local-globe facchini-local-globe--base';
    signalCanvas=document.createElement('canvas');signalCanvas.className='facchini-local-globe facchini-local-globe--signals';
    for(const element of [baseCanvas,signalCanvas])element.setAttribute('aria-hidden','true');
    host.replaceChildren(baseCanvas,signalCanvas);
    signalCtx=signalCanvas.getContext('2d',{alpha:true,desynchronized:true});
    if(!signalCtx){header.classList.add('heavy-transport-fallback');return;}
    const fallback=()=>{
      if(worker){try{worker.terminate();}catch(_){}worker=null;}
      workerEnabled=false;workerReady=false;
      slow=true;routeStride=2;renderInterval=95;
      // Depois do transferControlToOffscreen, o canvas antigo nao admite
      // getContext no main thread. Precisamos substitui-lo uma unica vez.
      const replacement=document.createElement('canvas');
      replacement.className='facchini-local-globe facchini-local-globe--base';
      replacement.setAttribute('aria-hidden','true');
      baseCanvas.replaceWith(replacement);baseCanvas=replacement;
      baseCtx=baseCanvas.getContext('2d',{alpha:true,desynchronized:true});
      if(!baseCtx){header.classList.add('heavy-transport-fallback');return;}
      resize();
      header.classList.add('heavy-transport-globe-ready');
      reconcilePause();
    };
    const supportsWorker=typeof Worker==='function'&&
      typeof OffscreenCanvas!=='undefined'&&
      typeof baseCanvas.transferControlToOffscreen==='function';
    if(supportsWorker){
      try{
        worker=new Worker('globe-worker.js');
        workerEnabled=true;
        worker.onmessage=e=>{
          const d=e.data||{};
          if(d.type==='ready'){
            workerReady=true;workerBaseFrames=d.frames;
            header.classList.add('heavy-transport-globe-ready');
            if(systemPaused||document.hidden)worker.postMessage({type:'pause',paused:true});
          }else if(d.type==='stats'){
            workerBaseFrames=d.frames;
            if(Number.isFinite(d.angle))workerAngle=d.angle;
            if(Number.isFinite(d.baseInterval))workerInterval=d.baseInterval;
            if(Number.isFinite(d.routeStride))workerRouteStride=d.routeStride;
          }else if(d.type==='error'){
            console.warn('[Globo] Worker interrompido:',d.message);
            fallback();
          }
        };
        worker.onerror=e=>{
          console.warn('[Globo] Worker indisponivel:',e.message||e);
          fallback();
        };
        const offscreen=baseCanvas.transferControlToOffscreen();
        resize();
        worker.postMessage({
          type:'init',canvas:offscreen,view:baseView,
          land:landVertices,grid:gridVertices,routes:records,hubs:hubVertices,
          theme:document.documentElement.dataset.theme==='dark'?'dark':'light',
          slow,reduced
        },[offscreen]);
      }catch(error){
        console.warn('[Globo] Recurso grafico alternativo:',error);
        fallback();
      }
    }else{
      // Compatibilidade: sem OffscreenCanvas, reduzir a carga no main thread.
      slow=true;routeStride=2;renderInterval=95;
      baseCtx=baseCanvas.getContext('2d',{alpha:true,desynchronized:true});
      if(!baseCtx){header.classList.add('heavy-transport-fallback');return;}
      resize();
      requestAnimationFrame(()=>header.classList.add('heavy-transport-globe-ready'));
    }
    if(typeof ResizeObserver==='function'){
      resizeObserver=new ResizeObserver(resize);resizeObserver.observe(host);
    }else window.addEventListener('resize',resize);
    document.addEventListener('visibilitychange',reconcilePause);
    const themeObserver=new MutationObserver(()=>{
      lastBaseTick=0;lastSignalTick=0;
      if(workerEnabled&&worker)worker.postMessage({type:'theme',theme:document.documentElement.dataset.theme});
      else if(reduced)drawBase(elapsed);
      if(reduced)drawSignals(elapsed);
    });
    themeObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    window.__setHeavyTransportMotionPaused=setPaused;
    window.__facchiniGlobeStats=()=>({
      renderedFrames:signalFrames,baseFrames:workerEnabled?workerBaseFrames:baseFrames,
      renderer:workerEnabled?(workerReady?'offscreen-worker':'worker-initializing'):'canvas-fallback',
      movingPoints:movingPoints.length,
      connections:records.length,hubs:hubVertices.length,landPolygons:landPolygons.length,
      profile:{slow,reduced,dpr:size.dpr,renderInterval:workerEnabled?workerInterval:renderInterval,routeStride:workerEnabled?workerRouteStride:routeStride},
      rotationRadians:workerEnabled?workerAngle:angle,
      regionalConnections:allRoutes.filter(x=>!x.main).length,globalConnections:allRoutes.filter(x=>x.main).length,
      sectorCoverage:Array.from({length:7},(_,i)=>nodes.filter(n=>n.sector===i).length),
      theme:host.dataset.globeTheme,paused
    });
    setPaused(Boolean(document.querySelector('.modal.show')));
  }
  window.FacchiniGlobe={init,pause:setPaused,refresh:()=>{
    if(workerEnabled&&worker)worker.postMessage({type:'theme',theme:document.documentElement.dataset.theme});
    else drawBase(elapsed);
    drawSignals(elapsed);
  }};
})();
