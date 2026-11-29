/* The back of the instant camera faces +Z. Its open finder and ejection channel are part of the model. */
(() => {
  'use strict';
  window.createHandCamera = function createHandCamera() {
    const T=THREE, cameraBody=new T.Group();
    cameraBody.name='Instant camera';cameraBody.userData.noPhoto=true;cameraBody.renderOrder=9000;
    const finish=(color,roughness)=>new T.MeshStandardMaterial({color,roughness,metalness:.025});
    const cream=finish(0xf3e6c9,.70),graphite=finish(0x28282b,.83),lip=finish(0x514d49,.62);
    const recess=finish(0x12151a,.97),red=finish(0xc34832,.43),lens=finish(0x243b40,.19);
    const silver=finish(0xbab5a6,.43),smoke=finish(0x706f68,.65),grip=finish(0x363533,.89);
    const parts=[cream,graphite,lip,recess,red,lens,silver,smoke,grip];
    const finder={x:-.252,y:.139,half:.146,frontZ:-.150};
    const slot={x:0,y:-.194,z:-.508,width:.854};

    function outline(points){
      const shape=new T.Shape();
      points.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y));shape.closePath();return shape;
    }
    function cutSquare(shape,cx,cy,half){
      const h=new T.Path();
      h.moveTo(cx-half,cy-half);h.lineTo(cx-half,cy+half);h.lineTo(cx+half,cy+half);h.lineTo(cx+half,cy-half);h.closePath();
      shape.holes.push(h);
    }
    function mesh(g,m,name){
      const item=new T.Mesh(g,m);item.name=name;item.layers.set(29);item.renderOrder=9002;
      item.castShadow=item.receiveShadow=false;cameraBody.add(item);return item;
    }
    function extrude(s,front,back,b,m,name){
      const g=new T.ExtrudeGeometry(s,{depth:back-front,bevelEnabled:b>0,bevelSegments:2,bevelThickness:b,bevelSize:b,curveSegments:4});
      g.translate(0,0,front);return mesh(g,m,name);
    }
    function block(x,y,z,w,h,d,m,name,bevel=0){
      if(bevel){
        const s=outline([[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]]);
        const p=extrude(s,-d/2,d/2,bevel,m,name);p.position.set(x,y,z);return p;
      }
      const p=mesh(new T.BoxGeometry(w,h,d),m,name);p.position.set(x,y,z);return p;
    }
    function button(x,y,z,r,h,m,name){
      const p=mesh(new T.CylinderGeometry(r,r*1.04,h,28),m,name);p.position.set(x,y,z);return p;
    }
    function sideMold(cx,width,profile,bevel,material,name) {
      const shape=outline(profile.map(([z,y])=>[-z,y]));
      const g=new T.ExtrudeGeometry(shape,{depth:width,bevelEnabled:bevel>0,bevelSegments:2,bevelSize:bevel,bevelThickness:bevel});
      g.rotateY(Math.PI/2);g.translate(cx-width/2,0,0);return mesh(g,material,name);
    }
    function frontDial(x,y,z,r,d,m,name) {
      const p=button(x,y,z,r,d,m,name);p.rotation.x=-Math.PI/2;return p;
    }
    function ribs(w,h,d,positions,material,name) {
      const batch=new T.InstancedMesh(new T.BoxGeometry(w,h,d),material,positions.length);
      const matrix=new T.Matrix4();
      positions.forEach(([x,y,z],i)=>batch.setMatrixAt(i,matrix.makeTranslation(x,y,z)));
      batch.name=name;batch.layers.set(29);batch.renderOrder=9002;cameraBody.add(batch);
    }
    // The taller shoulder is pierced all the way through. A thin far rim, rather than a picture or a glass pane,
    // defines the square the player will photograph. The rear opening is deliberately a little wider.
    const shell=outline([[-.482,-.116],[.452,-.116],[.472,-.086],[.472,.283],[.426,.332],[-.442,.332],[-.482,.295]]);
    cutSquare(shell,finder.x,finder.y,.179);extrude(shell,-.126,.141,.013,cream,'Ivory optical housing');
    const surround=(cx,cy,hw,hh,cut)=>{const s=outline([[cx-hw,cy-hh],[cx+hw,cy-hh],[cx+hw,cy+hh],[cx-hw,cy+hh]]);cutSquare(s,cx,cy,cut);return s;};
    extrude(surround(finder.x,finder.y,.185,.185,finder.half),finder.frontZ,-.126,0,graphite,'Front finder aperture');
    // The bore, rolled rear lip and its seating flange are one molded part.
    // Their contours never cross the inner aperture or one another.
    const sections=[
      [-.150,.1466,.0008],[-.139,.1473,.0021],[-.113,.1491,.0042],
      [-.104,.1503,.0052],[-.080,.1510,.0068],[-.015,.1534,.0093],
      [.052,.1556,.0114],[.110,.1575,.0134],[.143,.1590,.0145],
      [.154,.1599,.0150],[.160,.1612,.0156],[.163,.1627,.0161],
      [.164,.1646,.0168],[.164,.1772,.0196],[.163,.1792,.0207],
      [.160,.1809,.0219],[.154,.1815,.0221],[.146,.1813,.0221]
    ];
    const wallPos=[],wallNormals=[],wallUV=[],wallIndex=[],steps=10,loopSize=4*(steps+1);
    sections.forEach(([z,h,r],i)=>{
      const [z0,h0,r0]=sections[Math.max(0,i-1)],[z1,h1,r1]=sections[Math.min(sections.length-1,i+1)];
      for(let side=0;side<4;side++)for(let j=0;j<=steps;j++){
        const angle=side*Math.PI/2+j*Math.PI/(2*steps),sx=side===0||side===3?1:-1,sy=side<2?1:-1;
        const nx=Math.cos(angle),ny=Math.sin(angle),dr=r1-r0,dh=h1-h0;
        wallPos.push(finder.x+sx*(h-r)+r*nx,finder.y+sy*(h-r)+r*ny,z);
        const normal=new T.Vector3(-(z1-z0)*nx,-(z1-z0)*ny,(dh-dr)*(sx*nx+sy*ny)+dr).normalize();
        wallNormals.push(normal.x,normal.y,normal.z);
        wallUV.push((side+.10*j/steps)*3.,z*7.3);
      }
      if(i<sections.length-1)for(let j=0;j<loopSize;j++){
        const a=i*loopSize+j,b=i*loopSize+(j+1)%loopSize,c=a+loopSize,d=b+loopSize;
        wallIndex.push(a,c,b,b,c,d);
      }
    });
    const tunnel=new T.BufferGeometry();tunnel.setAttribute('position',new T.Float32BufferAttribute(wallPos,3));
    tunnel.setAttribute('uv',new T.Float32BufferAttribute(wallUV,2));tunnel.setIndex(wallIndex);
    tunnel.setAttribute('normal',new T.Float32BufferAttribute(wallNormals,3));
    const grainBytes=new Uint8Array(96*96*4);let seed=29861;
    for(let i=0;i<grainBytes.length;i+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const v=seed/4294967296;grainBytes[i]=grainBytes[i+1]=grainBytes[i+2]=Math.round(185+v*66);grainBytes[i+3]=255;}
    const grain=new T.DataTexture(grainBytes,96,96,T.RGBAFormat);grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.generateMipmaps=true;grain.minFilter=T.LinearMipmapLinearFilter;grain.magFilter=T.LinearFilter;grain.needsUpdate=true;
    const eyecup=finish(0x46454c,.88);eyecup.bumpMap=grain;eyecup.bumpScale=.000055;parts.push(eyecup);
    mesh(tunnel,eyecup,'Molded finder eyecup');
    // A two-piece wedge runs from the upright optical head to the rollers
    // at the nose. Its dark cleft is open across the entire width of the film.
    sideMold(0,1.01,[[-.512,-.224],[-.486,-.304],[-.424,-.344],[.259,-.344],[.306,-.287],[.30,-.208],[-.44,-.203]],.014,graphite,'Molded film pack');
    sideMold(0,1.02,[[-.504,-.173],[-.500,-.144],[-.441,-.118],[-.175,-.046],[.167,-.037],[.285,-.082],[.298,-.169],[.235,-.193],[-.441,-.180]],.013,cream,'Sloping ivory clamshell');
    sideMold(0,.958,[[-.387,-.206],[-.38,-.168],[.27,-.158],[.292,-.22]],.004,recess,'Film cartridge seam');
    block(0,-.196,-.449,.877,.064,.014,recess,'Dark roller channel');
    block(0,-.219,-.512,.865,.014,.019,lip,'Lower feed rail',.003);
    block(0,-.169,-.510,.865,.012,.017,lip,'Upper feed rail',.003);
    for(const side of [-1,1]) {
      block(side*.472,-.194,-.486,.080,.048,.050,graphite,'Slot end cap',.007);
      sideMold(side*.507,.010,[[-.394,-.264],[-.345,-.302],[.205,-.302],[.245,-.264],[.235,-.226],[-.374,-.229]],.004,grip,'Pebbled grip');
      sideMold(side*.492,.007,[[-.077,-.065],[.109,-.065],[.123,-.039],[.123,.223],[.099,.252],[-.068,.252],[-.082,.231]],.004,grip,'Side leatherette');
      for(const z of [-.28,.17]){
        const screw=button(side*.514,-.261,z,.013,.006,silver,'Grip screw');screw.rotation.z=Math.PI/2;
      }
    }
    grip.map=grain;grip.bumpMap=grain;grip.bumpScale=.0022;
    cream.bumpMap=grain;cream.bumpScale=.00035;
    block(0,-.112,-.094,.900,.025,.110,graphite,'Folding head gasket',.003);
    // Dark offset taking lens, cold ribbed flash cover and shutter. The flash
    // cover is unlit plastic, including during exposure.
    block(.221,.045,-.145,.353,.311,.022,graphite,'Lens panel',.014);
    frontDial(.225,.047,-.174,.152,.052,recess,'Lens barrel');
    frontDial(.225,.047,-.202,.140,.029,lip,'Focusing collar');
    frontDial(.225,.047,-.219,.117,.021,recess,'Inner barrel');
    frontDial(.225,.047,-.232,.087,.008,lens,'Objective glass');
    const rim=mesh(new T.TorusGeometry(.131,.0036,6,48),silver,'Objective trim');rim.position.set(.225,.047,-.219);
    const glassCanvas=document.createElement('canvas');glassCanvas.width=glassCanvas.height=192;
    const glassPaint=glassCanvas.getContext('2d'),coating=glassPaint.createRadialGradient(82,68,4,96,96,99);
    coating.addColorStop(0,'#4e6067');coating.addColorStop(.34,'#293e43');coating.addColorStop(.62,'#15242e');
    coating.addColorStop(.74,'#3d424b');coating.addColorStop(.82,'#141e25');coating.addColorStop(1,'#101619');
    glassPaint.fillStyle=coating;glassPaint.fillRect(0,0,192,192);
    glassPaint.strokeStyle='rgba(161,187,178,.34)';glassPaint.lineWidth=3;glassPaint.beginPath();glassPaint.arc(96,96,66,3.5,4.8);glassPaint.stroke();
    const coatingMap=new T.CanvasTexture(glassCanvas);coatingMap.colorSpace=T.SRGBColorSpace;
    const coatingMat=finish(0xf0f2f0,.34);coatingMat.map=coatingMap;parts.push(coatingMat);
    const coated=mesh(new T.CircleGeometry(.080,42),coatingMat,'Coated optical surface');coated.position.set(.225,.047,-.238);coated.rotation.y=Math.PI;
    frontDial(-.160,-.070,-.154,.040,.015,recess,'Shutter collar');
    frontDial(-.160,-.070,-.168,.031,.022,red,'Vermilion shutter');
    block(.237,.257,-.146,.327,.097,.025,graphite,'Flash surround',.008);
    block(.237,.257,-.165,.304,.076,.012,smoke,'Unlit prism window',.004);
    ribs(.004,.065,.004,Array.from({length:18},(_,i)=>[.099+i*.0163,.257,-.174]),silver,'Flash prism ribbing');
    const plateCanvas=document.createElement('canvas');plateCanvas.width=384;plateCanvas.height=128;
    const platePaint=plateCanvas.getContext('2d');platePaint.fillStyle='#353331';platePaint.fillRect(0,0,384,128);
    platePaint.fillStyle='#e9e4d1';platePaint.font='600 35px Arial, sans-serif';platePaint.fillText('STILLFRAME',12,50);
    platePaint.fillStyle='#aaa695';platePaint.fillRect(251,15,2,46);platePaint.font='25px monospace';platePaint.fillText('SF–01',268,48);
    const spectrum=['#b44740','#cd7947','#e3b952','#6fa189','#54839d'];
    spectrum.forEach((color,i)=>{
      platePaint.fillStyle=color;const x=Math.round(i*384/spectrum.length);
      platePaint.fillRect(x,88,Math.round((i+1)*384/spectrum.length)-x,40);
    });
    const labelMap=new T.CanvasTexture(plateCanvas);labelMap.colorSpace=T.SRGBColorSpace;labelMap.anisotropy=4;
    const nameplate=finish(0xffffff,.72);nameplate.map=labelMap;parts.push(nameplate);
    function badgeGeometry(w,h){
      const g=new T.PlaneGeometry(w,h),uv=g.attributes.uv;
      for(let i=0;i<uv.count;i++)uv.setY(i,1-(1-uv.getY(i))*76/128);
      return g;
    }
    // One continuous enamel stripe follows the body from rear to film hood.
    // Its five colors share the nameplate atlas and draw call.
    const ribbonPath=[[-.072,.157],[.323,.157],[.340,.151],[.347,.138],[.347,-.121],
      [.342,-.134],[.330,-.142],[-.028,-.142],[-.030,-.175],[-.103,-.441],[-.121,-.478]];
    const ribbonPos=[],ribbonUV=[],ribbonIndex=[];
    ribbonPath.forEach(([y,z],i)=>{
      ribbonPos.push(-.043,y,z,.033,y,z);ribbonUV.push(.002,.15,.998,.15);
      if(i){const k=(i-1)*2;ribbonIndex.push(k,k+1,k+2,k+2,k+1,k+3);}
    });
    const ribbon=new T.BufferGeometry();
    ribbon.setAttribute('position',new T.Float32BufferAttribute(ribbonPos,3));
    ribbon.setAttribute('uv',new T.Float32BufferAttribute(ribbonUV,2));ribbon.setIndex(ribbonIndex);ribbon.computeVertexNormals();
    mesh(ribbon,nameplate,'Enamel spectrum stripe');
    const label=mesh(badgeGeometry(.287,.057),nameplate,'Film hood nameplate');
    label.position.set(.222,-.078,-.32);label.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(
      new T.Vector3(-1,0,0),new T.Vector3(0,.261,.965).normalize(),new T.Vector3(0,.965,-.261).normalize()));
    block(.235,.071,.152,.322,.212,.008,grip,'Rear thumb grip',.011);
    ribs(.011,.152,.006,Array.from({length:11},(_,i)=>[.115+.024*i,.072,.162]),lip,'Thumb grip fluting');
    const rearBadge=mesh(badgeGeometry(.255,.051),nameplate,'Rear model badge');
    rearBadge.position.set(.224,.246,.157);
    block(0,-.231,.306,.804,.087,.018,graphite,'Film door backplate',.006);
    block(.247,-.228,.323,.173,.041,.018,grip,'Film door catch',.004);
    ribs(.006,.030,.004,Array.from({length:7},(_,i)=>[.195+i*.017,-.228,.335]),lip,'Catch fluting');
    for(const side of [-1,1]){
      const screw=frontDial(side*.349,-.232,.318,.011,.006,smoke,'Rear plate screw');
      screw.rotation.x=Math.PI/2;
      block(side*.349,-.232,.323,.012,.002,.001,recess,'Screw slot');
    }
    block(0,-.267,-.510,.71,.029,.006,recess,'Film door inset',.004);
    button(.378,.344,.053,.056,.014,graphite,'Exposure dial');
    button(.378,.356,.053,.040,.010,lip,'Exposure wheel');
    block(.368,.363,.051,.038,.004,.006,cream,'Exposure index');

    // The viewmodel occupies a narrow range at the front of the depth buffer. Its own edges and slot
    // still occlude one another, while a close wall cannot cut a hole in the camera.
    const viewDepth='gl_Position.z=.08*gl_Position.z-.92*gl_Position.w;';
    for(const m of parts){
      m.onBeforeCompile=shader=>{
        shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n'+viewDepth);
        if(m===eyecup){
          shader.vertexShader='varying vec3 cupPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncupPoint=position;');
          shader.fragmentShader='varying vec3 cupPoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',[
            '#include <color_fragment>','float relief=smoothstep(-.148,.145,cupPoint.z);',
            'diffuseColor.rgb*=mix(vec3(.29,.32,.43),vec3(.90,.94,1.),relief);',
            'float rimlight=exp(-pow((cupPoint.z+.118)*78.,2.))*.12+exp(-pow((cupPoint.z-.077)*66.,2.))*.08;',
            'diffuseColor.rgb+=vec3(.14,.16,.20)*rimlight;'
          ].join('\n'));
        }
      };
      m.customProgramCacheKey=()=>m===eyecup?'stillframe-rubber-cup':'stillframe-hand-depth';
    }
    // Fixed molded pieces share a small number of finishes. Batch by finish
    // once, including the tiny instanced ribs, so a handheld camera costs only
    // one draw per material instead of one per screw and housing component.
    const hardware=new T.Group(),batches=new Map(),partMatrix=new T.Matrix4(),instanceMatrix=new T.Matrix4();
    for(const part of [...cameraBody.children]){
      const list=batches.get(part.material)||[];batches.set(part.material,list);
      part.updateMatrix();
      for(let i=0;i<(part.isInstancedMesh?part.count:1);i++){
        partMatrix.copy(part.matrix);
        if(part.isInstancedMesh){part.getMatrixAt(i,instanceMatrix);partMatrix.multiply(instanceMatrix);}
        const g=part.geometry.index?part.geometry.toNonIndexed():part.geometry.clone();
        list.push(g.applyMatrix4(partMatrix));
      }
      cameraBody.remove(part);part.geometry.dispose();if(part.isInstancedMesh)part.dispose();
    }
    for(const [material,list] of batches){
      const g=new T.BufferGeometry();
      for(const key of ['position','normal','uv']){
        const size=key==='uv'?2:3,values=new Float32Array(list.reduce((sum,part)=>sum+part.attributes[key].count*size,0));
        let at=0;for(const part of list){values.set(part.attributes[key].array,at);at+=part.attributes[key].count*size;}
        g.setAttribute(key,new T.BufferAttribute(values,size));
      }
      list.forEach(part=>part.dispose());hardware.add(mesh(g,material,'Camera finish'));
    }
    cameraBody.add(hardware);
    // Ink on the finder shares its motion, perspective and occlusion even below eye level.
    const counterCanvas=document.createElement('canvas');counterCanvas.width=256;counterCanvas.height=64;
    const counterPaint=counterCanvas.getContext('2d'),counterMap=new T.CanvasTexture(counterCanvas);
    counterMap.colorSpace=T.SRGBColorSpace;counterMap.anisotropy=4;
    const inkPos=[],inkUV=[],inkIndices=[],inkZ=.1653;
    function inkQuad(points,u0,v0,u1,v1){
      const start=inkPos.length/3;
      for(const [x,y,z] of points)inkPos.push(finder.x+x,finder.y+y,z);
      inkUV.push(u0,v0,u1,v0,u1,v1,u0,v1);inkIndices.push(start,start+1,start+2,start,start+2,start+3);
    }
    // The marks follow the two inner walls of the bore, just past the glass.
    function boreTick(side,x0,z0,x1,z1){
      const height=z=>side*(.1510+.0024*(z+.080)/.065-.00035);
      inkQuad([[x0,height(z0),z0],[x1,height(z0),z0],[x1,height(z1),z1],[x0,height(z1),z1]],.968,.5,.968,.5);
    }
    for(const sx of [-1,1])for(const sy of [-1,1]){
      const end=sx*.141,left=Math.min(end,sx*.128);
      boreTick(sy,left,-.049,left+.013,-.044);
      boreTick(sy,end-.00048,-.076,end+.00048,-.044);
    }
    inkQuad([[-.145,.162,inkZ],[-.077,.162,inkZ],[-.077,.180,inkZ],[-.145,.180,inkZ]],0,0,.86,1);
    const inkGeo=new T.BufferGeometry();
    inkGeo.setAttribute('position',new T.Float32BufferAttribute(inkPos,3));
    inkGeo.setAttribute('uv',new T.Float32BufferAttribute(inkUV,2));inkGeo.setIndex(inkIndices);
    const inkMat=new T.MeshBasicMaterial({map:counterMap,side:T.DoubleSide,transparent:true,depthWrite:false,toneMapped:false});
    inkMat.forceSinglePass=true;
    inkMat.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n'+viewDepth);
    };
    const markings=new T.Mesh(inkGeo,inkMat);markings.name='Finder inscriptions';
    markings.layers.set(29);markings.renderOrder=9003;hardware.add(markings);
    cameraBody.userData.setExposureCount=completed=>{
      const label='EXP. '+String(completed+1).padStart(2,'0');
      if(markings.userData.label===label)return;
      counterPaint.clearRect(0,0,256,64);counterPaint.fillStyle='#d9d1b9';
      counterPaint.font='bold 52px "Courier New", monospace';
      counterPaint.fillText(label,4,50,210);counterPaint.fillRect(241,17,14,30);
      markings.userData.label=label;counterMap.needsUpdate=true;
    };
    cameraBody.userData.setExposureCount(0);
    // In the optical pass, preserve the world pixels seen through the actual
    // opening. This depth-only surface travels with the molded finder rim.
    const glass=new T.MeshBasicMaterial({colorWrite:false,side:T.DoubleSide});
    glass.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n'+viewDepth);
    };
    const aperture=new T.Mesh(new T.PlaneGeometry(2*finder.half,2*finder.half),glass);
    aperture.position.set(finder.x,finder.y,finder.frontZ);
    aperture.layers.set(29);aperture.renderOrder=9003;aperture.visible=false;
    hardware.add(aperture);
    const rows=12,paperGeo=new T.BufferGeometry(),coords=new Float32Array((rows+1)*6),uv=new Float32Array((rows+1)*4),indices=[];
    for(let i=0;i<rows;i++){const j=i*2;indices.push(j,j+2,j+1,j+1,j+2,j+3);}
    paperGeo.setAttribute('position',new T.BufferAttribute(coords,3).setUsage(T.DynamicDrawUsage));
    paperGeo.setAttribute('uv',new T.BufferAttribute(uv,2).setUsage(T.DynamicDrawUsage));paperGeo.setIndex(indices);
    const paperMat=new T.ShaderMaterial({
      side:T.DoubleSide,uniforms:{exposure:{value:null},encoded:{value:1},flattened:{value:0}},
      vertexShader:[
        'varying vec2 sampleUV;varying float slotShadow;',
        'void main(){sampleUV=uv;slotShadow=smoothstep(.505,.60,abs(position.z));vec4 mvPosition=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;',
        viewDepth,'}'
      ].join('\n'),
      fragmentShader:[
        'uniform sampler2D exposure;uniform float encoded,flattened;varying vec2 sampleUV;varying float slotShadow;',
        'void main(){vec3 c=texture2D(exposure,sampleUV).rgb;',
        'if(encoded>.5)c=mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045),c));',
        'float grey=dot(c,vec3(.2126,.7152,.0722));c=gl_FrontFacing?vec3(grey):mix(vec3(.80,.79,.76),vec3(grey),flattened);',
        'gl_FragColor=vec4(c*mix(.90+.10*slotShadow,1.,flattened),1.);',
        '#include <colorspace_fragment>','}'
      ].join('\n')
    });
    const paper=mesh(paperGeo,paperMat,'Developing exposure');paper.visible=false;paper.frustumCulled=false;
    const clamp=n=>Math.min(1,Math.max(0,n));
    const smooth=n=>{const t=clamp(n);return t*t*t*(10+t*(-15+6*t));};
    const shoulder=new T.Vector3(),raised=new T.Vector3(),printing=new T.Vector3(),stowed=new T.Vector3();
    // The objective points into the garden at the hip and at the eye. Only
    // when feeding a sheet do the wrists roll the film slot toward the player.
    const restQ=new T.Quaternion().setFromEuler(new T.Euler(.14,.17,-.073,'YXZ'));
    const printQ=new T.Quaternion().setFromEuler(new T.Euler(-.63,2.42,-.068,'YXZ'));
    const downQ=new T.Quaternion().setFromEuler(new T.Euler(-.83,2.18,-.15,'YXZ'));
    const straight=new T.Quaternion(),dockMatrix=new T.Matrix4(),bodyInverse=new T.Matrix4();
    const vertex=new T.Vector3(),destination=new T.Vector3(),unitScale=new T.Vector3();
    const paperDepth=.84,printPosition=new T.Vector3(),printRotation=new T.Quaternion(),turn=new T.Quaternion();
    const printMatrix=new T.Matrix4(),restingPaper=new T.Quaternion().setFromEuler(new T.Euler(-.11,.21,.13,'ZYX'));
    const zAxis=new T.Vector3(0,0,1);
    const coarse=window.matchMedia('(pointer: coarse)');
    let dockScale=.5,paperSide=.4,halfHeight=.54,halfWidth=.82,carrySide=.3,carryX=-.44,carryY=-.18;
    const lastHold={texture:null};
    function printPose(lift,equip,angle){
      const rest=1-lift,stow=1-equip;
      printPosition.set(carryX*rest-halfWidth*.54*stow,carryY*rest-halfHeight*.88*stow,-paperDepth);
      printRotation.copy(restingPaper).slerp(straight,lift).multiply(turn.setFromAxisAngle(zAxis,-angle*Math.PI/180));
      printMatrix.compose(printPosition,printRotation,unitScale.setScalar(T.MathUtils.lerp(carrySide,paperSide,lift)));
    }
    function surface(texture,flat){
      paperMat.uniforms.exposure.value=texture;
      paperMat.uniforms.encoded.value=texture?.colorSpace===T.SRGBColorSpace?0:1;
      paperMat.uniforms.flattened.value=flat;
    }
    cameraBody.userData.setEjection=(texture,progress=0)=>{
      const fed=smooth((progress-.215)/.415),lift=smooth((progress-.64)/.305);
      lastHold.texture=null;paper.visible=!!texture&&fed>.0005;surface(texture,lift);
      if(!texture)return;
      const width=slot.width-.02;
      bodyInverse.copy(cameraBody.matrix).invert();
      dockMatrix.compose(printing,printQ,unitScale.setScalar(dockScale));
      printPose(0,1,0);
      for(let i=0;i<=rows;i++){
        const s=i/rows*fed,v=fed-s;
        for(let j=0;j<2;j++){
          const at=i*2+j,u=j;
          vertex.set(slot.x+(.5-u)*width,slot.y+width*(.19*s+.12*s*s),slot.z-width*.958*s);
          if(lift>0){
            vertex.applyMatrix4(dockMatrix);
            destination.set(u-.5,v-.5,0).applyMatrix4(printMatrix);
            vertex.lerp(destination,lift);vertex.y+=.053*Math.sin(Math.PI*lift);
            vertex.applyMatrix4(bodyInverse);
          }
          coords[3*at]=vertex.x;coords[3*at+1]=vertex.y;coords[3*at+2]=vertex.z;
          uv[2*at]=u;uv[2*at+1]=v;
        }
      }
      paperGeo.attributes.position.needsUpdate=paperGeo.attributes.uv.needsUpdate=true;
    };
    cameraBody.userData.setHeld=(texture,lift,equip,angle)=>{
      cameraBody.visible=equip>.001;paper.visible=cameraBody.visible;
      if(texture===lastHold.texture&&lift===lastHold.lift&&equip===lastHold.equip&&angle===lastHold.angle&&
        halfWidth===lastHold.width&&halfHeight===lastHold.height&&paperSide===lastHold.side&&
        carryX===lastHold.x&&carryY===lastHold.y)return;
      lastHold.texture=texture;lastHold.lift=lift;lastHold.equip=equip;lastHold.angle=angle;
      lastHold.width=halfWidth;lastHold.height=halfHeight;lastHold.side=paperSide;
      lastHold.x=carryX;lastHold.y=carryY;
      surface(texture,1);printPose(lift,equip,angle);
      for(let i=0;i<=rows;i++)for(let j=0;j<2;j++){
        const at=i*2+j,u=j,v=1-i/rows;
        vertex.set(u-.5,v-.5,0).applyMatrix4(printMatrix);
        coords[3*at]=vertex.x;coords[3*at+1]=vertex.y;coords[3*at+2]=vertex.z;
        uv[at*2]=u;uv[at*2+1]=v;
      }
      paperGeo.attributes.position.needsUpdate=paperGeo.attributes.uv.needsUpdate=true;
    };
    cameraBody.userData.setPose=({aim=0,equip=1,bob=0,aspect=1,height=window.innerHeight,fov=65,tangent=.30,eject=null,holding=false}={})=>{
      const a=clamp(aim),lift=clamp(equip),depth=1.02,half=depth*Math.tan(T.MathUtils.degToRad(fov*.5)),right=half*aspect;
      const portrait=clamp((1.2-aspect)/.6);
      halfHeight=paperDepth*half/depth;halfWidth=halfHeight*aspect;
      paperSide=2*paperDepth*tangent;hardware.visible=!holding;
      // Leave room for the entire diagonal while turning a print. On a short
      // touch screen the sheet sits just to the right of the movement stick.
      const units=2*halfHeight/Math.max(1,height),wideTouch=coarse.matches&&aspect>1.36;
      carrySide=Math.min(.70*paperSide,.61*halfWidth);
      const radius=.82*carrySide;
      const left=wideTouch?120:T.MathUtils.clamp(height*aspect*.036,15,44);
      const bottom=wideTouch?22:coarse.matches?126:height*aspect>650?68:20;
      carryX=Math.max(-halfWidth*(aspect<1?.47:.54),-halfWidth+left*units+radius);
      carryY=Math.max(-halfHeight*.36,-halfHeight+bottom*units+radius);
      if(holding){
        cameraBody.position.set(0,0,0);cameraBody.quaternion.identity();cameraBody.scale.setScalar(1);
        cameraBody.updateMatrix();return;
      }
      const baseScale=Math.min(right*.68,half*.70),eyeScale=.86,activePrint=eject!==null&&Number.isFinite(eject);
      shoulder.set(right*(aspect<1?.41:.54),half*(-.35-1.52*(1-lift))+bob*(1-a),-depth);
      const eyeDepth=finder.half*eyeScale/Math.max(.035,tangent);
      raised.set(-finder.x*eyeScale,-finder.y*eyeScale,-eyeDepth-finder.frontZ*eyeScale);
      cameraBody.position.copy(shoulder).lerp(raised,a);
      cameraBody.position.y+=Math.sin(Math.PI*a)*half*.065;
      cameraBody.quaternion.copy(restQ).slerp(straight,a);
      let scale=T.MathUtils.lerp(baseScale,eyeScale,a);
      if(activePrint){
        const dock=smooth(eject/.29),stow=smooth((eject-.65)/.29);
        dockScale=Math.min(right*.87,half*(.64+.20*portrait));
        printing.set(right*(aspect<1?.07:.14),half*(.04-.31*portrait),-depth*1.17);
        stowed.set(printing.x+right*.19,-half*1.87,-depth*1.12);
        cameraBody.position.copy(raised).lerp(printing,dock).lerp(stowed,stow);
        cameraBody.quaternion.copy(straight).slerp(printQ,dock).slerp(downQ,stow);
        scale=T.MathUtils.lerp(eyeScale,dockScale,dock);
      }
      cameraBody.scale.setScalar(scale);cameraBody.visible=lift>.005||activePrint;
      cameraBody.updateMatrix();
    };
    cameraBody.userData.finder={center:new T.Vector3(finder.x,finder.y,finder.frontZ),halfSize:finder.half,aperture};
    cameraBody.userData.slot={center:new T.Vector3(slot.x,slot.y,slot.z),width:slot.width};
    cameraBody.layers.set(29);return cameraBody;
  };
})();
