/* Stillframe — a continuous route from the print workshop to the Lightwell Observatory. */
(() => {
  'use strict';
  const TAU=Math.PI*2;
  const title='The Lightwell Observatory';
  // Survey coordinates use the same metre grid as the walkable stonework, with north along -Z.
  const west=x=>-19.70-x;
  const observatoryRingZ=-37.32;
  const westernFloors=new Set(['passage','galleryStair','gallery','galleryWing','buttonCourt','buttonAlcove','courtShoulder','threshold','eastJamb','westJamb','observatoryStair','rotunda','specimenStand','plate']);
  const floorSpecs={
    arrival:[-.25,9.85,12.50,4.50],workshop:[-9.88,9.85,6.76,4.50],abutment:[0,4.60,5.80,6.00],
    landing:[-1.44,-8.40,18.28,4.00],court:[-10.465,-12.09,.23,3.38],vista:[-16.065,-11.28,10.97,5.00],
    vistaApron:[-16.065,-7.59,10.97,2.38],
    causeway:[-12.05,-16.34,3.40,5.12],passage:[-6.35,-20.12,6.0,2.44],galleryStair:[-1.45,-19.85,3.80,2.90,'stairs'],
    gallery:[6.44,-19.55,11.98,3.94],galleryWing:[9.33,-22.73,6.20,2.42],
    buttonCourt:[10.34,-25.05,4.18,2.22],buttonAlcove:[14.26,-22.78,3.66,4.52],courtShoulder:[12.79,-25.60,.72,1.12],
    threshold:[10.70,-26.72,4.52,1.12],eastJamb:[8.905,-27.83,.93,1.10],westJamb:[12.495,-27.83,.93,1.10],
    observatoryStair:[10.70,-30.43,2.66,6.30,'stairs'],rotunda:[10.70,-37.58,8.84,8.00],
    specimenStand:[27.35,-22.88,7.40,8.70],plate:[14.0,-22.88,2.76,2.86,'plate'],
    slab:[-11.50,-2.40,1.84,12.58,'slab'],lintelFoot:[-15.66,-7.70,6.48,1.12,'slab']
  };
  const fieldPoints={
    arrival:['Arrival terrace',0,8.4],slabExposure:['Lintel sight',-11.5,7.8],slab:['Suspended lintel',-11.5,-2.4],
    spanExposure:['Span sight',0,7.8],bridge:['Broken span',0,-2.4],landscapeExposure:['Landscape sight',-12.05,-11],
    landscape:['Distant arch',-36.4,-11],screen:['Causeway screen',-12.05,-17.6],cubeExposure:['Counterweight sight',west(14.65),-22.88],
    specimen:['Counterweight',west(floorSpecs.specimenStand[0]),floorSpecs.specimenStand[1]],plate:['Floor button',west(14.0),-22.88],gate:['Stair shutter',west(10.7),-26],observatory:['Lightwell dome',west(10.70),observatoryRingZ]
  };
  window.lightwellPlan={
    floors:Object.entries(floorSpecs).map(([id,[x,z,width,depth,kind='terrace']])=>({id,x:westernFloors.has(id)?west(x):x,z,width,depth,kind})),
    landmarks:Object.entries(fieldPoints).map(([id,[name,x,z]])=>({id,name,x,z})),
    route:[[0,8.4],[-11.5,8.4],[-11.5,7.8],[-11.5,8.4],[0,8.4],[0,7.8],[0,-7.7],[-12.05,-7.7],
      [-12.05,-11],[-12.05,-19.85],[west(2.65),-19.85],[-27.15,-20.35],[-28.2,-22.4],[west(14.65),-22.88],[west(14),-22],[west(10.7),-24.85],[west(10.7),-26],[west(10.7),observatoryRingZ]],
    north:[0,-1]
  };
  function randomSource(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}

  function plasterGrain(random){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=384;
    const c=canvas.getContext('2d'),image=c.createImageData(384,384);
    const field=n=>Float32Array.from({length:n*n},random);
    const fields=[[6,field(6),25],[24,field(24),14],[64,field(64),10]];
    for(let y=0;y<384;y++)for(let x=0;x<384;x++){
      let value=181+random()*26;
      for(const [n,table,strength] of fields){
        const fx=x*n/384,fy=y*n/384,a=Math.floor(fx),b=Math.floor(fy),u=fx-a,v=fy-b;
        const v00=table[b*n+a],v10=table[b*n+(a+1)%n],v01=table[((b+1)%n)*n+a],v11=table[((b+1)%n)*n+(a+1)%n];
        value+=strength*((v00*(1-u)+v10*u)*(1-v)+(v01*(1-u)+v11*u)*v);
      }
      const i=(y*384+x)*4;image.data[i]=value+2;image.data[i+1]=value+1;image.data[i+2]=value;image.data[i+3]=255;
    }
    c.putImageData(image,0,0);
    for(let i=0;i<1650;i++){
      const x=random()*384,y=random()*384,length=.7+random()*9;
      c.strokeStyle=i%4?'rgba(61,52,68,.10)':'rgba(255,255,242,.47)';
      c.lineWidth=.31+random()*.77;c.beginPath();c.moveTo(x,y);c.lineTo(x+length,y-(.1+random())*1.05);c.stroke();
    }
    for(let i=0;i<58;i++){
      const x=random()*384,y=random()*384;
      c.fillStyle='rgba(104,91,89,.15)';c.fillRect(x,y,1.2+random()*1.7,.6+random()*1.2);
    }
    const t=new THREE.CanvasTexture(canvas);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;return t;
  }

  function painted(color,grain,pattern='stucco'){
    const material=new THREE.MeshStandardMaterial({color,map:grain,roughness:.92,metalness:0});
    material.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 vfPosition;varying vec3 vfNormal;\n'+shader.vertexShader.replace('#include <project_vertex>',[
        '#include <project_vertex>','vec4 vp=vec4(transformed,1.);vec3 vn=objectNormal;',
        '#ifdef USE_INSTANCING','vp=instanceMatrix*vp;vn=mat3(instanceMatrix)*vn;','#endif',
        'vfPosition=(modelMatrix*vp).xyz;vfNormal=normalize(mat3(modelMatrix)*vn);',
        '#ifdef PHOTO_MATERIAL_SPACE',
        'vec4 donorPosition=photoMaterialSpace*vec4(vfPosition,1.);',
        'vfNormal=normalize((photoMaterialPlane*vec4(vfNormal,-dot(vfNormal,vfPosition))).xyz);',
        'vfPosition=donorPosition.xyz/donorPosition.w;','#endif'
      ].join('\n'));
      shader.fragmentShader='varying vec3 vfPosition;varying vec3 vfNormal;\n'+shader.fragmentShader.replace('#include <map_fragment>',[
        'vec3 n=abs(normalize(vfNormal));vec2 st=n.y>.63?vfPosition.xz:(n.z>n.x?vfPosition.xy:vfPosition.zy);',
        'float dry=texture2D(map,st*.41).r;float brush=texture2D(map,st*vec2(.28,1.25)+vec2(.17,.42)).r;',
        'float pigment=clamp((dry-.69)*3.4,0.,1.);float wash=clamp((brush-.70)*4.,0.,1.);',
        'diffuseColor.rgb*=mix(vec3(.73,.75,.84),vec3(1.13,1.10,1.035),.62*pigment+.38*wash);',
        'vec2 outline=min(vMapUv,1.-vMapUv)/max(fwidth(vMapUv),vec2(.0001));',
        'float ink=1.-smoothstep(.12,1.37,min(outline.x,outline.y));',
        'diffuseColor.rgb*=1.-.20*ink*(.48+.52*wash);',
        (pattern==='paving'||pattern==='lintel')?[
          'float grit=texture2D(map,st*2.34+vec2(.227,.36)).r;',
          'float pores=smoothstep(.655,.701,grit);float mica=smoothstep(.827,.87,grit);',
          'diffuseColor.rgb*=.86+.14*pores+.07*mica;',
          'float bed=texture2D(map,st*vec2(.18,.70)+vec2(.31,.03)).r;',
          'diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.83,.87,.92),.36*smoothstep(.75,.83,bed));'
        ].join('\n'):'',
        pattern==='paving'?[
          'vec2 flagSize=vec2(1.42,1.02),cell=st/flagSize;cell.x+=.46*mod(floor(cell.y),2.);',
          'vec2 local=fract(cell)*flagSize,edgeDist=min(local,flagSize-local);float joint=min(edgeDist.x,edgeDist.y);',
          'float aa=max(max(fwidth(st.x),fwidth(st.y)),.0006);float fade=1.-smoothstep(.06,.23,aa);',
          'float tint=fract(sin(dot(mod(floor(cell),99.),vec2(12.27,79.6)))*4437.3);',
          'float mortar=1.-smoothstep(.0015-aa*.35,.007+aa*.65,joint);',
          'float bevel=1.-smoothstep(.002,.012+aa*.65,abs(min(local.x,local.y)-.012));',
          'diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.91,.93,.95),vec3(1.07,1.045,1.012),tint)*(1.-.43*mortar+.075*bevel),fade);',
          'float greenEdge=smoothstep(4.02,5.56,abs(vfPosition.x)+.19*sin(st.y*2.5)+.22*sin(st.y*.7));',
          'float fleck=smoothstep(.48,.75,pigment*.63+wash*.37+.15*sin(st.x*1.8+st.y*1.3));',
          'diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.61,.75,.56),greenEdge*fleck*.72*step(.7,vfNormal.y));',
          'vec2 under=vfPosition.xz;vec2 q=(under-vec2(-11.39,10.42))*vec2(.78,1.39);float contact=1.-smoothstep(.16,1.35,dot(q,q));',
          'q=(under-vec2(-22.53,-18.22))*vec2(.66,1.47);contact=max(contact,1.-smoothstep(.13,1.39,dot(q,q)));',
          'q=(under-vec2(6.43,-8.44))*vec2(1.18,1.50);contact=max(contact,1.-smoothstep(.05,1.24,dot(q,q)));',
          'q=(under-vec2(-11.25,-20.42))*vec2(1.68,2.07);contact=max(contact,1.-smoothstep(.06,1.24,dot(q,q)));',
          'diffuseColor.rgb*=mix(vec3(1.),vec3(.66,.68,.73),contact*(.73+.20*wash)*step(.70,vfNormal.y));',
          // The survey monuments belong to the cuttable top surface; a print never separates the inset from the stone.
          'if(vfNormal.y>.72 && abs(vfPosition.y)<.025){',
          'bool westStation=under.y<0.;',
          `vec2 survey=under-(westStation?vec2(${fieldPoints.landscapeExposure[1]},${fieldPoints.landscapeExposure[2]}.):vec2(under.x<-5.75?${fieldPoints.slabExposure[1]}:0.,${fieldPoints.spanExposure[2]}));`,
          'if(westStation)survey=survey.yx;float r=length(survey);',
          'if(r<.19){float pen=max(.0009,aa*.70);float seal=1.-smoothstep(.159-pen,.161+pen,r);',
          'float rim=1.-smoothstep(.002,.005+pen,abs(r-.143));',
          'float lens=1.-smoothstep(.003,.007+pen,abs(r-.061));',
          'float bearing=(1.-smoothstep(.004,.009+pen,abs(survey.x)))*smoothstep(.076,.095,-survey.y);',
          'vec3 field=vec3(.275,.249,.207)*(.90+.17*pigment),metal=vec3(.73,.58,.33)*(.86+.16*wash);',
          'diffuseColor.rgb=mix(diffuseColor.rgb,mix(field,metal,max(max(rim,lens),bearing)),seal*.86);}}'
        ].join('\n'):'',
        pattern==='lintel'?[
          'vec2 slab=vfPosition.xz-vec2(-11.50,-8.69);float course=slab.y/1.79714;',
          'float joint=abs(fract(course+.5)-.5)*1.79714;float aa=max(fwidth(slab.y),.0005);',
          'float fade=1.-smoothstep(.055,.24,aa);float seam=1.-smoothstep(.001-aa*.35,.006+aa*.6,joint);',
          'float tone=.95+.075*fract(floor(course)*.618034+.23);',
          'diffuseColor.rgb*=mix(1.,tone*(1.-.34*seam),fade);',
          'if(vfNormal.y>.7){',
          'vec2 key=vec2(abs(abs(slab.x)-.59),abs(fract(course*.5+.5)-.5)*3.59428);',
          'float width=.014+.018*smoothstep(.025,.08,key.y);float border=max(key.x-width,key.y-.082);',
          'float flush=(1.-smoothstep(-.002,max(fwidth(border),.002),border))*step(.16,slab.y)*step(slab.y,12.40);',
          'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.26,.19),flush*.74*fade);}'
        ].join('\n'):'',
        pattern==='archstone'?[
          'if(vfNormal.z>.75){vec2 p=vfPosition.xy-vec2(-12.05,1.48);float aa=max(max(fwidth(p.x),fwidth(p.y)),.001);',
          'float rad=p.y>0.?length(p):abs(p.x);float belt=1.-smoothstep(1.665-aa,1.665+aa,rad);',
          'float a=atan(p.y,p.x);float arcJoint=abs(fract(a*(11./3.141593)+.5)-.5)*rad*.28560;',
          'float jambJoint=abs(fract(p.y/.49+.5)-.5)*.49;float voussoir=p.y>0.?min(arcJoint,p.y):jambJoint;',
          'vec2 tile=(vfPosition.xy+vec2(.31,.28))/vec2(1.26,.59);tile.x+=.5*mod(floor(tile.y),2.);',
          'vec2 cell=min(fract(tile),1.-fract(tile))*vec2(1.26,.59);float joint=min(mix(min(cell.x,cell.y),voussoir,belt),abs(rad-1.665));',
          'float key=step(1.425,a)*step(a,1.715)*step(0.,p.y);',
          'diffuseColor.rgb*=mix(vec3(.98,.97,.955),vec3(1.09,1.045,.99)+.072*key,belt);',
          'diffuseColor.rgb*=1.-.32*(1.-smoothstep(.002-aa*.28,.010+aa*.65,joint));}'
        ].join('\n'):'',
        pattern==='wall'?[
          'vec2 tile=vfPosition.xy/vec2(.94,.46);tile.x+=.5*mod(floor(tile.y),2.);',
          'vec2 ed=min(fract(tile),1.-fract(tile))*vec2(.94,.46);float grout=min(ed.x,ed.y);',
          'diffuseColor.rgb*=.94+.088*fract(sin(dot(floor(tile),vec2(11.47,35.12)))*4137.32)-.20*(1.-smoothstep(.002,.010+fwidth(grout),grout));',
          'if(vfNormal.z>.8){vec2 p=vfPosition.xy-vec2(-12.05,1.56);float radius=length(p);',
          'float aa=max(fwidth(p.x),fwidth(p.y));float sky=1.-smoothstep(.545-aa,.549+aa,radius);',
          'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.145,.212,.241)*(.84+.28*pigment),sky*.9);',
          'float ring=abs(radius-.545);vec2 e=mat2(.916,.40,-.40,.916)*p;',
          'float orbit=abs(length(e*vec2(1.,2.62))-.433)*.52;',
          'float meridian=max(abs(p.x)-.006,abs(p.y)-.431);',
          'float star=abs(p.x)*.82+abs(p.y)*.25;float ray=abs(p.x)*.29+abs(p.y)*.92;',
          'float core=(1.-smoothstep(.034,.039+aa,min(star,ray)))*step(radius,.19);',
          'float line=1.-smoothstep(.006,.012+aa,min(ring,orbit));line=max(line,1.-smoothstep(.0,aa+.004,meridian));',
          'float ticks=(1.-smoothstep(.015,.029+aa,abs(sin(atan(p.y,p.x)*12.))))*smoothstep(.466,.475,radius)*(1.-smoothstep(.505,.516,radius));',
          'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.91,.70,.38),max(max(line,ticks),core)*(.72+.22*pigment));}'
        ].join('\n'):'',
        'float down=smoothstep(.0,1.,-vfNormal.y);diffuseColor.rgb*=mix(vec3(1.),vec3(.60,.65,.89),down);'
      ].join('\n'));
    };
    material.customProgramCacheKey=()=>'paper-surface-'+pattern;return material;
  }

  // A seamless three-dimensional noise field is shared by the atmosphere and the individual cloud volumes.
  // Slice gutters keep interpolation continuous on WebGL implementations without sampler3D.
  let volumePixels;
  const volumeSize=32,tileSize=34,atlasWidth=272,atlasHeight=136;
  function cloudField(){
    if(!volumePixels){
      const data=new Uint8Array(atlasWidth*atlasHeight*4),rng=randomSource(51893);
      const grids=[5,12,23].map(size=>({size,values:Float32Array.from({length:size**3},rng)}));
      function noise(grid,x,y,z){
        const n=grid.size,g=grid.values,xx=x*n/volumeSize,yy=y*n/volumeSize,zz=z*n/volumeSize;
        const a=Math.floor(xx),b=Math.floor(yy),c=Math.floor(zz);
        const s=v=>v*v*(3-2*v),u=s(xx-a),v=s(yy-b),w=s(zz-c),mix=(l,r,t)=>l+(r-l)*t;
        const x0=a%n,x1=(a+1)%n,y0=b%n,y1=(b+1)%n,z0=c%n,z1=(c+1)%n;
        const row=(iy,iz)=>mix(g[x0+n*(iy+n*iz)],g[x1+n*(iy+n*iz)],u);
        return mix(mix(row(y0,z0),row(y1,z0),v),mix(row(y0,z1),row(y1,z1),v),w);
      }
      for(let z=0;z<volumeSize;z++)for(let iy=0;iy<tileSize;iy++)for(let ix=0;ix<tileSize;ix++){
        const x=(ix+volumeSize-1)%volumeSize,y=(iy+volumeSize-1)%volumeSize;
        const a=noise(grids[0],x,y,z),b=noise(grids[1],x,y,z),c=noise(grids[2],x,y,z);
        const dst=((Math.floor(z/8)*tileSize+iy)*atlasWidth+(z%8)*tileSize+ix)*4;
        data[dst]=255*(a*.59+b*.29+c*.12);data[dst+1]=255*(b*.70+c*.30);data[dst+2]=255*a;data[dst+3]=255;
      }
      volumePixels=data;
    }
    const t=new THREE.DataTexture(volumePixels,atlasWidth,atlasHeight,THREE.RGBAFormat);
    t.magFilter=t.minFilter=THREE.LinearFilter;t.generateMipmaps=false;t.needsUpdate=true;return t;
  }
  const noiseShader=[
    'uniform sampler2D volume;uniform float moment;',
    'vec3 noise3(vec3 p){vec3 q=fract(p)*32.;float za=floor(q.z),zb=mod(za+1.,32.);',
    'vec2 a=vec2(mod(za,8.),floor(za/8.))*34.;vec2 b=vec2(mod(zb,8.),floor(zb/8.))*34.;',
    'return mix(texture2D(volume,(a+q.xy+1.5)/vec2(272.,136.)).rgb,texture2D(volume,(b+q.xy+1.5)/vec2(272.,136.)).rgb,fract(q.z));}'
  ].join('\n');
  // One directional sky pass. Two samples of the small periodic volume replace the per-cloud raymarch.
  function buildAtmosphere(root,resources){
    const T=THREE,volume=cloudField(),time={value:0};resources.push(volume);
    const skyMaterial=new T.ShaderMaterial({
      side:T.BackSide,depthWrite:false,fog:false,toneMapped:false,uniforms:{volume:{value:volume},moment:time},
      vertexShader:'varying vec3 toSky;void main(){toSky=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}',
      fragmentShader:[noiseShader,'varying vec3 toSky;','void main(){vec3 d=normalize(toSky);float h=d.y;float t=moment*.00047;',
        'vec3 sun=normalize(vec3(-.68,.66,.38));float f=max(0.,dot(d,sun));',
        'vec3 horizon=mix(vec3(.69,.74,.98),vec3(1.,.91,.66),.57-.29*d.x+.09*d.z);',
        'vec3 lower=mix(vec3(.48,.43,.71),horizon,smoothstep(-.94,.015,h));',
        'vec3 color=mix(lower,vec3(.26,.42,.76),smoothstep(-.05,.82,h));',
        'vec3 n=noise3(d*vec3(.82,1.84,.85)+vec3(.08+t,.28,.49));',
        'vec3 q=noise3(d*vec3(1.91,5.8,2.1)+vec3(-t*.5,.13,.65)+n*.17);',
        'float ink=n.r*.67+q.r*.33;float upper=smoothstep(-.035,.17,h)*(.38+.62*(1.-smoothstep(.73,1.,h)));',
        'color=mix(color,vec3(1.,.96,.83),upper*smoothstep(.48,.67,ink)*(.32+.24*q.b));',
        'color=mix(color,vec3(.87,.80,.96),(1.-smoothstep(-.71,-.04,h))*smoothstep(.43,.65,ink)*.55);',
        'float seam=exp(-pow((h+.14+(n.r-.5)*.22)*10.,2.));color=mix(color,vec3(.985,.85,.79),seam*(.10+.14*q.g));',
        'color+=vec3(.31,.23,.14)*pow(f,15.)+vec3(.40,.31,.22)*pow(f,140.);gl_FragColor=vec4(color,1.);',
        '#include <colorspace_fragment>','}'].join('\n')
    });
    const sky=new T.Mesh(new T.SphereGeometry(1,22,13),skyMaterial);
    sky.name='Open painted sky';sky.userData.noPhoto=true;sky.layers.enable(27);sky.renderOrder=-100;sky.frustumCulled=false;root.add(sky);
    return seconds=>{time.value=seconds;};
  }

  function normalizePlanarUV(g){
    g.computeBoundingBox();const min=g.boundingBox.min,delta=g.boundingBox.getSize(new THREE.Vector3()),{position,normal,uv}=g.attributes;
    for(let i=0;i<position.count;i++){
      const x=(position.getX(i)-min.x)/(delta.x||1),y=(position.getY(i)-min.y)/(delta.y||1),z=(position.getZ(i)-min.z)/(delta.z||1);
      const nx=Math.abs(normal.getX(i)),ny=Math.abs(normal.getY(i)),nz=Math.abs(normal.getZ(i));
      if(ny>nx&&ny>nz)uv.setXY(i,x,z);else if(nx>nz)uv.setXY(i,z,y);else uv.setXY(i,x,y);
    }
    return g;
  }

  function buildGarden(scene){
    const T=THREE,random=randomSource(18462);
    const V=(x,y,z)=>new T.Vector3(x,y,z),root=new T.Group();root.name='The Lightwell Observatory';scene.add(root);
    const solids=[],batches=new Map(),cache=new Map(),disposables=[],grain=plasterGrain(random);disposables.push(grain);
    scene.background=new T.Color(0xe8dfeb);scene.environment=null;scene.fog=new T.FogExp2(0xdad2e8,.0131);
    const mat={
      floor:painted(0xeee5d5,grain,'paving'),chalk:painted(0xf6ebd8,grain),limestone:painted(0xd9c5ac,grain),
      shade:painted(0x939ab7,grain),basalt:painted(0x626f93,grain),sand:painted(0xd3b38b,grain),
      clay:painted(0xc6896e,grain),blue:painted(0x6b8297,grain),umber:painted(0x786360,grain),sage:painted(0x79a093,grain),
      sample:painted(0xdac599,grain,'lintel'),wall:painted(0xc99d86,grain,'wall'),archStone:painted(0xd9c5ac,grain,'archstone'),
      gold:new T.MeshStandardMaterial({color:0xd6ae62,roughness:.54,metalness:.23}),
      iron:new T.MeshStandardMaterial({color:0x524b55,roughness:.79,metalness:.08}),
      light:new T.MeshBasicMaterial({color:0xffde8b})
    };
    const gardenGold=painted(0xe8c87c,grain),gardenLilac=painted(0xaba0bf,grain);
    const botanical=(color)=>new T.MeshStandardMaterial({color,side:T.DoubleSide,roughness:.96,metalness:0,flatShading:true,emissive:color,emissiveIntensity:.115});
    const green=[botanical(0x506f63),botanical(0x729269),botanical(0x90a969),botanical(0xb1b67c)];
    const grasses=[botanical(0x788359),botanical(0x989b67),botanical(0xbaac75)];
    const barkCanvas=document.createElement('canvas');barkCanvas.width=128;barkCanvas.height=256;
    const barkBrush=barkCanvas.getContext('2d'),woodNoise=randomSource(18305);
    barkBrush.fillStyle='#e9e7df';barkBrush.fillRect(0,0,128,256);
    for(let i=0;i<200;i++){
      const x=woodNoise()*128,y=woodNoise()*256,len=10+woodNoise()*108;
      barkBrush.strokeStyle=i%3?'rgba(64,62,62,.25)':'rgba(255,251,232,.60)';barkBrush.lineWidth=.48+woodNoise()*2.1;
      barkBrush.beginPath();barkBrush.moveTo(x,y);barkBrush.bezierCurveTo(x+3,y+len*.20,x-4,y+len*.54,x+1,y+len);barkBrush.stroke();
    }
    const barkMap=new T.CanvasTexture(barkCanvas);barkMap.colorSpace=T.SRGBColorSpace;barkMap.wrapS=T.RepeatWrapping;barkMap.anisotropy=4;disposables.push(barkMap);
    const bark=new T.MeshStandardMaterial({color:0x938b7e,map:barkMap,vertexColors:true,roughness:.97});
    const updateSky=buildAtmosphere(root,disposables);
    const hemisphere=new T.HemisphereLight(0xe1ddff,0xb2989d,1.16);
    const sun=new T.DirectionalLight(0xffe4a8,2.96);sun.position.set(-32,24,2);sun.target.position.set(-12,1,-17);
    const skyBounce=new T.DirectionalLight(0xd4c7ff,.55);skyBounce.position.set(13,10,-39);skyBounce.target=sun.target;
    const shadowPixels=window.innerWidth<600?1536:2048;
    sun.castShadow=true;sun.shadow.mapSize.set(shadowPixels,shadowPixels);Object.assign(sun.shadow.camera,{left:-32,right:32,top:28,bottom:-28,near:.1,far:80});sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias=-.00034;sun.shadow.normalBias=.013;root.add(hemisphere,sun,skyBounce,sun.target);
    let westernWing=false;
    const builtX=x=>westernWing?west(x):x;
    const temp=new T.Object3D(),cube=new T.BoxGeometry(1,1,1),up=V(0,1,0),rodGeo=new T.CylinderGeometry(1,1,1,9);
    const stored=(key,build)=>{if(!cache.has(key))cache.set(key,build());return cache.get(key);};
    function batch(g,m,matrix,noCollision){
      const key=g.uuid+m.uuid+(noCollision?'d':'s');if(!batches.has(key))batches.set(key,{g,m,noCollision,matrices:[]});
      batches.get(key).matrices.push(matrix.clone());
    }
    function place(g,m,x,y,z,sx=1,sy=1,sz=1,ry=0,rz=0,rx=0,noCollision=false){
      temp.position.set(builtX(x),y,z);temp.scale.set(sx,sy,sz);temp.rotation.set(rx,westernWing?-ry:ry,westernWing?-rz:rz,'YXZ');temp.updateMatrix();batch(g,m,temp.matrix,noCollision);
    }
    function box(x,y,z,w,h,d,m=mat.chalk,ry=0,rz=0){place(cube,m,x,y,z,w,h,d,ry,rz);}
    function solid(x,y,z,w,h,d,material,flags={}){
      const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),material);mesh.position.set(builtX(x),y,z);mesh.castShadow=mesh.receiveShadow=true;
      Object.assign(mesh.userData,flags);root.add(mesh);solids.push(mesh);return mesh;
    }
    function stick(a,b,r,m,decor=false,section=rodGeo){
      const axis=V(builtX(b[0])-builtX(a[0]),b[1]-a[1],b[2]-a[2]),len=axis.length();if(len<.0001)return;
      temp.position.set(builtX((a[0]+b[0])/2),(a[1]+b[1])/2,(a[2]+b[2])/2);temp.scale.set(r,len,r);temp.quaternion.setFromUnitVectors(up,axis.normalize());temp.updateMatrix();batch(section,m,temp.matrix,decor);
    }
    function roof(x,y,z,w,d,depth=.24,material=mat.chalk,walkable=true){
      if(walkable)return solid(x,y-depth/2,z,w,depth,d,material);
      box(x,y-depth/2,z,w,depth,d,material);
    }
    // Narrow piers set back from the fracture let the player see right through the missing span.
    function foundation(x,y,z,w,d,thickness=.25,details=true){
      const deck=roof(x,y,z,w,d,thickness,mat.floor);
      if(!details)return deck;
      box(x,y-thickness-.052,z-.015,w-.14,.104,d-.15,mat.shade);
      const lower=.76+Math.min(d,w)*.12;
      box(x+w*.08,y-thickness-lower*.5-.10,z-d*.13,w*.68,lower,d*.54,mat.limestone);
      box(x-w*.17,y-thickness-lower*.78,z-d*.12,w*.16,lower*1.44,d*.36,mat.shade);
      return deck;
    }
    function terrace(id,y,depth,details=true){
      const [x,z,w,d]=floorSpecs[id];return foundation(x,y,z,w,d,depth,details);
    }
    // A closed extrusion provides the tread, riser and underside surfaces in one photographic object.
    function stairFlight(start,y,z,width,depth,count,heading){
      const profile=new T.Shape(),run=depth/count,rise=.20;
      profile.moveTo(0,y-.32);profile.lineTo(0,y+rise);
      for(let i=0;i<count;i++){
        profile.lineTo((i+1)*run,y+(i+1)*rise);
        if(i<count-1)profile.lineTo((i+1)*run,y+(i+2)*rise);
      }
      profile.lineTo(depth,y+count*rise-.32);profile.closePath();
      const g=new T.ExtrudeGeometry(profile,{depth:width,bevelEnabled:false});
      g.translate(0,0,-width/2);g.rotateY(heading);normalizePlanarUV(g);
      const mesh=new T.Mesh(g,mat.chalk);mesh.position.set(start,0,z);mesh.castShadow=mesh.receiveShadow=true;
      root.add(mesh);solids.push(mesh);
    }
    function arch(x,y,z,w,h,r,spring,d,rot=0,body=mat.chalk,trim=mat.limestone){
      const ca=Math.cos(rot),sa=Math.sin(rot),loc=(xx,yy,zz)=>[x+ca*xx+sa*zz,y+yy,z-sa*xx+ca*zz];
      const g=stored('arch'+[w,h,r,spring,d],()=>{
        const s=new T.Shape();s.moveTo(-w*.5,0);s.lineTo(-w*.5,h);s.lineTo(w*.5,h);s.lineTo(w*.5,0);
        s.lineTo(r,0);s.lineTo(r,spring);s.absarc(0,spring,r,0,Math.PI,false);s.lineTo(-r,0);s.closePath();
        const extrude=new T.ExtrudeGeometry(s,{depth:d,bevelEnabled:false,curveSegments:29});extrude.translate(0,0,-d/2);return normalizePlanarUV(extrude);
      });
      place(g,body,x,y,z,1,1,1,rot);
      if(!trim)return;
      box(...loc(0,h-.025,0),w+.10,.11,d+.11,trim,rot);
      // This thin shadow line and the chamfer on the inner voussoir describe the opening without an outline pass.
      const width=.075;
      const bead=stored('bead'+[r,width],()=>{
        const q=new T.Shape();q.moveTo(r,0);q.lineTo(r+width,0);q.absarc(0,0,r+width,0,Math.PI,false);q.lineTo(-r,0);q.absarc(0,0,r,Math.PI,0,true);q.closePath();
        return normalizePlanarUV(new T.ExtrudeGeometry(q,{depth:.032,bevelEnabled:false,curveSegments:29}));
      });
      place(bead,trim,...loc(0,spring,d*.5+.003),1,1,1,rot);
      for(const s of [-1,1])box(...loc(s*(r+width*.5),spring/2,d*.5+.018),width,spring,.036,trim,rot);
    }
    function oculus(x,y,z,w,h,r,d,m,rot=0){
      const g=stored('oculus'+[w,h,r,d],()=>{
        const s=new T.Shape();s.moveTo(-w/2,-h/2);s.lineTo(w/2,-h/2);s.lineTo(w/2,h/2);s.lineTo(-w/2,h/2);s.closePath();
        const hole=new T.Path();hole.absarc(0,.24,r,0,TAU,true);s.holes.push(hole);
        const g=new T.ExtrudeGeometry(s,{depth:d,bevelEnabled:false,curveSegments:32});g.translate(0,0,-d*.5);return normalizePlanarUV(g);
      });
      place(g,m,x,y,z,1,1,1,rot);
    }
    function leafTexture(c,edge){
      const pixel=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      for(let i=0;i<pixel.length;i+=4)if(pixel[i+3]<8){pixel[i]=edge[0];pixel[i+1]=edge[1];pixel[i+2]=edge[2];}
      const tex=new T.DataTexture(new Uint8Array(pixel.buffer),c.width,c.height);tex.flipY=true;tex.colorSpace=T.SRGBColorSpace;
      tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.anisotropy=4;
      tex.needsUpdate=true;disposables.push(tex);return tex;
    }
    // An individual lance-shaped leaf has a pale, softly brushed underside and a rounded taper.
    const leafPaper=document.createElement('canvas');leafPaper.width=128;leafPaper.height=64;
    const lc=leafPaper.getContext('2d'),leafWash=lc.createLinearGradient(0,5,9,57);
    leafWash.addColorStop(0,'#b8c3ad');leafWash.addColorStop(.32,'#e8edce');leafWash.addColorStop(.55,'#d5e1bd');leafWash.addColorStop(1,'#93aa96');
    lc.fillStyle=leafWash;lc.beginPath();lc.moveTo(2,33);lc.bezierCurveTo(24,21,39,8,66,10);
    lc.bezierCurveTo(92,12,109,21,126,26);lc.bezierCurveTo(106,32,88,51,58,53);lc.bezierCurveTo(33,54,14,40,2,33);lc.fill();
    lc.beginPath();lc.moveTo(5,33);lc.quadraticCurveTo(64,34,116,27);
    lc.strokeStyle='rgba(243,239,197,.65)';lc.lineWidth=1.15;lc.stroke();
    const leafMap=leafTexture(leafPaper,[192,209,177]);
    const oliveSpray=stored('olive leaves',()=>{
      const randomLeaf=randomSource(61927),p=[],uv=[],rgb=[],index=[];
      for(let j=0;j<6;j++){
        const bearing=j*2.400+.65*randomLeaf(),reach=.52+.37*randomLeaf(),rise=(randomLeaf()-.41)*.86;
        const dx=Math.cos(bearing),dz=Math.sin(bearing);
        // Every leaf pair grows from a shared tapered twig. Sample the opaque center of the leaf atlas for its bark.
        const twigStart=p.length/3;
        for(const step of [0,.26,.55,.84]){
          const width=.021-.012*step,ax=dx*reach*step,az=dz*reach*step,ay=rise*step+.12*Math.sin(Math.PI*step);
          for(let edge=0;edge<3;edge++){
            const a=edge*TAU/3,across=Math.cos(a)*width;
            p.push(ax-dz*across,ay+Math.sin(a)*width,az+dx*across);uv.push(.48,.51);rgb.push(.47,.44,.34);
          }
        }
        for(let row=0;row<3;row++)for(let edge=0;edge<3;edge++){
          const a=twigStart+row*3+edge,b=twigStart+row*3+(edge+1)%3;
          index.push(a,a+3,b,b,a+3,b+3);
        }
        for(let pair=0;pair<3;pair++)for(const side of [-1,1]){
          const step=.26+pair*.29,ax=dx*reach*step,az=dz*reach*step,ay=rise*step+.12*Math.sin(Math.PI*step);
          const angle=bearing+side*(.54+.58*randomLeaf()),lx=Math.cos(angle),lz=Math.sin(angle);
          const length=.28+.16*randomLeaf(),width=length*(.18+.07*randomLeaf()),lift=length*(randomLeaf()*1.08-.46),roll=(randomLeaf()-.5)*width*.73;
          const t=.81+.21*randomLeaf()+.15*(ay+.48),start=p.length/3;
          for(const u of [0,.5,1])for(const edge of [-1,1]){
            const offset=edge*width;
            p.push(ax+lx*length*u-lz*offset,ay+lift*u+.038*Math.sin(Math.PI*u)+roll*edge,az+lz*length*u+lx*offset);
            uv.push(u,.5+.5*edge);rgb.push(t,t,t*.98);
          }
          index.push(start,start+1,start+2,start+2,start+1,start+3,start+2,start+3,start+4,start+4,start+3,start+5);
        }
      }
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));g.setIndex(index);g.computeVertexNormals();return g;
    });
    const oliveLeaf=[0x91b08e,0xb0bf92,0xdbe1ae].map(color=>new T.Color(color));
    const olivePaint=new T.MeshStandardMaterial({color:0xffffff,map:leafMap,side:T.DoubleSide,alphaTest:.28,vertexColors:true,roughness:.98,emissive:0x72957a,emissiveIntensity:.24});
    const oliveTwig=stored('fine olive twig',()=>{
      const g=new T.PlaneGeometry(1,1,3,4),p=g.attributes.position;
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),t=p.getY(i)+.5;
        p.setXYZ(i,x*(.94+.14*Math.sin(t*Math.PI)),(t-.5)*.68+.10*Math.sin(t*Math.PI)-.16*x*x,(t-.5)*.78+.18*x*x);
      }
      g.computeVertexNormals();return g;
    });
    const twigCanvas=document.createElement('canvas');twigCanvas.width=twigCanvas.height=256;
    const tw=twigCanvas.getContext('2d'),twigNoise=randomSource(81021);
    const strokeTwig=(ax,ay,bx,by,w)=>{
      tw.strokeStyle='#818668';tw.lineCap='round';tw.lineWidth=w;tw.beginPath();tw.moveTo(ax,ay);tw.quadraticCurveTo((ax+bx)*.5+2,(ay+by)*.5,bx,by);tw.stroke();
    };
    strokeTwig(120,254,141,19,4.4);
    for(let n=0;n<12;n++){
      const side=n%2?1:-1,ay=220-n*14.8,ax=122+(254-ay)*.088,len=35+58*Math.sin(Math.PI*(n+2)/16);
      const bx=ax+side*len,by=ay-33-twigNoise()*18;strokeTwig(ax,ay,bx,by,2.8);
      for(let j=0;j<6;j++)for(const leafSide of [-1,1]){
        const t=.11+j*.165,cx=ax+(bx-ax)*t,cy=ay+(by-ay)*t;
        const angle=Math.atan2(by-ay,bx-ax)+leafSide*(.58+.39*twigNoise()),leafLen=20+12*twigNoise(),w=4.2+2.8*twigNoise();
        const shade=.78+twigNoise()*.18+(1-cy/256)*.04;
        tw.save();tw.translate(cx,cy);tw.rotate(angle);
        const leafTint=tw.createLinearGradient(0,-w,1,w);
        for(const [key,light] of [[0,[193,212,181]],[.37,[231,237,203]],[.60,[216,228,190]],[1,[155,179,159]]]){
          leafTint.addColorStop(key,'rgb('+light.map(v=>Math.round(v*shade)).join(',')+')');
        }
        tw.fillStyle=leafTint;tw.beginPath();tw.moveTo(0,0);
        tw.quadraticCurveTo(leafLen*.42,-w*1.45,leafLen,-.7);tw.quadraticCurveTo(leafLen*.54,w*1.10,0,0);tw.fill();
        tw.strokeStyle='rgba(244,240,186,.40)';tw.lineWidth=.75;tw.beginPath();tw.moveTo(1,0);tw.lineTo(leafLen*.78,-.45);tw.stroke();tw.restore();
      }
    }
    const twigMap=leafTexture(twigCanvas,[184,201,172]);
    const twigMaterial=new T.MeshStandardMaterial({map:twigMap,color:0xceddc0,emissive:0x829977,emissiveIntensity:.23,alphaTest:.31,side:T.DoubleSide,roughness:.98});
    const grassGroup=(()=>{
      const rr=randomSource(5426),p=[],uv=[];
      for(let j=0;j<13;j++){
        const a=rr()*TAU,rad=rr()*.25,x=Math.cos(a)*rad,z=Math.sin(a)*rad,h=.18+rr()*.45,w=.009+rr()*.0153,dx=Math.cos(a),dz=Math.sin(a);
        const t=[x+dx*h*.35+.065,h*(.73+rr()*.25),z+dz*h*.33],m=[x+dx*h*.09,h*.55,z+dz*h*.09];
        p.push(x-dz*w,0,z+dx*w,x+dz*w,0,z-dx*w,m[0]+dz*w*.56,m[1],m[2]-dx*w*.56,
          x-dz*w,0,z+dx*w,m[0]+dz*w*.56,m[1],m[2]-dx*w*.56,m[0]-dz*w*.56,m[1],m[2]+dx*w*.56,
          m[0]-dz*w*.56,m[1],m[2]+dx*w*.56,m[0]+dz*w*.56,m[1],m[2]-dx*w*.56,...t);
        uv.push(0,0,1,0,1,.5,0,0,1,.5,0,.5,0,.5,1,.5,.5,1);
      }
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();return g;
    })();
    function meadow(x,y,z,rx,rz,density=14){
      for(let i=0;i<density;i++){
        const a=random()*TAU,r=Math.sqrt(random()),s=.39+random()*.69;
        place(grassGroup,grasses[i%5===0?2:i%2],x+rx*r*Math.cos(a),y,z+rz*r*Math.sin(a),s,s,s,random()*TAU,(random()-.5)*.18,0,true);
      }
    }
    const grassPositions=grassGroup.attributes.position;
    let grassRadius=0;
    for(let i=0;i<grassPositions.count;i++)grassRadius=Math.max(grassRadius,Math.hypot(grassPositions.getX(i),grassPositions.getZ(i)));
    function containedGrass(x,y,z,halfWidth,halfDepth,count,isPot=false){
      const narrow=Math.min(halfWidth,halfDepth);
      for(let i=0;i<count;i++){
        const footprint=narrow*(.42+.35*random()),across=footprint/grassRadius;
        const az=random()*TAU,rad=Math.sqrt(random());
        const xx=x+Math.cos(az)*rad*(halfWidth-footprint),zz=z+Math.sin(az)*rad*(halfDepth-footprint);
        const height=isPot?narrow*(2.4+random()):.48+random()*.25;
        place(grassGroup,grasses[i%3],xx,y,zz,across,height,across,random()*TAU,0,0,true);
      }
    }
    const soilAndLeaf=botanical(0xffffff);soilAndLeaf.vertexColors=true;soilAndLeaf.emissiveIntensity=.012;
    const plantingPocket=stored('inset planting pocket',()=>{
      const vertices=[],rgb=[],uv=[],index=[],segments=19;
      const rings=[[0,.014,0x61624c],[.62,.018,0x807657],[.88,.022,0x71664e],[.93,.036,0xab9c83],[1,.014,0xc2b69e]];
      for(let j=0;j<rings.length;j++)for(let i=0;i<segments;i++){
        const [rad,elev,shade]=rings[j],a=i*TAU/segments,r=rad*(.92+.082*Math.sin(3*a+.5)+.057*Math.sin(5*a-1.1)+.036*Math.cos(7*a)),xx=r*Math.cos(a),zz=r*Math.sin(a);
        vertices.push(xx,elev,zz);uv.push((xx+1)*.5,(zz+1)*.5);
        const c=new T.Color(shade).multiplyScalar(.97+.037*Math.cos(5*a));rgb.push(c.r,c.g,c.b);
        if(j){const v=j*segments+i,n=j*segments+(i+1)%segments;index.push(v-segments,n-segments,v,v,n-segments,n);}
      }
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();return g;
    });
    const sageRosettes=stored('silver sage',()=>{
      const p=[],col=[],uv=[],rng=randomSource(89473);
      const tri=(a,b,c,color,wash)=>{p.push(...a,...b,...c);uv.push(0,0,.5,1,1,0);for(let i=0;i<3;i++)col.push(color.r*wash,color.g*wash,color.b*wash);};
      for(let stem=0;stem<4;stem++){
        const a=stem*2.4,rad=stem?.17:0,cx=Math.cos(a)*rad,cz=Math.sin(a)*rad,y=stem?.025:.073;
        for(let j=0;j<8;j++){
          const b=j*2.4+a+.28*rng(),dx=Math.cos(b),dz=Math.sin(b),len=.15+.16*rng(),w=len*.24,lift=.10+.17*rng();
          const pt=(t,width,bulge)=>[cx+dx*len*t-dz*width,y+lift*t+bulge,cz+dz*len*t+dx*width];
          const base=pt(0,0,0),m=pt(.48,0,.044),left=pt(.45,w,.008),right=pt(.45,-w,.008),tip=pt(1,0,-.030);
          const c=new T.Color(j%3===0?0xb1b789:j%3===1?0x879d7b:0x6e8e76);
          tri(base,left,m,c,.80);tri(base,m,right,c,.71);tri(left,tip,m,c,1.05);tri(m,tip,right,c,.93);
        }
      }
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();return g;
    });
    const cushionThyme=stored('creeping thyme',()=>{
      const p=[],uv=[],rgb=[],idx=[],rng=randomSource(11691);
      const add=(x,y,z,color)=>{p.push(x,y,z);uv.push(x+.5,z+.5);rgb.push(color.r,color.g,color.b);};
      for(let n=0;n<10;n++){
        const a=n*2.4,reach=n===0?0:Math.sqrt(rng())*.60,x=Math.cos(a)*reach,z=Math.sin(a)*reach*.76,r=.16+rng()*.20;
        const green=new T.Color(n%3===0?0x8c9e62:n%3===1?0xa1ab75:0x7f9366),start=p.length/3,h=r*(.30+.24*rng());
        add(x,h,z,green.clone().multiplyScalar(1.10));
        for(let ring=0;ring<2;ring++)for(let j=0;j<8;j++){
          const theta=j*TAU/8+.17*n,rr=r*(ring?.94:.69)*(.92+.13*Math.sin(theta*3+n));
          const xx=x+Math.cos(theta)*rr,zz=z+Math.sin(theta)*rr*.79;
          add(xx,ring?.004:h*(.62+.13*Math.cos(theta*2+n)),zz,green.clone().multiplyScalar(ring?.60:.91+.12*Math.sin(theta+n)));
          if(!ring)idx.push(start,start+1+(j+1)%8,start+1+j);
          else{const in0=start+1+j,in1=start+1+(j+1)%8,out0=in0+8,out1=in1+8;idx.push(in0,in1,out0,out0,in1,out1);}
        }
        for(let j=0;j<7;j++){
          const b=rng()*TAU,dist=rng()*r*.49,xx=x+Math.cos(b)*dist,zz=z+Math.sin(b)*dist*.78,yy=h*(1-.31*dist/r),w=.015+rng()*.014;
          const tint=green.clone().multiplyScalar(1.18+.12*rng()),k=p.length/3;
          add(xx-w,yy,zz,tint);add(xx,yy+.028,zz+w,tint);add(xx+w,yy,zz,tint);idx.push(k,k+1,k+2);
        }
      }
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));g.setIndex(idx);g.computeVertexNormals();return g;
    });
    const thymePaint=new T.MeshStandardMaterial({color:0xf0f1d7,vertexColors:true,roughness:.99,side:T.DoubleSide});
    function herbPocket(x,y,z,rx,rz){
      const local=randomSource(Math.floor(Math.abs(x*503+z*193)*31)),dir=local()<.5?-1:1,count=3+Math.floor(local()*3);
      place(plantingPocket,soilAndLeaf,x,y,z,rx,1,rz,dir*Math.PI+(local()-.5)*.14,0,0,true);
      for(let i=0;i<count;i++){
        const a=dir*(-.65+i*1.24/(count-1)),b=(local()-.5)*.64,scale=Math.min(.56+.49*local(),rz*1.48);
        place(sageRosettes,soilAndLeaf,x+a*rx,y+.018,z+b*rz,scale,scale*(.83+.25*local()),scale,local()*TAU,0,0,true);
      }
      for(const offset of [-.36,.39]){
        const r=Math.min(rx*.49,rz*.92);place(cushionThyme,thymePaint,x+offset*rx,y+.028,z+(local()-.5)*rz*.61,r,r*.81,r,local()*TAU,0,0,true);
      }
      containedGrass(x,y+.020,z,rx*.78,rz*.73,5);
    }
    // Compact spires of salvia and calendula grow through the grass. Every bed shares two blossom batches.
    const flora=[botanical(0xb29ac6),botanical(0xf4ac68)];
    const florets=stored('flower spikes',()=>{
      const p=[],uv=[];const tri=(a,b,c)=>{p.push(...a,...b,...c);uv.push(0,0,1,0,.5,1);};
      for(const [x,z,h,r] of [[-.048,.018,.31,.036],[.058,.028,.39,.039],[.012,-.046,.49,.041]]){
        for(let tier=0;tier<3;tier++)for(let i=0;i<4;i++){
          const a=(i+tier*.43)*TAU/4,b=a+TAU/4,spread=r*(1.0-tier*.20),level=h+tier*.021;
          const left=[x+spread*.62*Math.cos(a),level-.020,z+spread*.62*Math.sin(a)];
          const right=[x+spread*.62*Math.cos(b),level-.020,z+spread*.62*Math.sin(b)];
          const bud=[x+spread*Math.cos(a+.67),level+.014,z+spread*Math.sin(a+.67)];
          tri(left,right,bud);tri(right,[x,level+.030,z],bud);
        }
      }
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();return g;
    });
    const flowerStems=stored('flower stems',()=>{
      const p=[];
      for(const [x,z,h] of [[-.048,.018,.31],[.058,.028,.39],[.012,-.046,.49]]){
        const b=[x*.53,0,z*.52],l=[x-.005,h+.043,z],r=[x+.005,h+.043,z];
        p.push(b[0]-.006,0,b[2],b[0]+.006,0,b[2],...r,b[0]-.006,0,b[2],...r,...l,
          x*.75,h*.46,z*.74,x*.75+.018,h*.52,z*.74,x-.052,h*.73,z+.018);
      }
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.computeVertexNormals();return g;
    });
    function herbBed(x,y,z,w,d,ceramic,petals,count=9){
      const lip=.055,halfWidth=w*.5-lip,halfDepth=d*.5-lip,soilTop=y+.195;
      const trough=solid(x,y+.09,z,w,.18,d,ceramic);trough.name='Ceramic herb trough';
      box(x,y+.177,z,halfWidth*2,.036,halfDepth*2,mat.umber);
      for(const side of [-1,1]){
        box(x,y+.211,z+side*(d-lip)*.5,w,.07,lip,ceramic);
        box(x+side*(w-lip)*.5,y+.211,z,lip,.07,d-2*lip,ceramic);
      }
      containedGrass(x,soilTop,z,halfWidth-.005,halfDepth-.005,Math.ceil(count*.65));
      for(let i=0;i<count;i++){
        const s=.65+.30*random(),margin=.12*s,turn=random()*TAU;
        const cx=x+(2*random()-1)*(halfWidth-margin),cz=z+(2*random()-1)*(halfDepth-margin);
        place(florets,flora[petals],cx,soilTop,cz,s,s,s,turn,0,0,true);
        place(flowerStems,green[1],cx,soilTop,cz,s,s,s,turn,0,0,true);
      }
    }
    function tree(x,y,z,h,direction=1){
      const growth=randomSource(Math.round(7613+Math.abs(x*715+z*37))),positions=[],colors=[],uv=[],indices=[];
      const lean=.85+.27*growth(),turn=(growth()-.5)*.66,co=Math.cos(turn),si=Math.sin(turn);
      const point=(a,b,c)=>V(direction*(co*a-si*c)*lean,b,si*a+co*c);
      const leafParts=[],twigParts=[];
      function foliage(parts,tint,centre,sx,sy,sz,ry,rz,rx,graft=centre){
        temp.position.set(builtX(x+centre.x*h),y+centre.y*h,z+centre.z*h);temp.scale.set(sx,sy,sz);
        temp.rotation.set(rx,westernWing?-ry:ry,westernWing?-rz:rz,'YXZ');temp.updateMatrix();
        parts.push({matrix:temp.matrix.clone(),tint});
        if(parts===twigParts||graft!==centre){
          // This point lies on the painted spray's central stem, about a fifth of the way up its bent surface.
          const join=parts===twigParts?V(-.016,-.145,-.234).applyMatrix4(temp.matrix):temp.position.clone();
          join.set((builtX(join.x)-x)/h,(join.y-y)/h,(join.z-z)/h);
          if(join.distanceToSquared(graft)>.00012){
            limb([graft,graft.clone().lerp(join,.52).add(point(0,-.009,0)),join],.0053,.0020,2,3);
          }
        }
      }
      function assembleCanopy(source,material,parts){
        const p=[],n=[],uv=[],rgb=[],ix=[],v=V(0,0,0),normalMatrix=new T.Matrix3(),a=source.attributes;
        for(const {matrix,tint} of parts){
          const offset=p.length/3;normalMatrix.getNormalMatrix(matrix);
          for(let i=0;i<a.position.count;i++){
            v.fromBufferAttribute(a.position,i).applyMatrix4(matrix);p.push(v.x,v.y,v.z);
            v.fromBufferAttribute(a.normal,i).applyMatrix3(normalMatrix).normalize();n.push(v.x,v.y,v.z);
            uv.push(a.uv.getX(i),a.uv.getY(i));
            if(tint)rgb.push(a.color.getX(i)*tint.r,a.color.getY(i)*tint.g,a.color.getZ(i)*tint.b);
          }
          if(source.index)for(let i=0;i<source.index.count;i++)ix.push(offset+source.index.getX(i));
        }
        const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));
        g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));if(rgb.length)g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));if(ix.length)g.setIndex(ix);
        const mesh=new T.Mesh(g,material);mesh.name='Olive canopy';mesh.castShadow=mesh.receiveShadow=true;mesh.userData.noCollision=true;root.add(mesh);
      }
      const normalHints=[];
      const limb=(path,radius,tip,steps,sides,grafted=false,parentSpine=null)=>{
        const spline=new T.CatmullRomCurve3(path),offset=positions.length/3;
        for(let j=0;j<=steps;j++){
          const t=j/steps,c=spline.getPoint(t),tangent=spline.getTangent(t);
          const across=V(0,0,1).cross(tangent).normalize(),normal=tangent.clone().cross(across);
          const r=(tip+(radius-tip)*Math.pow(1-t,.80))*(grafted?Math.min(1,.08+2.65*t):1);
          for(let i=0;i<=sides;i++){
            const angle=i*TAU/sides,twist=angle+.40*t,ridge=.94+.09*Math.sin(angle*3+t*2)+.042*Math.cos(angle*5-t);
            const v=c.clone().addScaledVector(across,Math.cos(twist)*r*ridge).addScaledVector(normal,Math.sin(twist)*r*.91*ridge);
            let barkU=i/sides,barkV=t;
            let grain=.59+.25*(.5+.5*Math.cos(angle*3+.8*t))+.11*Math.sin(angle*.5+.7);
            if(parentSpine&&t<.74){
              let low=0,high=1;for(let k=0;k<7;k++){const u=(low+high)*.5;if(parentSpine.getPoint(u).y<v.y)low=u;else high=u;}
              const parentT=(low+high)*.5,parentDir=parentSpine.getTangent(parentT),parentX=V(0,0,1).cross(parentDir).normalize();
              const parentZ=parentDir.clone().cross(parentX),outward=v.clone().sub(parentSpine.getPoint(parentT));
              outward.addScaledVector(parentDir,-outward.dot(parentDir)).normalize();
              const parentAngle=(Math.atan2(outward.dot(parentZ)/.91,outward.dot(parentX))-.40*parentT+TAU)%TAU;
              const amount=1-T.MathUtils.smoothstep(t,.41,.74);
              normalHints.push([positions.length/3,outward,amount]);
              barkU+=(((parentAngle/TAU-barkU+1.5)%1)-.5)*amount;barkV+=(parentT-barkV)*amount;
              const parentGrain=.59+.25*(.5+.5*Math.cos(parentAngle*3+.8*parentT))+.11*Math.sin(parentAngle*.5+.7);
              grain+=(parentGrain-grain)*amount;
            }
            positions.push(v.x,v.y,v.z);colors.push(grain,grain*.94,grain*.88);uv.push(barkU,barkV);
            if(j<steps&&i<sides){const a=offset+j*(sides+1)+i,b=a+1;indices.push(a,b,a+sides+1,b,b+sides+1,a+sides+1);}
          }
        }
      };
      const foot=point(0,-.014,0),heel=point(-.034,.16,.025),waist=point(.027,.34,-.011),crotch=point(.064,.48,.025),leader=point(.103,.63,-.018);
      const trunk=[foot,heel,waist,crotch,leader,point(.19,.77,.009)],trunkSpine=new T.CatmullRomCurve3(trunk);
      limb(trunk,.052,.013,13,10);
      for(let j=0;j<4;j++){
        const angle=j*TAU/4+.32,root=point(Math.cos(angle)*.109,-.012,Math.sin(angle)*.083);
        limb([root,root.clone().lerp(foot,.47).add(V(0,.02,0)),heel],.014,.019,4,5);
      }
      const tips=[[-.18,.70,.16],[.16,.84,.24],[.37,.78,.02],[.05,.89,-.19],[.27,.69,-.29],[-.16,.78,-.12],[.23,.915,.02]];
      for(let j=0;j<tips.length;j++){
        const [tx,ty,tz]=tips[j],end=point(tx+.04*(growth()-.5),ty+.05*(growth()-.5),tz),branch=j%3===0?waist:j%3===1?crotch:leader;
        const bend=branch.clone().lerp(end,.44);bend.y-=.065+.035*growth();
        const mid=bend.clone().lerp(end,.59);mid.y+=.035;
        const forkT=[.40,.60,.80][j%3],inner=trunkSpine.getPoint(forkT-.115),shoulder=trunkSpine.getPoint(forkT-.026);
        limb([inner,shoulder,bend,mid,end],j%3===0?.026:.020,.005,9,7,true,trunkSpine);
        const phase=growth()*TAU;
        for(let k=0;k<3;k++){
          const topShoot=j===6&&k===2,a=phase+k*2.29,reach=(k===0?.09:.07+.045*growth())*(topShoot?.76:1);
          const leafEnd=end.clone().add(point(Math.cos(a)*reach,topShoot?.008:k===2?.055:-.025,Math.sin(a)*reach));
          limb([mid,end.clone().lerp(leafEnd,.40),leafEnd],.0055,.0015,3,4,true);
          const s=h*(.155+.031*growth())*(topShoot?.79:1),tone=k===2?2:(j+k)%2;
          foliage(leafParts,oliveLeaf[tone],leafEnd,s*1.21,s*(.76+.25*growth()),s*(.91+.18*growth()),a,(growth()-.5)*.55,(growth()-.5)*.53);
          const centre=end.clone().lerp(leafEnd,.54),spread=h*(.35+.07*growth());centre.y-=.021;
          foliage(twigParts,null,centre,spread,spread,spread,a+.36,(growth()-.5)*.66,(growth()-.30)*.64,end);
          if(topShoot)foliage(twigParts,null,centre,h*.30,h*.26,h*.29,a+1.36,.24,-.21,end);
        }
        const inside=mid.clone().lerp(end,.32),side=h*(.35+.055*growth());
        foliage(twigParts,null,inside,side,side,side,phase+1.6,.24,-.23);
        const skirt=end.clone().add(point(.018*Math.cos(phase),-.065,.045*Math.sin(phase))),drape=h*(.31+.050*growth());
        foliage(twigParts,null,skirt,drape*1.16,drape*.83,drape,.60+phase,-.22,-.56,end);
        if(j%2===0){
          const crown=end.clone().lerp(mid,.15).add(point(.047,.025,-.012));
          foliage(leafParts,oliveLeaf[j%3===0?2:1],crown,h*.169,h*.15,h*.142,phase-.56,.31,-.38,end);
          if(j===6)foliage(twigParts,null,crown,h*.33,h*.29,h*.32,phase+.72,.16,-.25,mid);
        }
        // Offset sprays on the forward and rear boughs give the crown depth when seen along the landing.
        if(j===0||j===4){
          const flank=j===0?1:-1,spur=mid.clone().lerp(end,.64).add(point(-.038,.012,.133*flank));
          limb([mid,mid.clone().lerp(spur,.58).add(point(0,-.025,0)),spur],.0072,.0017,4,5,true);
          foliage(twigParts,null,spur,h*.39,h*.30,h*.36,phase+flank*.84,.32,-flank*.22);
          foliage(twigParts,null,spur.clone().add(point(.028,-.031,flank*.038)),h*.34,h*.35,h*.38,phase+flank*2.05,-.24,.30,spur);
          foliage(leafParts,oliveLeaf[j===0?1:0],spur.clone().add(point(-.021,.032,flank*.012)),h*.16,h*.16,h*.18,phase-.15,.25,-.19,spur);
        }
      }
      assembleCanopy(oliveSpray,olivePaint,leafParts);assembleCanopy(oliveTwig,twigMaterial,twigParts);
      const wood=new T.BufferGeometry();
      wood.setAttribute('position',new T.Float32BufferAttribute(positions,3));wood.setAttribute('color',new T.Float32BufferAttribute(colors,3));
      wood.setAttribute('uv',new T.Float32BufferAttribute(uv,2));wood.setIndex(indices);wood.computeVertexNormals();
      const barkNormal=wood.attributes.normal,blend=V(0,0,0);
      for(const [i,normal,amount] of normalHints){blend.fromBufferAttribute(barkNormal,i).lerp(normal,amount).normalize();barkNormal.setXYZ(i,blend.x,blend.y,blend.z);}
      // This tree may be planted in the mirrored gallery. Reflect the wood about its root just as its leaf centres are reflected.
      if(westernWing){wood.scale(-1,1,1);for(let i=0;i<indices.length;i+=3){const a=indices[i];indices[i]=indices[i+2];indices[i+2]=a;}wood.setIndex(indices);}
      place(wood,bark,x,y,z,h,h,h,0,0,0,true);
      meadow(x,y,z,.45,.31,5);
    }
    function pottery(x,y,z,height,kind=0){
      const pot=stored('pot'+kind,()=>{
        const p=[[.18,0],[.28,.04],[.37,.26],[.40,.46],[.36,.67],[.26,.83],[.23,.91],[.29,.93],[.29,1.0],[.20,1.0],[.20,.89]].map(([r,y])=>new T.Vector2(r,y));
        if(kind===1)p.forEach(v=>v.x*=1.27);
        return new T.LatheGeometry(p,20);
      });
      place(pot,kind?mat.sand:mat.clay,x,y,z,height,height,height);
      if(kind===1){
        const aperture=height*.226,soilTop=y+height*.953;
        place(round,mat.umber,x,soilTop-.012,z,aperture,.024,aperture);
        containedGrass(x,soilTop,z,aperture*.98,aperture*.98,4,true);
      }
    }
    const leaf=stored('vine-leaf',()=>{
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([0,0,0,-.52,.40,.01,-.12,1.,0, 0,0,0,-.12,1,0,.43,.52,.12],3));g.computeVertexNormals();return g;
    });
    function trailing(x,y,z,width,n){
      for(let i=0;i<n;i++){
        const xx=x+(random()-.5)*width,len=.31+random()*.89;
        for(let j=0;j<len*9;j++){
          const yy=y-j*.105,w=(.11+random()*.045)*(1-j*.035);
          place(leaf,green[(i+j)%4],xx+.058*Math.sin(j*.51+i),yy,z+.052*Math.cos(j+i),w,w*1.38,w,random()*.41,(j%2?.72:-.68)+Math.PI,0,true);
        }
      }
    }
    function bench(x,y,z,length=1.6){
      for(const s of [-1,1]){box(x+s*length*.36,y+.22,z,.108,.44,.48,mat.iron);box(x+s*length*.36,y+.50,z-.20,.077,.92,.072,mat.iron);}
      for(let i=0;i<4;i++)box(x,y+.46,z-.21+i*.14,length,.075,.117,mat.umber);
      box(x,y+.75,z-.21,length,.19,.066,mat.umber);box(x,y+.93,z-.21,length,.088,.066,mat.umber);
    }
    const lintelTop=.008,plinthTop=2.16,weightSide=1.40;
    const spawn=V(0,0,8.4),source=V(-11.5,lintelTop,-2.40),gap={center:V(0,lintelTop,-2.40),width:1.84,length:8.0};
    const waypoints={
      entry:spawn,donorSight:V(-11.5,0,7.8),spanSight:V(0,0,7.8),landing:V(0,0,-7.70),courtTurn:V(-12.05,0,-7.70),
      landscapeView:V(-12.05,0,-11),passage:V(-12.05,0,-19.85),gallery:V(west(2.65),1.4,-19.85),
      galleryTurn:V(-27.15,1.4,-20.35),receiverApproach:V(-28.2,1.4,-22.4),donorView:V(west(14.65),1.466,-22.88),
      gateApproach:V(west(10.70),1.4,-24.85),stairFoot:V(west(10.7),1.4,-27.28),summit:V(west(10.7),4.2,-33.75)
    };
    const checkpoints=[waypoints.landing,waypoints.passage,waypoints.gallery];
    const wallTarget=V(-12.05,.943,-17.60),landscapeTarget=V(-32.05,-.33,-11);
    const shots={
      bridgeCapture:{from:waypoints.donorSight,at:source},bridgePlace:{from:waypoints.spanSight,at:gap.center},
      landscapeCapture:{from:waypoints.landscapeView,at:landscapeTarget},wallPlace:{from:waypoints.landscapeView,at:wallTarget},
      weightCapture:{from:waypoints.donorView,at:V(west(floorSpecs.specimenStand[0]),plinthTop+.42,floorSpecs.specimenStand[1])},
      weightPlace:{from:V(west(14.0),1.466,-22.00),at:V(west(14.0),12.92,-22.90)}
    };
    const railColor=mat.iron,flags={immutable:true};
    const round=stored('round footing',()=>new T.CylinderGeometry(1,1,1,24));
    const dial=(r,t)=>stored('dial'+r+'/'+t,()=>new T.TorusGeometry(r,t,6,48));
    function inlay(x,y,z,w,d,m=mat.gold){
      place(cube,m,x,y+.006,z,w,.012,d,0,0,0,true);
    }
    function parapet(x,top,z,w,h,d,m=mat.chalk){
      solid(x,top+h*.5,z,w,h,d,m);box(x,top+h+.027,z,w+.044,.054,d+.044,mat.limestone);
    }
    function glazedEdge(id,y,paint){
      const [x,z,w,d]=floorSpecs[id];
      place(cube,paint,x,y-.11,z+d*.5+.010,w-.04,.16,.024,0,0,0,true);
      place(cube,mat.gold,x,y-.028,z+d*.5+.012,w-.04,.026,.027,0,0,0,true);
      for(const side of [-1,1])place(cube,paint,x+side*(w*.5+.009),y-.11,z,.023,.16,d-.037,0,0,0,true);
    }
    const timber=painted(0xa68a68,grain),canvas=painted(0xd4c69b,grain),darkWood=painted(0x6c5d59,grain);
    const metal=painted(0x717c78,grain);metal.roughness=.56;metal.metalness=.18;
    const celadon=painted(0x76a79c,grain),mulberry=painted(0xa47f87,grain);
    celadon.roughness=.56;celadon.metalness=.12;
    const handwheel=(r,t)=>stored('handwheel'+r,()=>new T.TorusGeometry(r,t,5,24));
    function worktable(x,y,z,w,d){
      for(const side of [-1,1]){
        for(const end of [-1,1])box(x+side*(w/2-.12),y+.42,z+end*(d/2-.085),.102,.84,.102,darkWood);
        box(x+side*(w/2-.12),y+.27,z,.074,.10,d-.075,darkWood);
      }
      box(x,y+.72,z,w-.14,.16,d-.15,timber);
      solid(x,y+.83,z,w,.105,d,timber);
    }
    function dryingPrints(x,y,z){
      const atlas=document.createElement('canvas');atlas.width=384;atlas.height=192;
      const c=atlas.getContext('2d');c.fillStyle='#e9dfc6';c.fillRect(0,0,384,192);
      for(let i=0;i<2;i++){
        c.save();c.translate(i*192,0);c.fillStyle=i?'#606a79':'#536f79';c.fillRect(13,12,166,160);
        c.strokeStyle=c.fillStyle='#d8d9c2';c.lineWidth=2;
        if(i===0){
          c.beginPath();c.moveTo(51,165);c.quadraticCurveTo(97,102,131,26);c.stroke();
          for(let j=0;j<8;j++)for(const side of [-1,1]){
            const xx=58+j*9.0+side*7,yy=150-j*15.5;
            c.save();c.translate(xx,yy);c.rotate(side*.82+.31);c.beginPath();c.ellipse(0,-8,4,14,0,0,TAU);c.fill();c.restore();
          }
        }else{
          c.beginPath();c.arc(97,96,49,Math.PI,TAU);c.fill();c.fillRect(45,96,104,5);
          for(const xx of [50,72,116,139])c.fillRect(xx,101,4,29);
          for(let j=0;j<3;j++)c.fillRect(40-j*5,131+j*6,114+j*10,5);
        }
        c.restore();
      }
      const map=new T.CanvasTexture(atlas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
      const material=new T.MeshStandardMaterial({map,roughness:.98,side:T.DoubleSide});
      const p=[],uv=[];
      for(let i=0;i<2;i++){
        const xx=(i-.5)*.34,top=.793,mid=.623,foot=.458,u=i*.5;
        const l=xx-.149,r=xx+.149,bend=i?.042:.027;
        const tl=[l,top,0],tr=[r,top,0],ml=[l,mid,-.009],mr=[r,mid,-.009],bl=[l+.009,foot,-bend],br=[r+.005,foot,-bend*.75];
        p.push(...tl,...ml,...tr,...ml,...mr,...tr,...ml,...bl,...mr,...bl,...br,...mr);
        uv.push(u,1,u,.5,u+.5,1,u,.5,u+.5,.5,u+.5,1,u,.5,u,0,u+.5,.5,u,0,u+.5,0,u+.5,.5);
        for(const side of [-1,1])box(x+xx+side*.078,y+top+.003,z-.008,.023,.054,.017,mat.gold,0,side*.04);
      }
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();
      place(g,material,x,y,z,1,1,1,0,0,0,true);
    }
    function press(x,y,z){
      worktable(x,y,z,2.13,.94);
      dryingPrints(x,y,z-.48);
      const work=y+.90,axle=work+.27;
      box(x,work+.057,z,.98,.10,.71,mat.iron);
      box(x,work+.15,z-.12,.95,.035,1.07,darkWood);
      box(x+.025,work+.176,z-.31,.63,.017,.47,mat.chalk,-.06);
      for(const side of [-1,1]){
        const post=x+side*.46;
        box(post,work+.27,z,.109,.47,.28,metal);
        stick([post,work+.49,z],[post,work+.60,z],.029,mat.iron);
        stick([post-.096,work+.60,z],[post+.096,work+.60,z],.022,mat.gold);
      }
      stick([x-.44,axle,z],[x+.44,axle,z],.119,metal,false,round);
      stick([x+.46,axle,z],[x+.65,axle,z],.047,mat.gold);
      place(handwheel(.245,.0235),mat.iron,x+.63,axle,z,1,1,1,Math.PI/2);
      for(let i=0;i<4;i++){
        const a=i*TAU/4+.35,ey=axle+Math.sin(a)*.235,ez=z+Math.cos(a)*.235;
        stick([x+.63,axle,z],[x+.63,ey,ez],.014,metal);
        if(i===1){
          stick([x+.63,ey,ez],[x+.71,ey,ez],.018,mat.gold);
          stick([x+.70,ey,ez],[x+.80,ey,ez],.032,mulberry,false,round);
        }
      }
      for(let i=0;i<2;i++){
        const xx=x-.77+i*.13;
        stick([xx,work+.055,z-.32],[xx-.035,work+.055,z+.24],.058,canvas,false,round);
        stick([xx-.035,work+.055,z+.238],[xx-.035,work+.055,z+.246],.029,darkWood,false,round);
      }
    }
    function plateCase(x,y,z,w){
      const h=w*.57,d=w*.64;
      solid(x,y+h*.5,z,w,h,d,timber);
      box(x,y+h+.024,z,w+.038,.054,d+.038,darkWood);
      for(const side of [-1,1]){
        const xx=x+side*w*.36;
        box(xx,y+h*.50,z+d*.5+.009,.065,h,.022,mat.iron);
        box(xx,y+h+.059,z,.065,.018,d+.01,mat.iron);
        box(xx,y+h*.74,z-d*.5-.012,.083,.115,.026,mat.gold);
      }
      for(const side of [-1,1])box(x+side*.087,y+h+.082,z,.018,.079,.028,mat.iron);
      box(x,y+h+.12,z,.188,.024,.029,mat.iron);
      return h+.069;
    }
    function plateCamera(x,y,z){
      box(x,y+.038,z,1.20,.076,.45,darkWood);
      for(const side of [-1,1])box(x,y+.092,z+side*.16,1.07,.051,.039,mat.gold);
      const bellows=stored('folding plate bellows',()=>{
        const points=[],uv=[],length=.64,folds=14;
        const profile=i=>{
          const u=i/folds,t=i%2?1:.80,xx=length*(.5-u),h=(.18+.105*u)*t,d=(.15+.10*u)*t;
          return [[xx,-h,-d],[xx,h,-d],[xx,h,d],[xx,-h,d]];
        };
        for(let i=0;i<folds;i++){
          const a=profile(i),b=profile(i+1);
          for(let side=0;side<4;side++){
            const next=(side+1)%4;points.push(...a[side],...b[side],...a[next],...b[side],...b[next],...a[next]);
            uv.push(0,0,1,0,0,1,1,0,1,1,0,1);
          }
        }
        const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points,3));
        g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();return g;
      });
      place(bellows,darkWood,x,y+.42,z);
      for(const side of [-1,1]){
        const xx=x+side*.36,size=side>0?.65:.46;
        box(xx,y+.42,z,.093,size,size*.86,timber);
        box(xx,y+.17,z,.17,.19,.14,mat.gold);
      }
      box(x+.416,y+.42,z,.018,.545,.451,mat.basalt);
      box(x+.421,y+.694,z,.033,.08,.20,mulberry);
      box(x+.421,y+.734,z,.040,.017,.224,mat.gold);
      stick([x-.41,y+.42,z],[x-.56,y+.42,z],.094,mat.gold,false,round);
      stick([x-.56,y+.42,z],[x-.575,y+.42,z],.081,mat.iron,false,round);
    }
    function safelight(x,y,z){
      const glass=new T.MeshStandardMaterial({color:0xdba27c,roughness:.54,emissive:0xa34123,emissiveIntensity:.23});
      place(round,metal,x,y+.034,z,.122,.062,.122);
      place(round,mat.gold,x,y+.082,z,.095,.046,.095);
      place(round,glass,x,y+.186,z,.082,.182,.082);
      for(let i=0;i<4;i++){
        const a=(i+.5)*TAU/4,dx=Math.cos(a)*.087,dz=Math.sin(a)*.087;
        stick([x+dx,y+.10,z+dz],[x+dx,y+.28,z+dz],.009,metal);
      }
      const hood=stored('safelight hood',()=>new T.CylinderGeometry(.058,.115,.063,14));
      place(hood,metal,x,y+.30,z);place(round,mat.gold,x,y+.345,z,.050,.036,.050);
      const handle=stored('safelight bail',()=>new T.TorusGeometry(.105,.010,5,16,Math.PI));
      place(handle,mat.iron,x,y+.285,z,1,1.55,1,.44);
    }
    function wateringCan(x,y,z){
      place(round,celadon,x,y+.19,z,.204,.38,.162);
      for(const h of [.050,.314,.378])place(round,metal,x,y+h,z,.211,.013,.168);
      place(round,darkWood,x,y+.384,z,.15,.012,.105);
      place(handwheel(.158,.017),metal,x+.071,y+.459,z,.76,1.05,1);
      stick([x-.13,y+.15,z],[x-.35,y+.34,z],.056,metal,false,round);
      stick([x-.35,y+.34,z],[x-.49,y+.44,z],.036,metal,false,round);
      stick([x-.47,y+.428,z],[x-.51,y+.469,z],.063,mat.iron,false,round);
    }
    function pottingCorner(){
      // The outside corner of the apron holds the calendula bed, with a ledge for potting and a pad for the can.
      const gardenX=-20.40,gardenZ=-7.01;
      solid(-20.32,.157,-6.52,2.24,.314,.19,gardenLilac);
      box(-20.32,.337,-6.52,2.31,.055,.23,gardenGold);
      solid(-21.39,.157,-7.57,.19,.314,1.91,gardenLilac);
      box(-21.39,.337,-7.57,.23,.055,1.96,gardenGold);
      herbBed(gardenX,0,gardenZ,1.69,.72,mat.clay,1,17);
      for(const [dx,dz,scale] of [[-.53,.045,.23],[.11,-.10,.20],[.50,.065,.18]]){
        place(cushionThyme,thymePaint,gardenX+dx,.198,gardenZ+dz,scale,scale*.57,scale,dx*4.3,0,0,true);
      }
      pottery(-21.00,0,-7.98,.42,1);
      place(cube,mat.limestone,-19.59,.005,-7.86,.73,.010,.50,.06,0,0,true);
      wateringCan(-19.59,.010,-7.86);
      place(cushionThyme,thymePaint,-20.64,.008,-8.08,.38,.30,.27,.51,0,0,true);
    }
    function refractor(x,y,z){
      const mount=[x,y+1.38,z];
      for(let n=0;n<3;n++){
        const a=n*TAU/3+.45,dx=Math.cos(a),dz=Math.sin(a);
        const lower=[x+dx*.57,y+.064,z+dz*.57],upper=[x+dx*.13,y+1.18,z+dz*.13];
        for(const side of [-1,1]){
          const off=side*.031;
          stick([lower[0]-dz*off,lower[1],lower[2]+dx*off],[upper[0]-dz*off,upper[1],upper[2]+dx*off],.039,timber);
        }
        stick([x,y+.58,z],[x+dx*.39,y+.52,z+dz*.39],.022,mat.iron);
      }
      place(round,mat.iron,x,y+1.18,z,.20,.126,.20);
      stick([x,y+1.19,z],mount,.089,mat.gold,false,round);
      const at=t=>[x+t*.53,y+1.56+t*.54,z-t*.64];
      stick(at(-.68),at(.80),.139,metal,false,round);
      stick(at(-.95),at(-.68),.060,mat.gold,false,round);stick(at(-1.02),at(-.94),.084,mat.iron,false,round);
      stick(at(.63),at(.87),.170,canvas,false,round);stick(at(.865),at(.887),.144,mat.iron,false,round);
      for(const t of [-.53,-.19,.25,.60])stick(at(t),at(t+.048),.151,mat.gold,false,round);
      stick([x-.28,y+1.44,z],[x+.27,y+1.44,z],.067,mat.iron,false,round);
      place(handwheel(.142,.017),mat.gold,x+.27,y+1.44,z,1,1,1,Math.PI/2);
    }
    // The north-facing survey seals at the workshop and span share one bearing.
    terrace('arrival',0,.26);terrace('workshop',0,.24,false);terrace('abutment',0,.25,false);
    // A continuous rear parapet turns along the east side; the workshop bench opens to the view.
    function workshopParapet(y,height,overhang,material){
      const x0=-13.21-overhang,x1=5.95+overhang,front=7.65-overhang,back=12.05+overhang,t=.24+2*overhang;
      const points=[[x0,back-t],[x0,back],[x1,back],[x1,front],[x1-t,front],[x1-t,back-t]];
      const outline=new T.Shape(points.map(([x,z])=>new T.Vector2(x,-z)));outline.closePath();
      const geometry=new T.ExtrudeGeometry(outline,{depth:height,bevelEnabled:false});geometry.rotateX(-Math.PI/2);
      const wall=new T.Mesh(normalizePlanarUV(geometry),material);
      wall.position.y=y;wall.castShadow=wall.receiveShadow=true;root.add(wall);solids.push(wall);
    }
    workshopParapet(0,.45,0,mat.chalk);
    workshopParapet(.45,.055,.022,mat.limestone);
    pottery(-9.63,0,10.57,.63);pottery(-9.92,0,10.44,.38,1);
    press(-11.39,0,10.42);
    pottery(3.98,0,10.91,.55,1);
    bench(2.87,0,10.72,1.58);pottery(-12.58,0,10.92,.51,1);
    place(cushionThyme,thymePaint,4.52,.006,11.49,.55,.32,.32,-.31,0,0,true);
    const [sx,sz,sw,sd]=floorSpecs.slab;
    const sample=solid(sx,lintelTop-.19,sz,sw,.38,sd,mat.sample,{copyable:true});sample.name='Suspended survey lintel';
    const [fx,fz,fw,fd]=floorSpecs.lintelFoot;
    const returnStone=solid(fx,lintelTop-.19,fz,fw,.38,fd,mat.limestone);returnStone.name='Lintel return';
    for(const zz of [sz-1.64,sz+2.62]){box(sx,lintelTop-.53,zz,.67,.30,.79,mat.shade);}
    box(fx,lintelTop-.46,fz,fw-.39,.16,fd-.19,mat.sand);
    // The transversal far landing lets the traveller step out of the photographic volume before turning into the court.
    terrace('landing',0,.25);terrace('court',0,.24,false);terrace('vista',0,.25);
    // Set the lintel into its own bed. The apron pieces meet its actual outline,
    // so a shallow photograph can never capture a second coplanar walking surface.
    const [ax,az,aw,ad]=floorSpecs.vistaApron;
    const north=az-ad/2,south=az+ad/2,returnWest=fx-fw/2,slabWest=sx-sw/2;
    const apronStone=(left,right,front,back)=>roof((left+right)/2,0,(front+back)/2,right-left,back-front,.25,mat.floor);
    apronStone(ax-aw/2,returnWest,north,south);
    apronStone(returnWest,slabWest,north,fz-fd/2);
    apronStone(returnWest,slabWest,fz+fd/2,south);
    apronStone(slabWest,ax+aw/2,north,sz-sd/2);
    tree(6.45,0,-8.44,4.82,1);
    herbPocket(6.02,0,-8.52,1.37,.58);
    pottingCorner();
    place(cushionThyme,thymePaint,4.87,.006,-9.54,.56,.39,.30,-.23,0,0,true);
    place(cushionThyme,thymePaint,5.42,.006,-9.43,.34,.23,.25,.49,0,0,true);
    // A floating chapel lies beyond an empty foreground. Real terrace stone occupies the lower part of the exposure.
    for(const side of [-1,1]){
      const z=-11+side*1.68;box(-16.62,.43,z,.32,.86,.34,mat.limestone);
      box(-16.62,.92,z,.43,.12,.46,mat.sand);
    }
    terrace('causeway',0,.23,false);
    const gatehouseX=-12.05,gatehouseZ=-17.60;
    const wall=solid(gatehouseX,1.89,gatehouseZ,5.54,3.78,.52,mat.wall,{cuttable:true});wall.name='Meridian gate infill';
    arch(gatehouseX,0,gatehouseZ+.36,5.54,3.78,1.42,1.48,.24,0,mat.archStone,null);
    roof(gatehouseX,3.99,gatehouseZ-.13,5.98,1.82,.21,mat.limestone,false);
    for(const side of [-1,1]){
      const x=gatehouseX+side*2.32;
      solid(x,-.44,gatehouseZ+.02,1.24,.88,2.54,mat.sand);
      solid(gatehouseX+side*2.64,1.89,gatehouseZ-.14,.60,3.78,1.54,mat.limestone);
      box(x,-1.28,gatehouseZ-.12,.91,.84,1.86,mat.basalt);
      box(gatehouseX+side*1.84,.13,gatehouseZ+.89,.25,.26,.78,mat.limestone);
    }
    // The remaining wing turns away from the full thirty-metre volume of the first photograph.
    westernWing=true;
    terrace('passage',0,.26);
    stairFlight(west(-3.35),0,-19.85,2.90,3.80,7,Math.PI);
    tree(-8.45,0,-20.42,2.68,-1);
    herbPocket(-8.35,0,-20.59,.74,.39);
    // The gallery turns west to the button. Its far edge frames the cube across open sky.
    terrace('gallery',1.40,.28);terrace('galleryWing',1.40,.28,false);
    terrace('buttonCourt',1.40,.26,false);terrace('courtShoulder',1.40,.26,false);terrace('buttonAlcove',1.40,.26);
    glazedEdge('gallery',1.40,mat.clay);
    parapet(12.25,1.40,-18.90,.22,.51,1.95);
    for(const x of [1.0,2.36,3.72,5.08]){
      box(x,2.51,-17.73,.25,2.22,.30,mat.chalk);
    }
    box(3.04,3.67,-17.73,4.54,.18,.47,mat.limestone);
    box(3.04,1.99,-17.73,4.31,1.18,.28,gardenLilac);
    worktable(2.83,1.40,-18.22,2.55,.76);
    plateCamera(2.65,2.29,-18.22);
    safelight(3.63,2.285,-18.31);
    const caseTop=plateCase(4.85,1.40,-18.26,.86);
    plateCase(4.87,1.40+caseTop,-18.27,.68);
    bench(5.99,1.40,-18.05,1.43);pottery(7.03,1.40,-18.05,.53);
    herbPocket(9.21,1.40,-18.19,1.18,.40);
    const calibration=(base,plateFace=false)=>{
      const m=painted(base,grain),previous=m.onBeforeCompile;
      m.onBeforeCompile=shader=>{
        previous(shader);
        shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',[
          '#include <color_fragment>',
          'vec2 d=vMapUv-vec2(.5,.54);float rh=abs(d.x)+abs(d.y);',
          'float rim=1.-smoothstep(.009,.021,abs(rh-.18));',
          plateFace?'float mark=rim*step(.7,vfNormal.y);':'float mark=rim;',
          'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.82,.56,.26),mark*.90);'
        ].join('\n'));
      };m.customProgramCacheKey=()=>plateFace?'lightwell-plate':'lightwell-weight';return m;
    };
    const donor=calibration(0x626673),plateMaterial=calibration(0xba9e70,true);
    const [px,pz,pw,pd]=floorSpecs.specimenStand,plinthThickness=.35;
    const plinth=solid(px,plinthTop-plinthThickness/2,pz,pw,plinthThickness,pd,mat.sand,flags);plinth.name='Suspended specimen terrace';
    arch(px-pw*.32,plinthTop-2.71,pz,pd-.90,2.36,1.62,.55,.82,Math.PI/2,mat.blue,null);
    for(const side of [-1,1]){
      box(px+pw*.29,plinthTop-1.53,pz+side*pd*.36,1.40,2.36,.81,mat.basalt);
    }
    const weightSource=solid(px,plinthTop+weightSide/2,pz,weightSide,weightSide,weightSide,donor,{weightSource:true,immutable:true});
    weightSource.name='Calibration counterweight';
    const [buttonX,buttonZ,bw,bd]=floorSpecs.plate;
    const plateMesh=solid(buttonX,1.433,buttonZ,bw,.066,bd,plateMaterial,flags);plateMesh.name='Walk-on floor button';
    const buttonCap=new T.Mesh(new T.BoxGeometry(bw-.03,.062,bd-.03),plateMaterial);
    buttonCap.name='Pressure pan cap';buttonCap.position.set(west(buttonX),1.491,buttonZ);buttonCap.receiveShadow=true;buttonCap.userData.immutable=true;root.add(buttonCap);
    const lampMaterial=new T.MeshStandardMaterial({color:0x847b69,roughness:.40,emissive:0});
    const plate={
      mesh:plateMesh,center:V(west(buttonX),1.466,buttonZ),width:bw,depth:bd,pressed:false,
      setPressed(pressed){
        this.pressed=!!pressed;plateMaterial.color.setHex(pressed?0xd2aa67:0xba9e70);
        plateMaterial.emissive.setHex(pressed?0x493015:0);
        lampMaterial.color.setHex(pressed?0xffce78:0x857c6a);lampMaterial.emissive.setHex(pressed?0xf8a93b:0);
      }
    };

    // WEST AND EAST JAMBS: the gap between them is the only normal approach to the final stair.
    terrace('threshold',1.40,.27,false);
    terrace('eastJamb',1.40,.27,false);terrace('westJamb',1.40,.27,false);
    const gateX=10.70,gateZ=-26.0,gateY=1.40,gateH=3.25,gateW=3.30;
    // A flush brass lead joins the pressure pan to the relay on the nearer shutter pier.
    const contactRest=new T.Color(0xa88761),contactLit=new T.Color(0xffdc8a),contactGlow=new T.Color(0xffbd5b);
    const contacts=Array.from({length:3},()=>new T.MeshStandardMaterial({color:contactRest,roughness:.48,metalness:.22}));
    [plateMaterial,lampMaterial,...contacts].forEach(m=>{m.userData.captureMutable=true;});
    let current=0;
    const feederX=buttonX-.46,pierX=gateX+1.86,elbowZ=buttonZ-bd*.5-.31;
    const sillFace=gateZ-.54+3.59*.5+.009,baseFace=gateZ+.99+.225+.009,jambFace=gateZ+.99+.21+.009;
    const tracePath=[[feederX,buttonZ-bd*.5+.036],[feederX,elbowZ],[pierX,elbowZ],[pierX,sillFace]];
    for(let i=1;i<tracePath.length;i++){
      const [x1,z1]=tracePath[i-1],[x2,z2]=tracePath[i],x=(x1+x2)*.5,z=(z1+z2)*.5;
      const dx=Math.abs(x2-x1),dz=Math.abs(z2-z1);
      inlay(x,gateY+.002,z,dx+.094,dz+.094,mat.umber);
      inlay(x,gateY+.012,z,dx+.045,dz+.045,contacts[i===1?0:1]);
    }
    for(const [bottom,top,face,back] of [[0,.46,sillFace,baseFace],[.46,.76,baseFace,jambFace],[.76,1.36,jambFace,jambFace]]){
      place(cube,mat.umber,pierX,gateY+(top+bottom)*.5,face,.091,top-bottom,.024,0,0,0,true);
      place(cube,contacts[2],pierX,gateY+(top+bottom)*.5,face+.015,.046,top-bottom,.015,0,0,0,true);
      if(face!==back){
        inlay(pierX,gateY+top,(face+back)*.5,.091,face-back+.030,mat.umber);
        inlay(pierX,gateY+top+.011,(face+back)*.5+.008,.046,face-back+.018,contacts[2]);
      }
    }
    place(cube,mat.umber,pierX,gateY+1.36,jambFace+.015,.221,.221,.048,0,Math.PI/4,0,true);
    place(cube,contacts[2],pierX,gateY+1.36,jambFace+.045,.155,.155,.024,0,Math.PI/4,0,true);
    const invisible=new T.MeshBasicMaterial({visible:false,colorWrite:false,depthWrite:false});
    const gateMesh=solid(gateX,gateY+gateH/2,gateZ,gateW,gateH,.27,invisible,{noPhoto:true,immutable:true});
    gateMesh.castShadow=gateMesh.receiveShadow=false;gateMesh.name='Stair shutter collider';
    // Slot openings are too narrow to pass, but allow a first glimpse of the ascent behind the closed gate.
    const shape=new T.Shape();shape.moveTo(-gateW/2,0);shape.lineTo(gateW/2,0);shape.lineTo(gateW/2,gateH);shape.lineTo(-gateW/2,gateH);shape.closePath();
    for(let i=0;i<7;i++){
      const xx=(i-3)*.409,w=.126,base=.39,top=2.88-.12*Math.abs(i-3);
      const hole=new T.Path();hole.moveTo(xx-w,base);hole.lineTo(xx-w,top);hole.quadraticCurveTo(xx,top+.18,xx+w,top);hole.lineTo(xx+w,base);hole.closePath();shape.holes.push(hole);
    }
    const shutterGeometry=new T.ExtrudeGeometry(shape,{depth:.22,bevelEnabled:true,bevelSegments:1,bevelThickness:.017,bevelSize:.014,curveSegments:8});
    shutterGeometry.translate(0,0,-.11);normalizePlanarUV(shutterGeometry);
    const sliding=new T.Mesh(shutterGeometry,mat.blue);sliding.name='Rising stair shutter';sliding.position.set(west(gateX),gateY,gateZ);
    sliding.castShadow=sliding.receiveShadow=true;sliding.userData.immutable=true;root.add(sliding);
    for(const s of [-1,1]){
      const xx=gateX+s*1.86;
      // The open west gallery lets the player see the grille travel from the pan.
      // Narrow iron pickets physically enclose its sides while keeping a long view of the stairs.
      const wing=solid(xx,gateY+1.53,gateZ-.54,.43,3.06,3.67,invisible,{noPhoto:true,immutable:true});
      wing.castShadow=wing.receiveShadow=false;
      for(const wingZ of [gateZ+.99,gateZ-2.13]){
        box(xx,gateY+1.53,wingZ,.43,3.06,.42,mat.chalk);box(xx,gateY+.38,wingZ,.46,.76,.45,mat.sage);
      }
      box(xx,gateY+.23,gateZ-.54,.37,.46,3.59,mat.limestone);
      for(let i=0;i<7;i++){const z=gateZ-1.76+i*.397;stick([xx,gateY+.46,z],[xx,gateY+3.06,z],.030,mat.iron);}
      box(xx,gateY+3.19,gateZ-.43,.52,.26,3.78,mat.limestone);
      box(xx,gateY+3.76,gateZ,.23,1.06,.62,mat.sand);
      place(round,lampMaterial,xx,gateY+3.26,gateZ+.68,.103,.18,.103);
      stick([xx,gateY+.3,gateZ+.19],[xx,gateY+4.19,gateZ+.19],.027,mat.gold);
    }
    box(gateX,gateY+3.39,gateZ,4.29,.26,.73,mat.limestone);
    box(gateX,gateY+3.60,gateZ,4.02,.12,.52,mat.umber);
    place(cube,mat.blue,gateX,gateY+3.43,gateZ+.38,3.97,.14,.043,0,0,0,true);
    let lift=0,isObstructed=null;
    const upcomingGateBounds=new T.Box3(V(west(gateX)-gateW/2,gateY,gateZ-.135),V(west(gateX)+gateW/2,gateY+gateH,gateZ+.135));
    const gate={
      mesh:gateMesh,solids:[gateMesh],open:false,
      setOpen(open){this.open=!!open;},
      setObstructed(check){isObstructed=check;}
    };

    // SUMMIT: the staircase brings the walker's eyes up to a real split in the observatory dome.
    stairFlight(west(gateX),1.40,-27.28,2.66,6.30,14,Math.PI/2);
    for(const s of [-1,1]){
      const xx=gateX+s*1.24;stick([xx,2.43,-27.78],[xx,4.99,-33.54],.031,railColor);
      for(let i=1;i<14;i+=3){const z=-27.28-(i+.5)*.45,y=1.40+.20*(i+1);stick([xx,y,z],[xx,y+.81,z],.026,railColor);}
    }
    const exitFloor=terrace('rotunda',4.20,.32);
    glazedEdge('rotunda',4.20,mat.blue);
    const ox=10.70,oz=-37.41,radius=3.42,domeBase=7.37,domeRise=2.76;
    const roofPaint=painted(0xe2c486,grain);roofPaint.roughness=.69;roofPaint.metalness=.12;roofPaint.side=T.DoubleSide;
    const roofLight=painted(0xe6c87c,grain);roofLight.roughness=.66;
    const domeRib=new T.MeshStandardMaterial({color:0xbda679,roughness:.52,metalness:.21});
    function canopy(sign){
      const p=[],n=[],uv=[],index=[],slices=10,arc=24,slot=.40;
      for(let i=0;i<=slices;i++)for(let j=0;j<=arc;j++){
        const s=i/slices,x=(slot+(radius-slot)*s)*sign,u=Math.sqrt(Math.max(0,1-x*x/(radius*radius))),theta=j*Math.PI/arc;
        const y=domeRise*u*Math.sin(theta),z=radius*u*Math.cos(theta);
        p.push(x,y,z);const normal=V(x/(radius**2),y/(domeRise**2),z/(radius**2)).normalize();n.push(normal.x,normal.y,normal.z);uv.push(s,j/arc);
        if(i<slices&&j<arc){const a=i*(arc+1)+j,b=a+arc+1,c=a+1,d=b+1;if(sign>0)index.push(a,b,c,c,b,d);else index.push(a,c,b,c,d,b);}
      }
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);
      place(g,roofPaint,ox,domeBase,oz);
      for(const dist of [slot,1.51,2.48,3.04]){
        const fraction=Math.sqrt(1-dist*dist/(radius*radius)),pts=[];
        for(let j=0;j<=30;j++){const a=j*Math.PI/30;pts.push(V(sign*dist,domeRise*fraction*Math.sin(a)+.023,radius*fraction*Math.cos(a)));}
        const rib=new T.TubeGeometry(new T.CatmullRomCurve3(pts),20,dist===slot?.075:.028,5,false);place(rib,dist===slot?roofLight:domeRib,ox,domeBase,oz);
      }
    }
    canopy(-1);canopy(1);
    const drum=stored('open rotunda collar',()=>new T.CylinderGeometry(radius+ .05,radius+.01,.38,40,1,true));
    place(drum,gardenLilac,ox,domeBase-.19,oz);place(dial(radius+.045,.057),mat.gold,ox,domeBase+.02,oz,1,1,1,0,0,-Math.PI/2);
    place(dial(radius+.02,.064),mat.limestone,ox,domeBase-.39,oz,1,1,1,0,0,-Math.PI/2);
    for(let i=0;i<8;i++){
      const a=(i+.5)*TAU/8,x=ox+Math.sin(a)*(radius-.18),z=oz+Math.cos(a)*(radius-.18);
      solid(x,5.56,z,.31,2.72,.35,mat.chalk);
      box(x,4.32,z,.54,.24,.55,mat.sand);box(x,6.92,z,.57,.21,.56,mat.sage);
    }
    const ringY=6.14,ringZ=observatoryRingZ,exit=V(west(ox),4.20,ringZ);
    place(round,mat.limestone,ox,4.224,exit.z,1.62,.046,1.62);place(dial(1.46,.025),mat.gold,ox,4.257,exit.z,1,1,1,0,0,-Math.PI/2);
    for(let i=0;i<32;i++){const a=i*TAU/32;place(cube,mat.umber,ox+Math.sin(a)*1.49,4.255,exit.z+Math.cos(a)*1.49,.02,.009,i%4?.077:.16,a,0,0,true);}
    // A fixed graduated brass dial surrounds two independently turning armillary bands.
    const brassFace=new T.MeshStandardMaterial({color:0xb78c53,roughness:.46,metalness:.28,side:T.DoubleSide});
    const enamel=new T.MeshStandardMaterial({color:0x34877d,roughness:.38,metalness:.19,emissive:0x18584d,emissiveIntensity:.24});
    place(new T.RingGeometry(1.72,1.87,80),brassFace,ox,ringY,ringZ+.018,1,1,1,0,0,0,true);
    place(dial(1.87,.045),mat.gold,ox,ringY,ringZ);
    place(dial(1.715,.025),mat.light,ox,ringY,ringZ+.026,1,1,1,0,0,0,true);
    for(let i=0;i<48;i++){
      const a=i*TAU/48,major=i%4===0,length=major?.107:.052,r=1.86-length/2;
      place(cube,major?mat.light:mat.umber,ox+r*Math.sin(a),ringY+r*Math.cos(a),ringZ+.043,
        major?.021:.012,length,.008,0,-a,0,true);
    }
    for(const s of [-1,1]){
      box(ox+s*1.20,4.33,ringZ,.36,.26,.43,mat.limestone);
      stick([ox+s*1.20,4.45,ringZ],[ox+s*1.20,4.72,ringZ],.087,mat.gold);
    }
    const meridian=new T.Mesh(dial(1.60,.044),enamel);
    const ecliptic=new T.Mesh(dial(1.47,.033),brassFace);
    meridian.name='Enamel meridian';ecliptic.name='Brass ecliptic';
    for(const band of [meridian,ecliptic]){
      band.position.set(exit.x,ringY,ringZ);band.userData.noCollision=true;band.receiveShadow=true;root.add(band);
    }
    // The two fixed axes give an oblique view of each turning circle from the approach stair.
    meridian.rotation.order=ecliptic.rotation.order='ZXY';
    meridian.rotation.set(.10,.43,-.26);ecliptic.rotation.set(.84,-.68,.36);
    const face=document.createElement('canvas');face.width=face.height=192;
    const wash=face.getContext('2d'),glaze=wash.createRadialGradient(96,96,0,96,96,94);
    for(const [stop,color] of [[0,'rgba(204,232,217,0.025)'],[.64,'rgba(179,219,203,0.05)'],[.90,'rgba(145,212,196,0.19)'],[.975,'rgba(242,220,158,0.40)'],[1,'rgba(252,226,159,0)']])glaze.addColorStop(stop,color);
    wash.fillStyle=glaze;wash.fillRect(0,0,192,192);
    // An etched constellation reads against both the bright sky and the shaded dome.
    const stars=[[40,93],[52,78],[69,81],[82,62],[89,48]];
    wash.strokeStyle='rgba(95,130,121,.45)';wash.lineWidth=.55;wash.beginPath();
    stars.forEach(([x,y],i)=>{if(i)wash.lineTo(x,y);else wash.moveTo(x,y);});wash.stroke();
    for(const [i,[x,y]] of stars.entries()){
      const r=i===2?3.3:1.8;
      wash.fillStyle='rgba(255,240,183,.92)';wash.strokeStyle='rgba(122,99,57,.67)';
      wash.beginPath();wash.moveTo(x,y-r);wash.lineTo(x+r*.28,y-r*.24);wash.lineTo(x+r,y);
      wash.lineTo(x+r*.28,y+r*.24);wash.lineTo(x,y+r);wash.lineTo(x-r*.28,y+r*.24);
      wash.lineTo(x-r,y);wash.lineTo(x-r*.28,y-r*.24);wash.closePath();wash.fill();wash.stroke();
    }
    const veilMap=new T.CanvasTexture(face);veilMap.colorSpace=T.SRGBColorSpace;disposables.push(veilMap);
    const veil=new T.Mesh(new T.PlaneGeometry(3.50,3.50),new T.MeshBasicMaterial({map:veilMap,transparent:true,opacity:.62,depthWrite:false,side:T.DoubleSide,forceSinglePass:true}));
    veil.name='Light in the observatory dial';veil.position.set(exit.x,ringY,ringZ-.02);veil.userData.noPhoto=true;root.add(veil);
    const reducedPortalMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const points=[];for(let i=0;i<32;i++){const a=random()*TAU,r=Math.sqrt(random())*1.54;points.push(r*Math.cos(a),r*Math.sin(a),random()*.12);}
    const dustGeometry=new T.BufferGeometry();dustGeometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
    const dust=new T.Points(dustGeometry,new T.PointsMaterial({color:0xffe0a3,size:.034,transparent:true,opacity:.73,depthWrite:false}));
    dust.position.set(west(ox),ringY,ringZ);dust.userData.noPhoto=true;root.add(dust);
    bench(8.12,4.20,-39.43,1.41);pottery(7.12,4.20,-38.66,.57,1);
    refractor(13.03,4.20,-37.86);
    herbBed(7.09,4.20,-35.03,.70,1.73,mat.clay,1,10);
    meadow(14.26,4.203,-39.79,.40,.96,16);trailing(13.3,4.19,-33.55,1.18,10);
    westernWing=false;
    const chapelX=-36.9,chapelY=-2.92,chapelZ=-11.1,chapelW=5.7,chapelD=9.3;
    roof(chapelX,chapelY,chapelZ,chapelW,chapelD,.26,mat.limestone,false);
    box(chapelX-chapelW*.17,chapelY-.72,chapelZ,chapelW*.54,1.21,chapelD*.61,mat.shade);
    box(chapelX+chapelW*.11,chapelY-1.12,chapelZ-chapelD*.17,chapelW*.23,1.74,chapelD*.42,mat.basalt);
    arch(-37.5,-2.92,-11.0,5.05,4.91,1.46,1.87,.64,Math.PI*.5,gardenGold,gardenLilac);
    oculus(-38.05,-.79,-7.80,1.78,4.26,.44,.70,mat.clay,Math.PI*.5);
    box(-38.05,1.375,-7.80,.89,.13,1.96,mat.limestone);
    box(-36.15,-2.62,-8.22,2.22,.60,.50,mat.sage);
    tree(-37.02,-2.92,-14.23,3.38,1);
    herbPocket(-37.38,-2.92,-14.25,.92,.47);
    // The old weather station is a single stepped courtyard, with an intake terrace below its open instrument gallery.
    roof(12.36,-2.24,-44.86,9.12,4.74,.27,mat.limestone);
    arch(12.38,-5.64,-44.55,7.64,3.13,1.44,1.16,1.27,0,mat.shade,mat.limestone);
    box(15.92,-3.79,-45.11,.66,2.77,1.94,mat.basalt);
    roof(8.79,-.84,-49.76,7.34,5.40,.26,mat.sand);
    box(8.66,-1.73,-49.71,6.58,1.40,4.67,mat.limestone);
    box(8.33,-2.85,-50.24,4.44,1.12,3.13,mat.shade);
    stairFlight(9.56,-2.24,-44.67,1.81,2.44,7,Math.PI/2);
    oculus(6.98,.97,-49.56,3.11,3.62,.91,.50,gardenLilac);
    for(const x of [9.74,11.39])for(const z of [-49.55,-51.02]){
      box(x,.86,z,.27,3.40,.30,mat.chalk);box(x,-.64,z,.42,.40,.43,mat.sand);
    }
    box(8.91,2.72,-50.25,6.11,.24,2.19,mat.limestone);
    box(8.91,2.90,-50.25,6.30,.13,2.37,gardenGold);
    for(const side of [-1,1]){
      const xx=14.08+side*2.20;
      box(xx,-1.90,-46.76,.33,.68,.33,mat.sand);
    }
    box(14.08,-2.04,-46.76,4.47,.40,.27,mat.limestone);
    herbPocket(14.33,-2.24,-46.09,1.48,.42);
    const mastX=9.9,mastZ=-50.31,vaneY=4.08;
    stick([mastX,2.96,mastZ],[mastX,4.39,mastZ],.045,mat.iron);
    stick([mastX-.83,vaneY,mastZ],[mastX+.81,vaneY,mastZ],.031,mat.gold);
    const arrowShape=new T.Shape();arrowShape.moveTo(-.39,0);arrowShape.lineTo(.14,.18);arrowShape.lineTo(.06,0);arrowShape.lineTo(.14,-.18);arrowShape.closePath();
    const arrow=new T.ExtrudeGeometry(arrowShape,{depth:.068,bevelEnabled:false});arrow.translate(0,0,-.034);normalizePlanarUV(arrow);
    place(arrow,mat.gold,mastX-.76,vaneY,mastZ);
    for(const tail of [0,.18])box(mastX+.46+tail,vaneY+.055,mastZ,.12,.31,.054,mat.gold,0,-.62);
    for(const {g,m,matrices,noCollision} of batches.values()){
      const obj=new T.InstancedMesh(g,m,matrices.length);matrices.forEach((matrix,i)=>obj.setMatrixAt(i,matrix));
      obj.instanceMatrix.needsUpdate=true;obj.castShadow=obj.receiveShadow=true;
      if(noCollision)obj.userData.noCollision=true;
      root.add(obj);
    }
    root.updateMatrixWorld(true);
    let lastShadowLift=0,shadowDirty=false;
    sliding.onBeforeRender=renderer=>{if(shadowDirty){renderer.shadowMap.needsUpdate=true;shadowDirty=false;}};
    return {
      title,hint:'Photograph the suspended lintel from the left terrace.',
      spawn,yaw:.29,pitch:-.12,exit,solids,source,sample,gap,gapTarget:gap.center,target:gap.center,
      wall,wallTarget,landscapeTarget,skyReference:landscapeTarget,shots,weightSource,weightTarget:weightSource.position,
      plate,gate,checkpoints,waypoints,exitFloor,exitRadius:1.16,group:root,
      update(seconds,dt=0){
        updateSky(seconds);
        const supply=Number(plate.pressed);
        if(current!==supply){
          const advance=Math.min(Math.abs(supply-current),Math.max(0,dt)*2.2);
          current=reducedPortalMotion?supply:current+Math.sign(supply-current)*advance;
          contacts.forEach((m,i)=>{
            const lit=T.MathUtils.smoothstep(current,i*.24,i*.24+.52);
            m.color.copy(contactRest).lerp(contactLit,lit);m.emissive.copy(contactGlow).multiplyScalar(.78*lit);
          });
        }
        const capY=plate.pressed?1.436:1.491;
        if(buttonCap.position.y!==capY)buttonCap.position.y+=Math.sign(capY-buttonCap.position.y)*Math.min(Math.abs(capY-buttonCap.position.y),Math.max(0,dt)*.28);
        const goal=gate.open?1:0;
        if(lift!==goal){
          const next=lift+Math.sign(goal-lift)*Math.min(Math.abs(goal-lift),Math.max(0,dt)*1.46);
          const bottom=gateY+3.45*next*next*(3-2*next);
          upcomingGateBounds.min.y=bottom;upcomingGateBounds.max.y=bottom+gateH;
          if(next>=lift||!isObstructed||!isObstructed(upcomingGateBounds)){
            lift=next;sliding.position.y=bottom;gateMesh.position.y=bottom+gateH/2;gateMesh.updateMatrixWorld();
            if(Math.abs(lift-lastShadowLift)>.14||lift===goal){shadowDirty=true;lastShadowLift=lift;}
          }
        }
        veil.material.opacity=.62+.38*lift;
        if(!reducedPortalMotion){
          meridian.rotation.y=.43+seconds*.080;ecliptic.rotation.y=-.68-seconds*.056;
          dust.rotation.z=seconds*.024;
        }
      },
      cleanup(){
        root.removeFromParent();scene.background=null;scene.environment=null;
        const gs=new Set(),ms=new Set();root.traverse(o=>{if(o.geometry)gs.add(o.geometry);if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>ms.add(m));if(o.isInstancedMesh)o.dispose();});
        gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());disposables.forEach(t=>t.dispose());if(sun.shadow.map)sun.shadow.map.dispose();
      }
    };
  }
  window.buildGarden=buildGarden;
})();
