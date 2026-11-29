/* First-person movement and perspective photograph projection. */
(function () {
  'use strict';
  const T = window.THREE;
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const EYE = 1.57, RADIUS = 0.23, STEP = 0.39;
  const LIFE_SIZE_DEPTH=20,MAX_PRINT_DEPTH=36,MIN_PRINT_DEPTH=8;
  // Homogeneous w grows beyond the working distance. Each vertex stays on
  // its original shutter ray, and planes and straight edges remain planes and lines.
  const farProjection=new T.Matrix4();
  farProjection.elements[11]=-1/MAX_PRINT_DEPTH;
  farProjection.elements[15]=1-LIFE_SIZE_DEPTH/MAX_PRINT_DEPTH;
  function printDepth(d) {
    return d<=LIFE_SIZE_DEPTH?d:MAX_PRINT_DEPTH*d/(d+MAX_PRINT_DEPTH-LIFE_SIZE_DEPTH);
  }
  function printLayout(records) {
    if(!records.length)return {reach:MIN_PRINT_DEPTH,miniature:null};
    // Where open air separates the last landmark from the foreground, shrink
    // its entire assembly about the shutter. Its stair runs, arches and columns
    // retain the same proportions and still line up with their photographed pixels.
    const ordered=records.slice().sort((a,b)=>a.bounds.min.z-b.bounds.min.z);
    const farthest=-ordered[0].bounds.min.z;
    let front=Infinity,foregroundBack=0,subjectBack=0;
    for(const rec of ordered){
      const back=-rec.bounds.min.z;
      if(subjectBack && front-back>3){foregroundBack=back;break;}
      front=Math.min(front,-rec.bounds.max.z);
      if(!rec.backdrop)subjectBack=Math.max(subjectBack,back);
    }
    let miniature=null;
    if(subjectBack && front>LIFE_SIZE_DEPTH){
      const scale=Math.max(printDepth(farthest)/farthest,(printDepth(foregroundBack)+.75)/front);
      if(scale*farthest<MAX_PRINT_DEPTH-.15)miniature={front,scale};
    }
    const project=d=>miniature && d>=front ? d*miniature.scale : printDepth(d);
    // A short sky-only cut stays useful for the wall. Give distant subjects
    // room for parallax without adding more sky each time a backdrop is copied.
    const skyRoom=4.8*T.MathUtils.smoothstep(subjectBack,LIFE_SIZE_DEPTH,LIFE_SIZE_DEPTH+8);
    const reach=clamp(Math.max(project(farthest)+.09,project(subjectBack)+skyRoom),MIN_PRINT_DEPTH,MAX_PRINT_DEPTH);
    return {reach,miniature};
  }
  const HEIGHT = EYE + .13, WALK_NORMAL = .62, JUMP_SPEED = 4.6;
  const SOLID_FACES = new WeakMap();
  const INTACT = Symbol('intact mesh');
  const clamp = T.MathUtils.clamp;
  const closest = V(), endpoint = V();
  function axisAlignedBox(mesh) {
    if (mesh.geometry.type !== 'BoxGeometry') return false;
    const m = mesh.matrixWorld.elements;
    if ([1,2,4,6,8,9].some(i => Math.abs(m[i]) > 1e-6)) return false;
    const pos = mesh.geometry.attributes.position, box = mesh.geometry.boundingBox;
    const onEdge = (v, lo, hi) => Math.abs(v-lo) < 1e-5 || Math.abs(v-hi) < 1e-5;
    for (let i = 0; i < pos.count; ++i) {
      if (!onEdge(pos.getX(i),box.min.x,box.max.x) || !onEdge(pos.getY(i),box.min.y,box.max.y) ||
          !onEdge(pos.getZ(i),box.min.z,box.max.z)) return false;
    }
    return true;
  }
  function facesOf(mesh) {
    let faces = SOLID_FACES.get(mesh);
    if (faces) return faces;
    faces = [];
    const geo = mesh.geometry, pos = geo.attributes.position, index = geo.index;
    const count = index ? index.count : pos.count;
    const vertex = i => V().fromBufferAttribute(pos,index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
    for (let i = 0; i + 2 < count; i += 3) {
      const tri = new T.Triangle(vertex(i),vertex(i+1),vertex(i+2));
      const normal = tri.getNormal(V());
      if (normal.lengthSq() < .5) continue;
      faces.push({tri,normal,box:new T.Box3().setFromPoints([tri.a,tri.b,tri.c])});
    }
    SOLID_FACES.set(mesh,faces);
    return faces;
  }
  function overFace(tri,x,z) {
    const side = (a,b) => (b.x-a.x)*(z-a.z)-(b.z-a.z)*(x-a.x);
    const ab=side(tri.a,tri.b), bc=side(tri.b,tri.c), ca=side(tri.c,tri.a);
    return (ab>=-1e-8 && bc>=-1e-8 && ca>=-1e-8) || (ab<=1e-8 && bc<=1e-8 && ca<=1e-8);
  }
  function planeHeight(face,x,z) {
    const a=face.tri.a,n=face.normal;
    return a.y - (n.x*(x-a.x)+n.z*(z-a.z))/n.y;
  }
  // Highest contact of a rounded foot with a finite edge. Project into XZ,
  // then account for the edge's slope and the curved sole within that circle.
  function edgeSurface(a,b,x,z,sign) {
    const dx=b.x-a.x, dz=b.z-a.z, dy=sign*(b.y-a.y), h2=dx*dx+dz*dz;
    const ax=x-a.x, az=z-a.z;
    let t=0;
    if (h2>1e-12) {
      const t0=(ax*dx+az*dz)/h2, px=ax-dx*t0, pz=az-dz*t0;
      const room=RADIUS*RADIUS-px*px-pz*pz;
      if (room<0) return -Infinity;
      t=clamp(t0+dy*Math.sqrt(room/(h2*(h2+dy*dy))),0,1);
    } else t=dy>0?1:0;
    const rx=ax-dx*t,rz=az-dz*t, inside=RADIUS*RADIUS-rx*rx-rz*rz;
    return inside<0 ? -Infinity : sign*a.y+dy*t+Math.sqrt(inside)-RADIUS;
  }
  function faceSurface(face,x,z,sign) {
    const t=face.tri,n=face.normal;
    if (overFace(t,x-RADIUS*n.x,z-RADIUS*n.z)) {
      return sign*planeHeight(face,x,z)+RADIUS*(1/(n.y*sign)-1);
    }
    return Math.max(edgeSurface(t.a,t.b,x,z,sign),edgeSurface(t.b,t.c,x,z,sign),edgeSurface(t.c,t.a,x,z,sign));
  }
  function outsideFootprint(box,x,z) {
    return x < box.min.x-RADIUS || x > box.max.x+RADIUS || z < box.min.z-RADIUS || z > box.max.z+RADIUS;
  }
  function boxHorizontalDistance(box,x,z) {
    const dx=x-clamp(x,box.min.x,box.max.x),dz=z-clamp(z,box.min.z,box.max.z);
    return dx*dx+dz*dz;
  }
  function edgeAxisDistance(a,b,x,z,low,high) {
    const dx=b.x-a.x,dz=b.z-a.z,len=dx*dx+dz*dz;
    if (len<1e-12) {
      const dy=Math.max(low-Math.max(a.y,b.y),Math.min(a.y,b.y)-high,0);
      return (a.x-x)**2+(a.z-z)**2+dy*dy;
    }
    const t=clamp(((x-a.x)*dx+(z-a.z)*dz)/len,0,1), y=a.y+(b.y-a.y)*t;
    if (y>=low && y<=high) return (a.x+t*dx-x)**2+(a.z+t*dz-z)**2;
    const va=(a.x-x)**2+(a.z-z)**2+(a.y-clamp(a.y,low,high))**2;
    const vb=(b.x-x)**2+(b.z-z)**2+(b.y-clamp(b.y,low,high))**2;
    return Math.min(va,vb);
  }
  function axisDistance(face,x,z,low,high) {
    const t=face.tri;
    if (Math.abs(face.normal.y)>1e-7 && overFace(t,x,z)) {
      const y=planeHeight(face,x,z);
      if(y>=low && y<=high) return 0;
    }
    let best=Infinity;
    for (const y of [low,high]) {
      endpoint.set(x,y,z);t.closestPointToPoint(endpoint,closest);
      best=Math.min(best,endpoint.distanceToSquared(closest));
    }
    return Math.min(best,edgeAxisDistance(t.a,t.b,x,z,low,high),edgeAxisDistance(t.b,t.c,x,z,low,high),
      edgeAxisDistance(t.c,t.a,x,z,low,high));
  }
  function bounds(mesh) {
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    return mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
  }
  // Stamped scenes can add hundreds of colliders. Walking and gravity only
  // visit the four-metre cells overlapping the player's or weight's footprint.
  class ColliderMap extends Map {
    constructor(){super();this.cells=new Map();this.locations=new Map();}
    set(mesh,box){
      const x0=Math.floor(box.min.x/4),x1=Math.floor(box.max.x/4),z0=Math.floor(box.min.z/4),z1=Math.floor(box.max.z/4);
      const old=this.locations.get(mesh);
      if(!old||old.x0!==x0||old.x1!==x1||old.z0!==z0||old.z1!==z1){
        if(old)this.delete(mesh);
        const entry={mesh,x0,x1,z0,z1};
        this.locations.set(mesh,entry);
        for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
          const key=x+','+z;
          if(!this.cells.has(key))this.cells.set(key,new Set());
          this.cells.get(key).add(entry);
        }
      }
      return super.set(mesh,box);
    }
    delete(mesh){
      const entry=this.locations.get(mesh);
      if(!entry)return false;
      for(let x=entry.x0;x<=entry.x1;x++)for(let z=entry.z0;z<=entry.z1;z++){
        const key=x+','+z,cell=this.cells.get(key);
        cell.delete(entry);if(!cell.size)this.cells.delete(key);
      }
      this.locations.delete(mesh);return super.delete(mesh);
    }
    *within(minX,minZ,maxX,maxZ){
      const x0=Math.floor(minX/4),x1=Math.floor(maxX/4),z0=Math.floor(minZ/4),z1=Math.floor(maxZ/4);
      for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
        const cell=this.cells.get(x+','+z);
        if(!cell)continue;
        for(const e of cell){
          // Each shared object is emitted from its first intersecting cell.
          if(x===Math.max(x0,e.x0)&&z===Math.max(z0,e.z0))yield e.mesh;
        }
      }
    }
  }
  function solidVolume(geometry) {
    const p=geometry.attributes.position, index=geometry.index;
    if(!geometry.boundingBox)geometry.computeBoundingBox();
    const origin=geometry.boundingBox.getCenter(V()),a=V(),b=V(),c=V();
    const count=index?index.count:p.count;
    let sum=0;
    for(let i=0;i+2<count;i+=3){
      a.fromBufferAttribute(p,index?index.getX(i):i).sub(origin);
      b.fromBufferAttribute(p,index?index.getX(i+1):i+1).sub(origin);
      c.fromBufferAttribute(p,index?index.getX(i+2):i+2).sub(origin);
      sum+=a.dot(b.cross(c));
    }
    return Math.abs(sum)/6;
  }
  function overlapsXZ(a,b) {
    return a.max.x>b.min.x+1e-5 && a.min.x<b.max.x-1e-5 &&
      a.max.z>b.min.z+1e-5 && a.min.z<b.max.z-1e-5;
  }
  // Both surfaces are planar. The first vertical contact is the largest height
  // difference at any corner of their overlapping footprints. This catches thin,
  // rotated and clipped printed platforms even across a large downward sweep.
  function contactTravel(bottom,top) {
    if(!overlapsXZ(bottom.box,top.box))return -Infinity;
    const t=top.tri,edges=[t.a,t.b,t.c];
    const cross=(a,b,p)=>(b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x);
    const winding=Math.sign(cross(t.a,t.b,t.c));
    let poly=[bottom.tri.a,bottom.tri.b,bottom.tri.c];
    for(let j=0;j<3 && poly.length;j++){
      const u=edges[j],v=edges[(j+1)%3],out=[];
      let a=poly[poly.length-1],da=cross(u,v,a)*winding;
      for(const b of poly){
        const db=cross(u,v,b)*winding;
        if((da>=0)!==(db>=0))out.push(a.clone().lerp(b,da/(da-db)));
        if(db>=0)out.push(b);
        a=b;da=db;
      }
      poly=out;
    }
    let highest=-Infinity,area=0;
    for(let i=0;i<poly.length;i++){
      const p=poly[i],next=poly[(i+1)%poly.length];
      area+=p.x*next.z-p.z*next.x;
      highest=Math.max(highest,planeHeight(top,p.x,p.z)-planeHeight(bottom,p.x,p.z));
    }
    return Math.abs(area)>1e-8?highest:-Infinity;
  }
  const PLAYER_HEAD=Symbol('player head');
  class FallingWeights {
    constructor(engine) {this.engine=engine;this.bodies=new Map();}
    add(mesh,mass,velocity=0) {
      if(mass<=.0001)return;
      mesh.userData.counterweight=true;
      const body={mesh,mass,velocity,support:null,fresh:true};
      this.bodies.set(mesh,body);
      const e=this.engine,b=e.colliders.get(mesh),head=e.feet.y+HEIGHT;
      if(b && b.min.y<head && b.max.y>e.feet.y+.07 && boxHorizontalDistance(b,e.feet.x,e.feet.z)<RADIUS*RADIUS){
        this.translate(body,head-b.min.y+.025);
      }
      return body;
    }
    foundation(body) {
      const visited=new Set();
      let support=body.support;
      while(this.bodies.has(support) && !visited.has(support)){
        visited.add(support);support=this.bodies.get(support).support;
      }
      return support;
    }
    snapshot() {
      return [...this.bodies.values()].map(body=>({body,position:body.mesh.position.clone(),visible:body.mesh.visible,
        velocity:body.velocity,support:body.support,fresh:body.fresh}));
    }
    restore(states) {
      for(const {body,position,visible,velocity,support,fresh} of states||[]){
        if(!this.bodies.has(body.mesh))continue;
        const move=position.clone().sub(body.mesh.position);
        this.translate(body,move.y,move.x,move.z);body.mesh.visible=visible;
        Object.assign(body,{velocity,support,fresh});
      }
    }
    translate(body,dy,dx=0,dz=0) {
      if(Math.max(Math.abs(dx),Math.abs(dy),Math.abs(dz))<1e-9)return;
      const m=body.mesh,e=this.engine,move=V(dx,dy,dz);
      m.position.add(move);m.updateMatrixWorld(true);e.colliders.set(m,bounds(m));
      // A falling body only translates. Keep its triangle cache and move the
      // contact surfaces along with it instead of rebuilding them at 90 Hz.
      for(const f of SOLID_FACES.get(m)||[]){
        f.tri.a.add(move);f.tri.b.add(move);f.tri.c.add(move);f.box.translate(move);
      }
      // Keep pigment attached to the falling surfaces. Each moving piece owns
      // these matrices; recaptured prints keep the transform at their shutter.
      const inverse=e.inkShift.makeTranslation(-dx,-dy,-dz);
      for(const material of new Set(Array.isArray(m.material)?m.material:[m.material])){
        const ink=printedMaterials.get(material);
        if(ink){
          ink.space.multiply(inverse);ink.plane.copy(ink.space).invert().transpose();
          for(const layer of ink.layers)layer.view.multiply(inverse);
        }
      }
      e.renderer.shadowMap.needsUpdate=true;
    }
    step(dt) {
      const e=this.engine;
      if(!this.bodies.size){if(e.platePressed)e.updateReceiver(false);return;}
      const active=[...this.bodies.values()].filter(b=>b.mesh.visible);
      active.sort((a,b)=>e.colliders.get(a.mesh).min.y-e.colliders.get(b.mesh).min.y);
      for(const body of active){
        const m=body.mesh,prior=body.support;
        if(prior && prior!==PLAYER_HEAD && prior.visible && e.colliders.has(prior) &&
            (!this.bodies.has(prior)||this.bodies.get(prior).support))continue;
        const before=body.velocity;
        body.velocity=Math.max(-32,body.velocity-14.8*dt);
        let dy=body.velocity*dt,support=null;
        const soles=facesOf(m).filter(f=>f.normal.y<-.025);
        let box=e.colliders.get(m);
        const tolerance=body.fresh?Math.min(.48,(box.max.y-box.min.y)*.52):.004;
        for(let pass=0;pass<2;pass++){
          let steep=null,steepTravel=-Infinity;
          dy=body.velocity*dt;support=null;
          for(const other of e.colliders.within(box.min.x,box.min.z,box.max.x,box.max.z)){
            const b=e.colliders.get(other);
            if(other===m||!other.visible||!overlapsXZ(box,b)||b.max.y<box.min.y+dy-.003||b.min.y>box.max.y+tolerance)continue;
            for(const face of facesOf(other)){
              if(face.normal.y<=.001||face.box.max.y<box.min.y+dy-.003||!overlapsXZ(box,face.box))continue;
              for(const sole of soles){
                const travel=contactTravel(sole,face);
                if(travel<dy-.00001||travel>tolerance)continue;
                if(face.normal.y<.45){
                  if(travel>steepTravel){steep=face.normal;steepTravel=travel;}
                }else{
                  if(travel>dy+.00001||!support||other===e.world.plate?.mesh)support=other;
                  dy=Math.max(dy,travel);
                }
              }
            }
          }
          const headTravel=e.feet.y+HEIGHT-box.min.y;
          if(headTravel>=dy && headTravel<=.01 && boxHorizontalDistance(box,e.feet.x,e.feet.z)<(RADIUS*.86)**2){
            dy=headTravel;support=PLAYER_HEAD;
          }
          if(!steep||steepTravel<=dy+.00001)break;
          // Follow the actual incline of a steep print while gravity pulls the
          // cube down. Recheck the shifted footprint for ledges and the button.
          if(pass===1){dy=steepTravel;support=null;break;}
          const slip=(steepTravel-dy)*steep.y/(1-steep.y*steep.y);
          this.translate(body,0,steep.x*slip,steep.z*slip);
          box=e.colliders.get(m);
        }
        const riding=e.grounded&&Math.abs(e.feet.y-box.max.y)<.025&&boxHorizontalDistance(box,e.feet.x,e.feet.z)<(RADIUS*.52)**2;
        if(riding)e.feet.y+=dy;
        this.translate(body,dy);body.fresh=false;body.support=support;
        if(support){
          if(before<-1.2 && !prior)e.sound('impact');
          body.velocity=0;
        }
        if(e.colliders.get(m).max.y< -18){m.visible=false;body.support=null;}
      }
      if(e.world.plate){
        let load=0;
        for(const body of active)if(body.mesh.visible && this.foundation(body)===e.world.plate.mesh)load+=body.mass;
        e.updateReceiver(load>=.50);
      }
    }
  }
  function cameraPlanes(camera, tangent, far=camera.far) {
    return [
      new T.Plane(V(1, 0, -tangent), 0), new T.Plane(V(-1, 0, -tangent), 0),
      new T.Plane(V(0, 1, -tangent), 0), new T.Plane(V(0, -1, -tangent), 0),
      new T.Plane(V(0, 0, -1), -camera.near), new T.Plane(V(0, 0, 1), far)
    ].map(p => p.normalize().applyMatrix4(camera.matrixWorld));
  }
  function testBox(box, planes) {
    return planes.every(p => {
      const n = p.normal;
      return n.x * (n.x >= 0 ? box.max.x : box.min.x) +
        n.y * (n.y >= 0 ? box.max.y : box.min.y) +
        n.z * (n.z >= 0 ? box.max.z : box.min.z) + p.constant >= -0.00001;
    });
  }
  function containsBox(box,planes) {
    return planes.every(p=>{
      const n=p.normal;
      return n.x*(n.x>=0?box.min.x:box.max.x)+n.y*(n.y>=0?box.min.y:box.max.y)+
        n.z*(n.z>=0?box.min.z:box.max.z)+p.constant>=0;
    });
  }
  // Sutherland-Hodgman clipping carries normals and texture coordinates with each vertex.
  function clipFace(poly, plane, sign = 1) {
    if (!poly.length) return [];
    const out = [];
    let prev = poly[poly.length - 1], a = sign * plane.distanceToPoint(prev.p);
    for (const next of poly) {
      const b = sign * plane.distanceToPoint(next.p);
      if ((a >= 0) !== (b >= 0)) {
        const t = a / (a - b);
        out.push({p:prev.p.clone().lerp(next.p,t),n:prev.n.clone().lerp(next.n,t),
          uv:prev.uv.clone().lerp(next.uv,t),uv1:prev.uv1?.clone().lerp(next.uv1,t),
          c:prev.c.clone().lerp(next.c,t)});
      }
      if (b >= 0) out.push(next);
      prev = next; a = b;
    }
    return out;
  }
  // A bounding box stops representing the faces after rotation or a previous
  // cut. Build caps from closed sections of the actual triangles, including
  // holes in arches. Open sections (leaves, cloth) stay open.
  function traceSection(section,triangle,plane) {
    const d=triangle.map(v=>plane.distanceToPoint(v.p)),eps=1e-7;
    const hits=[];
    for(let i=0;i<3;i++){
      const a=triangle[i],j=(i+1)%3,b=triangle[j];
      if(Math.abs(d[i])<=eps)hits.push({p:a.p,c:a.c});
      else if(d[i]*d[j]<0 && Math.abs(d[j])>eps){
        const t=d[i]/(d[i]-d[j]);
        hits.push({p:a.p.clone().lerp(b.p,t),c:a.c.clone().lerp(b.c,t)});
      }
    }
    if(hits.length!==2)return;
    const nodes=hits.map(v=>{
      const key=v.p.toArray().map(x=>Math.round(x*1e5)).join(',');
      let node=section.nodes.get(key);
      if(!node){node={...v,edges:new Set()};section.nodes.set(key,node);}
      return node;
    });
    if(nodes[0]!==nodes[1]){nodes[0].edges.add(nodes[1]);nodes[1].edges.add(nodes[0]);}
  }
  function containsPoint(contour,p) {
    let inside=false;
    for(let i=0,j=contour.length-1;i<contour.length;j=i++){
      const a=contour[i],b=contour[j];
      if((a.y>p.y)!==(b.y>p.y) && p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
    }
    return inside;
  }
  function capSection(section,plane,planes,sign,emit) {
    const normal=plane.normal.clone().multiplyScalar(sign);
    const u=V().crossVectors(Math.abs(normal.y)<.9?V(0,1,0):V(0,0,1),normal).normalize();
    const v=V().crossVectors(normal,u),seen=new Set(),rings=[];
    for(const start of section.nodes.values()){
      if(seen.has(start))continue;
      const ring=[];let next=start,previous=null;
      while(next && !seen.has(next)){
        ring.push(next);seen.add(next);
        if(next.edges.size!==2){next=null;break;}
        const neighbors=[...next.edges],current=next;
        next=neighbors[0]===previous?neighbors[1]:neighbors[0];previous=current;
      }
      if(next!==start||ring.length<3)continue;
      const xy=ring.map(o=>new T.Vector2(o.p.dot(u),o.p.dot(v)));
      const area=Math.abs(T.ShapeUtils.area(xy));
      if(area>1e-9)rings.push({ring,xy,area,depth:0,parent:null});
    }
    rings.sort((a,b)=>b.area-a.area);
    rings.forEach((r,i)=>{
      for(let j=i-1;j>=0;j--)if(containsPoint(rings[j].xy,r.xy[0])){
        r.parent=rings[j];r.depth=r.parent.depth+1;break;
      }
    });
    for(const outer of rings){
      if(outer.depth%2)continue;
      const holes=rings.filter(r=>r.parent===outer);
      const sections=[outer,...holes],box=new T.Box2().setFromPoints(outer.xy);
      const scale=box.getSize(new T.Vector2());
      const verts=sections.flatMap(r=>r.ring.map((o,i)=>{
        const uv=r.xy[i].clone().sub(box.min).divide(scale);
        return {p:o.p,n:normal,uv,uv1:uv,c:o.c};
      }));
      for(const indices of T.ShapeUtils.triangulateShape(outer.xy,holes.map(h=>h.xy))){
        let tri=indices.map(i=>verts[i]);
        if(V().subVectors(tri[1].p,tri[0].p).cross(V().subVectors(tri[2].p,tri[0].p)).dot(normal)<0)tri.reverse();
        for(const other of planes)if(other!==plane)tri=clipFace(tri,other);
        emit(tri);
      }
    }
  }
  // Keep either the intersection or its complement. Each rejected polygon belongs to
  // exactly one half-space, so subtraction preserves irregular silhouettes and holes.
  function clipMesh(mesh, planes, outside, into = new T.Matrix4(), cap=true) {
    const src = mesh.geometry, attrs = src.attributes, pos = attrs.position;
    if (!pos || !pos.count) return null;
    const box = mesh.userData.instance?.box || bounds(mesh);
    if (containsBox(box,planes)) {
      if (outside) return null;
      const result = src.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(into, mesh.matrixWorld));
      result.computeBoundingBox(); result.computeBoundingSphere();
      return result;
    }
    const index = src.index, normals = attrs.normal, uv = attrs.uv, uv1=attrs.uv1, colors = attrs.color;
    const normalMatrix = new T.Matrix3().getNormalMatrix(mesh.matrixWorld);
    const outNormal = new T.Matrix3().getNormalMatrix(into);
    const xyz = [], nrm = [], uvs = [], uvs1=[], rgb = [], groups = [];
    let changed=false;
    const sections=planes.map(()=>({nodes:new Map(),material:0,score:-Infinity}));
    const cutPlanes=planes.map((plane,i)=>{
      const n=plane.normal;
      const nearest=V(n.x>=0?box.min.x:box.max.x,n.y>=0?box.min.y:box.max.y,n.z>=0?box.min.z:box.max.z);
      return plane.distanceToPoint(nearest)<-1e-7?i:-1;
    }).filter(i=>i>=0);
    const vertexCache=index?new Array(pos.count):null;
    const readVertex = i => {
      const p=V().fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
      // Most triangles on the edge of a large mesh lie wholly on one side.
      // Cache signs per vertex so only crossed planes generate new vertices.
      let rejected=0,positive=0;
      for(const k of cutPlanes){
        const distance=planes[k].distanceToPoint(p);
        if(distance<0)rejected|=1<<k;
        if(distance>1e-7)positive|=1<<k;
      }
      return {p,rejected,positive,
      n: normals ? V().fromBufferAttribute(normals, i).applyMatrix3(normalMatrix).normalize() : V(),
      uv: uv ? new T.Vector2().fromBufferAttribute(uv, i) : new T.Vector2(),
      uv1:uv1?new T.Vector2().fromBufferAttribute(uv1,i):undefined,
      c: colors ? new T.Color().fromBufferAttribute(colors, i) : new T.Color(1, 1, 1)
      };
    };
    const read=i=>vertexCache?(vertexCache[i]||(vertexCache[i]=readVertex(i))):readVertex(i);
    const transformedPoint=V(),transformedNormal=V();
    function emit(poly) {
      for (let k = 1; k < poly.length - 1; ++k) {
        for (const v of [poly[0], poly[k], poly[k + 1]]) {
          const p=transformedPoint.copy(v.p).applyMatrix4(into),n=transformedNormal.copy(v.n).applyMatrix3(outNormal).normalize();
          xyz.push(p.x, p.y, p.z); nrm.push(n.x, n.y, n.z);
          if (uv) uvs.push(v.uv.x, v.uv.y);
          if (uv1) uvs1.push(v.uv1.x,v.uv1.y);
          if (colors) rgb.push(v.c.r, v.c.g, v.c.b);
        }
      }
    }
    const count = index ? index.count : pos.count;
    const ranges = Array.isArray(mesh.material) && src.groups.length ? src.groups : [{start: 0, count, materialIndex: 0}];
    for (const g of ranges) {
      const start = xyz.length / 3;
      for (let j = g.start; j + 2 < Math.min(count, g.start + g.count); j += 3) {
        const a=read(index?index.getX(j):j),b=read(index?index.getX(j+1):j+1),c=read(index?index.getX(j+2):j+2);
        let poly=[a,b,c];
        const crosses=(a.positive^b.positive)|(b.positive^c.positive);
        if(cap&&ranges.length>1){
          const normal=V().subVectors(b.p,a.p).cross(V().subVectors(c.p,a.p)).normalize();
          for(const i of cutPlanes){
            const score=normal.dot(planes[i].normal)*(outside?1:-1),s=sections[i];
            if(score>s.score){s.score=score;s.material=g.materialIndex;}
          }
        }
        if(cap&&crosses)for(const i of cutPlanes)if(crosses & (1<<i)){
          if(ranges.length===1)sections[i].material=g.materialIndex;
          traceSection(sections[i],poly,planes[i]);
        }
        const rejected=a.rejected|b.rejected|c.rejected;
        if(!rejected){
          changed=true;
          if(!outside)emit(poly);
          continue;
        }
        for (const i of cutPlanes) {
          if(!(rejected & (1<<i)))continue;
          const plane=planes[i];
          if (!poly.length) break;
          if (poly.every(v => plane.distanceToPoint(v.p) >= 0)) continue;
          if (poly.every(v => plane.distanceToPoint(v.p) < 0)) {
            if (outside) emit(poly);
            poly = [];
            break;
          }
          if (outside) emit(clipFace(poly, plane, -1));
          poly = clipFace(poly, plane);
        }
        if(poly.length>=3){
          changed=true;
          if(!outside)emit(poly);
        }
      }
      if (xyz.length / 3 > start) groups.push({start, count: xyz.length / 3 - start, materialIndex: g.materialIndex});
    }
    for(let i=0;i<planes.length;i++)if(sections[i].nodes.size){
      const start = xyz.length / 3;
      capSection(sections[i],planes[i],planes,outside?1:-1,emit);
      if(xyz.length/3>start)changed=true;
      if (xyz.length / 3 > start) groups.push({start, count: xyz.length / 3 - start, materialIndex:sections[i].material});
    }
    if(outside&&!changed)return INTACT;
    if (!xyz.length) return null;
    const result = new T.BufferGeometry();
    result.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
    if (normals) result.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3));
    else result.computeVertexNormals();
    if (uv) result.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    if (uv1) result.setAttribute('uv1',new T.Float32BufferAttribute(uvs1,2));
    if (colors) result.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
    for (const group of groups) result.addGroup(group.start, group.count, group.materialIndex);
    result.computeBoundingBox(); result.computeBoundingSphere();
    return result;
  }
  function visibleObjects(scene) {
    const list = [];
    scene.traverseVisible(obj => {
      if (!obj.isMesh || obj.isSkinnedMesh || !obj.geometry.attributes?.position) return;
      let ancestor = obj;
      while (ancestor) {
        if (ancestor.userData.noPhoto) return;
        ancestor = ancestor.parent;
      }
      const materials=Array.isArray(obj.material)?obj.material:[obj.material];
      if (materials.some(m=>m?.visible && !(m.transparent && m.opacity<.5) && !m.isShaderMaterial && m.side!==T.BackSide))list.push(obj);
    });
    return list;
  }

  // Projection is stored in the print's coordinates so it stays on the
  // cut surfaces as the player walks around. The shutter also records depth:
  // hidden faces keep their normal material detail in monochrome.
  const printedMaterials = new WeakMap(),backdropInk=new WeakMap();
  const INK_SIZE=640;
  function instanceSurface(source,tint,owned) {
    if(Array.isArray(source))return source.map(m=>instanceSurface(m,tint,owned));
    const material=source.clone();
    material.color?.multiply(tint);
    material.onBeforeCompile=source.onBeforeCompile;
    material.customProgramCacheKey=()=>source.customProgramCacheKey();
    owned.add(material);return material;
  }
  const sampleInk = `
    vec3 donorPoint(mat4 frame,vec3 worldPoint){
      vec4 p=frame*vec4(worldPoint,1.);
      return p.xyz/p.w;
    }
    float applyInk(float current,vec3 p,vec3 cameraData,sampler2D paper,sampler2D visibility) {
      if(cameraData.x<=0.)return current;
      vec3 plane=cross(dFdx(p),dFdy(p));
      float area=length(plane);
      if(area<1e-13 || p.z>=-.001) return current;
      vec3 n=plane/area;
      // An edge or the reverse side has no usable photograph from this eye.
      // Steeply viewed sides still carry real shutter pixels. Ownership and
      // the per-pixel plane test below reject ink belonging to another face.
      float facing=smoothstep(.002,.018,dot(n,normalize(-p)));
      if(facing<=0.)return current;
      vec2 uv=.5-.5*p.xy/(p.z*cameraData.y);
      if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return current;
      vec2 grid=uv*640.-.5, origin=floor(grid), f=fract(grid);
      float sum=0., weight=0.;
      for(int y=0;y<2;y++) for(int x=0;x<2;x++) {
        vec2 k=vec2(float(x),float(y)), texel=(origin+k+.5)/640.;
        vec4 code=floor(texture2D(visibility,texel)*255.+.5);
        if(code.r+256.*code.g!=cameraData.x)continue;
        vec3 ray=vec3((texel*2.-1.)*cameraData.y,-1.);
        float denominator=dot(n,ray);
        if(abs(denominator)<.00001)continue;
        float predicted=dot(n,p)/denominator;
        float stored=exp2((code.b*256.+code.a)*cameraData.z)-1.;
        if(abs(stored-predicted)>max(.0012,.00012*predicted))continue;
        vec2 blend=mix(vec2(1.)-f,f,k);
        float amount=blend.x*blend.y;
        sum+=amount*texture2D(paper,texel).r;weight+=amount;
      }
      return weight>.0001 ? mix(current,sum/weight,facing*min(weight,1.)) : current;
    }`;
  function printMaterial(source, exposure, view, id, cache, limit, snapshots) {
    if (Array.isArray(source)) return source.map(m => printMaterial(m,exposure,view,id,cache,limit,snapshots));
    const key=source.uuid+':'+id;
    if (cache.has(key)) return cache.get(key);
    const previous=snapshots?.get(source)||printedMaterials.get(source);
    const base=previous?.base || source;
    const donor=exposure.cameraMatrix.clone().multiply(view);
    const space=previous ? previous.space.clone().multiply(donor) : donor;
    const layers=(previous?.layers || []).map(layer=>({
      ink:layer.ink, id:layer.id, view:layer.view.clone().multiply(donor)
    }));
    // A photo of already printed stone carries its earlier ink onto the same
    // faces. On a texture-limited adapter, retain that complete monochrome
    // surface when it already uses all available projection samplers.
    if(layers.length<limit)layers.push({ink:exposure.ink,id,view:view.clone()});
    const material=inkMaterial(base,space,layers);
    cache.set(key,material);
    return material;
  }
  function inkMaterial(base,space,layers) {
    const material=base.clone();
    const batchOwner=layers.some(l=>l.id<0);
    const plane=space.clone().invert().transpose();
    printedMaterials.set(material,{base,space,plane,layers});
    material.transparent = false;
    material.opacity = 1;
    material.defines={...material.defines,PHOTO_MATERIAL_SPACE:1};
    material.extensions={...material.extensions,derivatives:true};
    if ('transmission' in material) material.transmission = 0;
    material.onBeforeCompile = (shader, renderer) => {
      base.onBeforeCompile.call(base, shader, renderer);
      shader.uniforms.photoMaterialSpace={value:space};
      shader.uniforms.photoMaterialPlane={value:plane};
      let attributes='',varying='varying vec3 inkWorldPoint;\n',copied='';
      if(batchOwner)for(let i=0;i<layers.length;i+=4){
        const count=Math.min(4,layers.length-i),type=count===1?'float':'vec'+count;
        attributes+='attribute '+type+' photoOwners'+i+';\n';varying+='varying '+type+' ownerIds'+i+';\n';
        copied+='ownerIds'+i+'=photoOwners'+i+';';
      }
      shader.vertexShader=attributes+'uniform mat4 photoMaterialSpace,photoMaterialPlane;\n'+varying+
        shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n inkWorldPoint=(modelMatrix*vec4(transformed,1.)).xyz;'+copied);
      const declarations=[], evaluation=['float gray=dot(gl_FragColor.rgb,vec3(.2126,.7152,.0722));'];
      layers.forEach(({ink,id,view},i)=>{
        const v='inkView'+i,p='inkPaper'+i,d='inkMask'+i,c='inkCamera'+i;
        shader.uniforms[v]={value:view};shader.uniforms[p]={value:ink.texture};shader.uniforms[d]={value:ink.depth};
        shader.uniforms[c]={value:V(id,ink.tangent,ink.depthLog)};
        declarations.push('uniform mat4 '+v+';uniform sampler2D '+p+','+d+';uniform vec3 '+c+';');
        const first=4*Math.floor(i/4),component=Math.min(4,layers.length-first)===1?'':'.'+'xyzw'[i-first];
        const cameraData=id<0?'vec3(floor(ownerIds'+first+component+'+.5),'+c+'.yz)':c;
        evaluation.push('gray=applyInk(gray,donorPoint('+v+',inkWorldPoint),'+cameraData+','+p+','+d+');');
      });
      evaluation.push('gl_FragColor.rgb=vec3(gray);');
      shader.fragmentShader=varying+declarations.join('\n')+'\n'+sampleInk+'\n'+shader.fragmentShader.replace(
        '#include <dithering_fragment>','#include <dithering_fragment>\n'+evaluation.join('\n'));
    };
    material.customProgramCacheKey = () => base.customProgramCacheKey() + '/photographic-print-v2/'+layers.length+'/'+batchOwner;
    return material;
  }
  function freezeInk(material) {
    const info=printedMaterials.get(material);
    if(!info)return null;
    return {base:info.base,space:info.space.clone(),layers:info.layers.map(l=>({...l,view:l.view.clone()}))};
  }
  function separateInk(material,owned) {
    if(Array.isArray(material))return material.map(m=>separateInk(m,owned));
    const snapshot=freezeInk(material);
    if(!snapshot)return material;
    const copy=inkMaterial(snapshot.base,snapshot.space,snapshot.layers);owned.add(copy);return copy;
  }

  function squareExposure(renderer, target, bytes) {
    const side=target.width;
    renderer.readRenderTargetPixels(target,0,0,side,side,bytes);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = side;
    const ctx = canvas.getContext('2d',{willReadFrequently:true});
    const image = ctx.createImageData(side,side), pixels = image.data;
    for(let y=0;y<side;y++){
      let src=4*(side-y-1)*side,dst=4*y*side;
      for(let x=0;x<side;x++,src+=4,dst+=4){
        const gray=Math.round(.2126*bytes[src]+.7152*bytes[src+1]+.0722*bytes[src+2]);
        pixels[dst]=pixels[dst+1]=pixels[dst+2]=gray;pixels[dst+3]=255;
      }
    }
    ctx.putImageData(image, 0, 0);
    return {canvas,image};
  }
  function retainExposure(photo) {
    photo.ink={texture:photo.texture,depth:photo.depth,backdrop:photo.backdrop,tangent:photo.tangent,depthLog:photo.depthLog,refs:1};
    backdropInk.set(photo.backdrop,photo.ink);
    const parents=new Set();
    for(const rec of photo.records){
      for(const mat of Array.isArray(rec.material)?rec.material:[rec.material]){
        printedMaterials.get(mat)?.layers.forEach(l=>parents.add(l.ink));
        const backing=backdropInk.get(mat.map);if(backing)parents.add(backing);
      }
    }
    parents.forEach(ink=>ink.refs++);
    photo.parents=parents;
  }
  function releaseExposure(photo) {
    if (!photo || photo.released) return;
    photo.released=true;
    photo.warmMaterials?.forEach(material=>material.dispose());
    if(photo.warmProbes){
      for(const mesh of photo.warmProbes){mesh.removeFromParent();mesh.geometry.dispose();}
      photo.warmProbes.length=0;
    }
    for (const record of photo.records) if(!record.local)record.geometry.dispose();
    photo.pigments.forEach(material=>material.dispose());
    for(const ink of [photo.ink,...photo.parents]) if(--ink.refs===0){
      ink.texture.dispose();ink.depth.dispose();ink.backdrop.dispose();
    }
  }

  function skyTexture(canvas) {
    const texture=new T.CanvasTexture(canvas);
    texture.colorSpace=T.SRGBColorSpace;
    return texture;
  }
  function skyPatch(photo,pose) {
    const d=photo.reach-.012,side=2*d*photo.tangent;
    const geometry=new T.PlaneGeometry(side,side);
    geometry.translate(0,0,-d).applyMatrix4(pose);
    const material=new T.MeshBasicMaterial({map:photo.backdrop,fog:false,toneMapped:false});
    return new T.Mesh(geometry,material);
  }
  function projectGeometry(source,matrix) {
    const geometry=source.clone(),pos=geometry.attributes.position,normals=geometry.attributes.normal;
    const p=V(),n=V(),plane=new T.Vector4(),normalMatrix=matrix.clone().invert().transpose();
    for(let i=0;i<pos.count;i++){
      p.fromBufferAttribute(pos,i);
      if(normals){
        n.fromBufferAttribute(normals,i);
        plane.set(n.x,n.y,n.z,-n.dot(p)).applyMatrix4(normalMatrix);
        n.set(plane.x,plane.y,plane.z).normalize();normals.setXYZ(i,n.x,n.y,n.z);
      }
      p.applyMatrix4(matrix);pos.setXYZ(i,p.x,p.y,p.z);
    }
    geometry.computeBoundingBox();geometry.computeBoundingSphere();
    return geometry;
  }
  // Two adjoining regions of the same object must still have one collider or
  // falling body. Preserve their individual material groups at the depth seam.
  function joinPrintParts(parts) {
    if(parts.length===1)return parts[0];
    const geometry=new T.BufferGeometry(),materials=[];
    let count=0;
    for(const part of parts){
      if(part.geometry.index){
        const indexed=part.geometry;part.geometry=indexed.toNonIndexed();indexed.dispose();
      }
      const n=part.geometry.attributes.position.count;
      const addGroup=(start,length,mat)=>{
        let i=materials.indexOf(mat);if(i<0){i=materials.length;materials.push(mat);}
        geometry.addGroup(count+start,length,i);
      };
      if(Array.isArray(part.material)){
        for(const g of part.geometry.groups)addGroup(g.start,g.count,part.material[g.materialIndex]);
      }else addGroup(0,n,part.material);
      count+=n;
    }
    for(const [name,attr] of Object.entries(parts[0].geometry.attributes)){
      const array=new attr.array.constructor(count*attr.itemSize);let offset=0;
      for(const part of parts){const src=part.geometry.attributes[name].array;array.set(src,offset);offset+=src.length;}
      geometry.setAttribute(name,new T.BufferAttribute(array,attr.itemSize,attr.normalized));
    }
    parts.forEach(p=>p.geometry.dispose());
    geometry.computeBoundingBox();geometry.computeBoundingSphere();
    return new T.Mesh(geometry,materials);
  }
  function exposeRegion(rec,region,source,local) {
    const matrix=local?new T.Matrix4().multiplyMatrices(region.pose,local):region.pose;
    const geometry=region.far?projectGeometry(source,matrix):source.clone().applyMatrix4(matrix);
    const mesh=new T.Mesh(geometry,region.material(rec));
    if(source===rec.geometry)mesh.userData.printTemplate={geometry:source,pose:matrix,projected:region.far};
    return mesh;
  }
  function printedObject(rec,near,far) {
    if(-rec.bounds.min.z<=LIFE_SIZE_DEPTH)return exposeRegion(rec,near,rec.geometry,rec.local);
    if(-rec.bounds.max.z>=LIFE_SIZE_DEPTH)return exposeRegion(rec,far,rec.geometry,rec.local);
    const source=new T.Mesh(rec.geometry,rec.material),parts=[];
    if(rec.local)source.matrixWorld.copy(rec.local);
    // The two maps agree at 20 m. Split crossing triangles exactly there
    // without capping the internal section or creating a hidden collision wall.
    for(const region of [near,far]){
      const geometry=clipMesh(source,[region.boundary],false,new T.Matrix4(),false);
      if(geometry){parts.push(exposeRegion(rec,region,geometry,null));geometry.dispose();}
    }
    return joinPrintParts(parts);
  }

  class StillframeEngine {
    constructor(canvas, callbacks = {}) {
      this.canvas = canvas; this.cb = callbacks;
      this.renderer = new T.WebGLRenderer({canvas, antialias: true, alpha: false, powerPreference: 'high-performance'});
      this.renderer.outputColorSpace = T.SRGBColorSpace;
      this.renderer.toneMapping = T.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.08;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = T.PCFSoftShadowMap;
      this.renderer.shadowMap.autoUpdate = false;
      this.camera = new T.PerspectiveCamera(65, 1, 0.055, 380);
      this.camera.rotation.order = 'YXZ';
      this.keys = new Set(); this.listeners = [];
      this.mouseSensitivity = 1;
      this.hoverPoint = null; this.touchLook = null; this.lockPending = false;
      this.touchMove = new T.Vector2(); this.slideNormal = new T.Vector2(); this.feet = V();
      this.scene = null; this.world = null; this.active = false; this.ended = false;
      this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.history = []; this.yaw = 0; this.pitch = 0;
      this.resetEquipment();
      this.mode = 'explore'; this.grounded = false; this.elapsed = 0; this.ySpeed = 0;
      this.shots = 0; this.placements = 0; this.frame = 0; this.width = 0; this.height = 0;
      this.renderQuality='auto';this.autoScale=1;this.frameAverage=0;this.slowFrames=0;this.fastFrames=0;
      this.installInputs();
      this.lastTime = performance.now();
      this.frame = requestAnimationFrame(t => this.tick(t));
    }
    on(target, event, fn, options) {
      target.addEventListener(event, fn, options);
      this.listeners.push(() => target.removeEventListener(event, fn, options));
    }
    installInputs() {
      this.on(window, 'keydown', e => {
        if (!this.active || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
        if (e.target.closest?.('button') && (e.code === 'Enter' || e.code === 'Space')) return;
        if (['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Escape'].includes(e.code)) e.preventDefault();
        this.keys.add(e.code);
        if (e.repeat) return;
        switch (e.code) {
          case 'Escape': case 'KeyP': this.requestPause(); break;
          case 'Space': this.jump(); break;
          case 'KeyF': case 'Enter': this.action(); break;
          case 'KeyV': this.toggleFinder(); break;
          case 'KeyE': case 'KeyC': this.toggleAim(); break;
          case 'KeyR': this.rotatePrint(); break;
          case 'KeyQ': case 'KeyZ': this.undo(); break;
          case 'Digit1': case 'Numpad1': this.equipCamera(); break;
          case 'Digit2': case 'Numpad2': this.equipPhoto(); break;
          case 'BracketLeft': this.cyclePhoto(-1); break;
          case 'BracketRight': this.cyclePhoto(1); break;
          case 'Delete': case 'Backspace': e.preventDefault(); this.discardPhoto(); break;
        }
      });
      this.on(window, 'keyup', e => this.keys.delete(e.code));
      this.on(window, 'blur', () => { this.keys.clear(); this.setMove(0, 0); this.clearPointerInput(); });
      this.on(document, 'visibilitychange', () => { if (document.hidden && this.active) this.requestPause(); });
      this.on(document, 'pointerlockchange', () => {
        const locked = document.pointerLockElement === this.canvas;
        const releasedByBrowser = this.wasLocked && !locked && !this.releasingLock;
        this.lockPending = false;
        this.wasLocked = locked;
        this.releasingLock = false;
        this.clearPointerInput();
        if (locked && !this.active) document.exitPointerLock();
        if (releasedByBrowser && this.active) this.requestPause();
      });
      this.on(document, 'pointerlockerror', () => { this.lockPending = false; });
      // Locked mousemove supplies relative motion even at the monitor's edge.
      this.on(document, 'mousemove', e => {
        if (this.active && document.pointerLockElement === this.canvas) this.look(e.movementX, e.movementY);
      });
      this.on(this.canvas, 'pointerenter', e => {
        if (e.pointerType === 'mouse') this.hoverPoint = {x:e.clientX, y:e.clientY};
      });
      this.on(this.canvas, 'pointerleave', () => { this.hoverPoint = null; });
      this.on(this.canvas, 'contextmenu', e => e.preventDefault());
      this.on(this.canvas, 'wheel', e => {
        if (!this.active || e.ctrlKey || !e.deltaY) return;
        e.preventDefault();
        const now = performance.now();
        if (now - this.lastWheel < 145) return;
        this.lastWheel = now;
        this.cycleEquipment(Math.sign(e.deltaY));
      }, {passive:false});
      this.on(this.canvas, 'pointerdown', e => {
        if (!this.active) return;
        e.preventDefault();
        if (e.button === 2) { this.toggleAim(); return; }
        if (e.button !== 0) return;
        if (e.pointerType === 'mouse') { this.action(); return; }
        if (this.touchLook) return;
        this.touchLook = {id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0};
        try { this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
      });
      this.on(this.canvas, 'pointermove', e => {
        if (!this.active) return;
        if (e.pointerType === 'mouse') {
          if (document.pointerLockElement === this.canvas) return;
          // Embedded browsers may disallow mouse capture. Track hover within the
          // canvas and start fresh after crossing a HUD control or returning to it.
          if (this.hoverPoint) this.look(e.clientX - this.hoverPoint.x, e.clientY - this.hoverPoint.y);
          this.hoverPoint = {x:e.clientX, y:e.clientY};
          return;
        }
        const contact = this.touchLook;
        if (!contact || e.pointerId !== contact.id) return;
        const dx = e.clientX - contact.x, dy = e.clientY - contact.y;
        contact.moved += Math.abs(dx) + Math.abs(dy);
        contact.x = e.clientX; contact.y = e.clientY;
        this.look(dx, dy, true);
      });
      this.on(this.canvas, 'pointerup', e => {
        if (!this.touchLook || this.touchLook.id !== e.pointerId) return;
        const tapped = this.touchLook.moved <= 7;
        this.touchLook = null;
        if (tapped && this.active) this.action();
      });
      this.on(this.canvas, 'pointercancel', e => { if (this.touchLook?.id === e.pointerId) this.touchLook = null; });
    }
    clearPointerInput() {
      this.hoverPoint = null; this.touchLook = null;
    }
    lock() {
      if (this.lockPending || document.pointerLockElement === this.canvas ||
          !this.canvas.requestPointerLock || !matchMedia('(pointer: fine)').matches) return;
      this.lockPending = true;
      try {
        this.canvas.requestPointerLock()?.catch(() => { this.lockPending = false; });
      } catch (_) { this.lockPending = false; }
    }
    look(dx, dy, touch = false) {
      if (!this.active || !(dx || dy) || !Number.isFinite(dx) || !Number.isFinite(dy)) return;
      this.hintTurn=null;
      const speed = touch ? .0021 : .003 * this.mouseSensitivity;
      this.yaw -= dx * speed; this.pitch = clamp(this.pitch - dy * speed, -1.48, 1.48);
      this.pose();
    }
    setMove(x, forward) { this.touchMove.set(clamp(x || 0, -1, 1), clamp(forward || 0, -1, 1)); }
    jump() {
      if (!this.active) return;
      this.jumpBuffer = .14;
      if (this.grounded || this.groundGrace > 0) this.launchJump();
    }
    launchJump() {
      this.ySpeed = JUMP_SPEED; this.grounded = false; this.groundGrace = 0; this.jumpBuffer = 0;
    }
    isPrintSolid(mesh) {
      let source = mesh.userData.instance?.batch || mesh;
      while (source) {
        if (source.userData.noCollision || source.userData.noPhoto) return false;
        source=source.parent;
      }
      return true;
    }
    notify(msg) { this.cb.message?.(msg); }
    sound(name) { this.cb.sound?.(name); }
    resetEquipment() {
      this.inventory = []; this.selectedPhotoId = null; this.equipment = 'camera';
      this.held = null; this.developing = null; this.pendingEquipment = null;
      this.phase = 'idle'; this.progress = 1; this.transition = null;
      this.cameraAim = 0; this.cameraEquip = 1; this.photoLift = 0;this.photoEquip=0;
      this.lastWheel = -Infinity;
    }
    emit() {
      this.cb.state?.({level: this.level, title: this.world?.title || '', hint: this.world?.hint || '',
        mode: this.mode, shots: this.shots, placements: this.placements,
        canUndo: this.phase!=='ejecting' && (this.phase==='placing' || !!this.history.length),
        equipment:this.equipment, phase:this.phase, progress:this.progress,
        selectedPhotoId:this.selectedPhotoId, developingPhotoId:this.developing?.serial ?? null,
        inventory:this.inventory.map(p=>({id:p.serial,image:p.image,rotation:p.quarterTurns*90})),
        heldPhotoId:this.held?.serial ?? null, physicalPhoto:true, photoLift:this.photoLift, cameraAim:this.cameraAim,
        finderSeated:this.equipment==='camera' && (this.phase==='aimed'||(this.phase==='raising'&&this.transition?.atEye===true)),
        placementCommitted:!!this.transition?.committed,
        locked:['ejecting','placing','equipping','holstering','rotating'].includes(this.phase),
        hasPhoto: !!this.held, aiming: this.mode === 'aim' || this.mode === 'place',
        rotation: this.phase==='rotating' ? this.transition.angle : (this.held?.quarterTurns || 0)*90,
        playing: this.active, filmSize: this.filmSize(),
        occupied: !!this.held?.records.length, carriesSpan: !!this.held?.sample, completed: this.ended,
        ...this.journeyState()});
    }
    journeyState() {
      const stage=this.checkpoint??-1,prints=this.inventory||[];
      let section,objective;
      if(this.ended){section='Observatory';objective='Level complete.';}
      else if(stage<0){
        section='Arrival terrace';
        objective=this.spanReady?'Walk across your printed span.':prints.some(p=>p.sample)?
          'Frame the gap with the slab print. Its position and angle become the bridge.':'Walk to the left lookout and photograph the long stone slab.';
      }else if(stage===0){
        section='Walled causeway';
        objective=this.passageReady?'Find your opening and walk through the wall.':
          'Photograph the distant island. Place its open sky at walking height on the wall.';
      }else if(stage===1){section='Upper gallery';objective='Turn along the landing and climb the gallery steps.';}
      else if(this.gateOpen){section='Observatory stair';objective='Climb the observatory stair and walk up to the brass rings.';}
      else{
        section='Counterweight gallery';
        objective=prints.some(p=>p.weight?.mass>=.5)?
          'Step onto the button left of the gate. Place the cube overhead, then step aside.':'Look west across the floor button and photograph the counterweight.';
      }
      return {section,objective,placementLabel:'Place photograph',checkpoint:stage,
        platePressed:!!this.platePressed,gateOpen:!!this.gateOpen,carriesWeight:!!this.held?.weight};
    }
    gateObstructed(box) {
      if(this.feet.y<box.max.y && this.feet.y+HEIGHT>box.min.y &&
          boxHorizontalDistance(box,this.feet.x,this.feet.z)<RADIUS*RADIUS)return true;
      for(const mesh of this.weights.bodies.keys()){
        if(mesh.visible && this.colliders.get(mesh)?.intersectsBox(box))return true;
      }
      return false;
    }
    updateReceiver(pressed) {
      if(this.platePressed===pressed)return;
      this.world.plate.setPressed(pressed);this.world.gate?.setOpen(pressed);
      this.platePressed=this.gateOpen=pressed;
      if(pressed)this.sound('lightwell');
      this.renderer.shadowMap.needsUpdate=true;this.emit();
    }
    passageAtWall() {
      const w=this.world,wall=w.wall;
      if(!wall)return true;
      if(wall.visible)return false;
      const box=this.colliders.get(wall)||bounds(wall),depth=box.max.z-box.min.z+.12;
      const blockers=[...this.colliders].filter(([m,b])=>m.visible&&overlapsXZ(box,b));
      const base=box.min.y;
      const ray=new T.Raycaster(V(),V(0,0,-1),0,depth);
      for(let x=box.min.x+RADIUS+.02;x<=box.max.x-RADIUS;x+=.20){
        let clear=true;
        for(const ox of [-RADIUS*.87,0,RADIUS*.87]){
          for(const h of [.24,.85,HEIGHT-.05]){
            ray.ray.origin.set(x+ox,base+h,box.max.z+.06);
            if(blockers.some(([m,b])=>x+ox>=b.min.x && x+ox<=b.max.x &&
                base+h>=b.min.y && base+h<=b.max.y &&
                (!m.userData.preciseCollision || ray.intersectObject(m,false).length))){clear=false;break;}
          }
          if(!clear)break;
        }
        if(clear)return true;
      }
      return false;
    }
    evaluateRoute() {
      const gap=this.world.gap;
      this.spanReady=!gap || [-.38,0,.38].some(x=>[-.32,0,.32].every(z=>
        Number.isFinite(this.floorAt(gap.center.x+x,gap.center.z+gap.length*z,gap.center.y+.65,gap.center.y-.48))));
      this.passageReady=this.passageAtWall();
      for(const body of this.weights.bodies.values())body.support=null;
      if(this.needsGround)this.respawn();
    }
    advanceJourney() {
      if(!this.active||this.ended)return;
      const w=this.world,cps=w.checkpoints;
      if(cps && this.grounded){
        const next=this.checkpoint+1,cp=cps[next];
        if(cp && Math.abs(this.feet.y-cp.y)<.60 &&
            Math.hypot(this.feet.x-cp.x,this.feet.z-cp.z)<2.0){
          this.checkpoint=next;this.emit();
        }
      }
      const arrived=w.exit && this.feet.y>=w.exit.y-.06 && this.feet.y<=w.exit.y+HEIGHT &&
        Math.hypot(this.feet.x-w.exit.x,this.feet.z-w.exit.z)<=(w.exitRadius??1.45);
      if(arrived){
        this.ended=true;this.pause();this.cb.complete?.();
      }
    }
    requestPause() { this.pause(); this.cb.pause?.(); }
    pause() {
      this.jumpBuffer = 0; this.groundGrace = 0; this.physicsRemainder = 0;
      this.active = false; this.keys.clear(); this.touchMove.set(0, 0); this.clearPointerInput();
      if (document.pointerLockElement === this.canvas) {
        this.releasingLock = true; document.exitPointerLock();
      }
      this.emit();
    }
    resume() {
      if (!this.world || this.ended) return;
      this.active=true; this.lastTime=performance.now();
      if (this.transition) this.transition.last=this.lastTime;
      this.emit();
    }
    preview(level = 0) { this.load(level); }
    start(level = 0) { this.load(level); this.resume(); }
    reset() { this.start(this.level ?? 0); }
    clearLevel() {
      if (!this.scene) return;
      if(this.finderPass)this.finderPass.garden=null;
      if(this.maskMaterials){for(const m of this.maskMaterials.values())m.dispose();this.maskMaterials.clear();}
      this.maskTarget?.dispose();this.maskTarget=null;
      this.filmTarget?.dispose();this.filmTarget=null;this.filmBytes=null;
      this.hand?.userData.setEjection?.(null);
      const exposures = new Set([...this.inventory,this.held,this.developing,...this.history.map(h=>h.photo)]);
      exposures.forEach(releaseExposure);
      this.world?.cleanup?.();
      const geometries = new Set(), materials = new Set(), textures = new Set();
      this.scene.traverse(obj => {
        if (obj.geometry) geometries.add(obj.geometry);
        if (obj.material) (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach(m => materials.add(m));
        if (obj.shadow?.map) obj.shadow.map.dispose();
      });
      materials.forEach(m => {
        for (const value of Object.values(m)) if (value?.isTexture) textures.add(value);
        m.dispose();
      });
      geometries.forEach(g => g.dispose()); textures.forEach(t => t.dispose());
      if (this.hand) { this.hand.removeFromParent(); this.hand = null; }
      this.camera.removeFromParent();
      this.renderer.renderLists.dispose();
      this.donorTints?.forEach(m=>m.dispose());this.donorTints=new Set();
    }
    load(level) {
      this.active = false; this.clearLevel(); this.level = level; this.scene = new T.Scene();
      this.scene.background = new T.Color(0xabc6c5);
      this.world = window.buildGarden(this.scene, level);
      this.checkpoint=-1;this.platePressed=false;this.gateOpen=false;
      this.footprints=[];this.needsGround=false;
      this.spanReady=false;this.passageReady=false;this.hintTurn=null;
      this.weights=new FallingWeights(this);this.inkShift=new T.Matrix4();
      this.scene.add(this.camera);
      if (window.createHandCamera) {
        this.hand = window.createHandCamera();
        this.hand.userData.noPhoto = true;
        this.hand.traverse(o => { o.layers.set(29); o.castShadow = false; });
        this.camera.layers.enable(29);
        this.camera.add(this.hand);
      }
      this.scene.updateMatrixWorld(true);
      this.instanceCache = new WeakMap();
      this.solidSet = new Set(this.world.solids);
      const donor=this.world.weightSource;
      this.weightVolume=donor?Math.max(.0001,solidVolume(donor.geometry)*Math.abs(donor.matrixWorld.determinant())):1;
      this.colliders = new ColliderMap();
      this.solidSet.forEach(obj => {
        this.colliders.set(obj, bounds(obj));
        if (!axisAlignedBox(obj)) obj.userData.preciseCollision = true;
      });
      this.world.gate?.setObstructed?.(box=>this.gateObstructed(box));
      this.resetEquipment();
      this.mode = 'explore'; this.history = [];
      this.ended = false; this.shots = 0; this.placements = 0; this.keys.clear(); this.touchMove.set(0, 0);
      this.evaluateRoute();this.respawn(); this.resize(); this.pose(); this.updateHand(0);
      this.renderer.shadowMap.needsUpdate = true;
      this.renderer.render(this.scene, this.camera); this.cb.photo?.(''); this.emit();
    }
    recoveryPoint(x,z,expectedY) {
      const y=this.floorAt(x,z,expectedY+.42,expectedY-.70);
      if(!Number.isFinite(y))return null;
      const low=y+RADIUS+.024,high=y+HEIGHT-RADIUS-.016,r2=(RADIUS-.012)**2;
      for(const mesh of this.colliders.within(x-RADIUS,z-RADIUS,x+RADIUS,z+RADIUS)){
        const b=this.colliders.get(mesh);
        if(!mesh.visible || b.max.y<=y+.025 || b.min.y>=y+HEIGHT || outsideFootprint(b,x,z))continue;
        if(!mesh.userData.preciseCollision){
          const dy=Math.max(low-b.max.y,b.min.y-high,0);
          if(boxHorizontalDistance(b,x,z)+dy*dy<r2)return null;
          continue;
        }
        let exit=Infinity,outward=false;
        const middle=(low+high)/2;
        for(const face of facesOf(mesh)){
          if(outsideFootprint(face.box,x,z))continue;
          if(face.box.max.y>=low-RADIUS && face.box.min.y<=high+RADIUS &&
              axisDistance(face,x,z,low,high)<r2)return null;
          if(b.min.y<middle && b.max.y>middle && Math.abs(face.normal.y)>.0001 && overFace(face.tri,x,z)){
            const h=planeHeight(face,x,z);
            if(h>=middle && h<exit){exit=h;outward=face.normal.y>0;}
          }
        }
        if(outward)return null;
      }
      return V(x,y,z);
    }
    respawn() {
      this.hintTurn=null;this.jumpBuffer=0;this.groundGrace=0;this.physicsRemainder=0;this.ySpeed=0;
      const anchors=(this.world.checkpoints||[]).slice(0,this.checkpoint+1).reverse();
      anchors.push(this.world.spawn);
      let safe=null;
      for(const anchor of anchors){
        for(const radius of [0,.64,1.25,2.2,3.25]){
          const count=radius?12:1;
          for(let i=0;i<count;i++){
            const angle=2*Math.PI*i/count;
            safe=this.recoveryPoint(anchor.x+Math.cos(angle)*radius,anchor.z+Math.sin(angle)*radius,anchor.y);
            if(safe)break;
          }
          if(safe)break;
        }
        if(safe)break;
      }
      if(!safe){
        for(const p of (this.footprints||[]).slice().reverse()){
          safe=this.recoveryPoint(p.x,p.z,p.y);if(safe)break;
        }
      }
      this.needsGround=!safe;this.grounded=!!safe;this.feet.copy(safe||this.world.spawn);
      this.yaw=this.world.yaw??0;this.pitch=this.world.pitch??0;this.pose();
      if(!safe)this.notify('The landings have been cut away. Undo a print to restore your footing.');
      return !!safe;
    }
    pose() {
      this.camera.position.copy(this.feet); this.camera.position.y += EYE;
      this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
      this.camera.updateMatrixWorld(true);
    }
    updateHand(dt) {
      if (!this.hand) return;
      const walking = this.touchMove.lengthSq() || ['KeyW','KeyA','KeyS','KeyD'].some(k => this.keys.has(k));
      const bob = !this.reducedMotion && walking && this.grounded ? .006*Math.sin(this.elapsed*11) : 0;
      const eject = this.phase==='ejecting' ? this.progress : null;
      this.hand.userData.setPose?.({aim:this.cameraAim,equip:this.cameraEquip,bob,
        aspect:this.camera.aspect,height:this.height,fov:this.camera.fov,tangent:this.tangent(),eject,holding:!!this.held});
      if(this.held){
        const angle=this.phase==='rotating'?this.transition.angle:this.held.quarterTurns*90;
        this.hand.userData.setHeld(this.held.texture,this.photoLift,this.photoEquip,angle);
      }else this.hand.userData.setEjection?.(this.developing?.texture || null,eject || 0);
    }
    filmSize() { return Math.min(380, Math.min(this.width || innerWidth, this.height || innerHeight) * .52); }
    setRenderQuality(value) {
      if(!['auto','performance','high'].includes(value))return;
      this.renderQuality=value;this.autoScale=1;this.frameAverage=0;this.slowFrames=this.fastFrames=0;
      if(this.width&&this.height)this.applyResolution(this.width,this.height);
    }
    applyResolution(width,height) {
      const maxPixels=this.renderQuality==='performance'?440000:1650000;
      const preferred=this.renderQuality==='performance'?.65:Math.min(devicePixelRatio||1,1.5)*(this.renderQuality==='auto'?this.autoScale:1);
      const ratio=Math.min(preferred,Math.sqrt(maxPixels/(width*height)));
      this.renderer.setDrawingBufferSize(width,height,ratio);
    }
    adaptQuality(dt) {
      if(this.renderQuality!=='auto'||!this.active||dt<=0||this.transition)return;
      this.frameAverage=this.frameAverage?this.frameAverage*.82+Math.min(dt,.20)*.18:dt;
      this.slowFrames=this.frameAverage>.043?this.slowFrames+1:0;
      this.fastFrames=this.frameAverage<.019?this.fastFrames+1:0;
      let next=this.autoScale;
      if(this.slowFrames>=5)next=Math.max(.48,this.autoScale*.72);
      else if(this.fastFrames>=150)next=Math.min(1,this.autoScale+.08);
      if(next===this.autoScale)return;
      this.autoScale=next;this.slowFrames=this.fastFrames=0;this.frameAverage=0;
      this.applyResolution(this.width,this.height);
    }
    renderView(dt) {
      this.adaptQuality(dt);
      const renderer=this.renderer,camera=this.camera,scene=this.scene;
      const focus=this.cameraAim;
      if(!this.hand?.visible||focus<.001){renderer.render(scene,camera);return;}
      if(!this.finderPass){
        const quadScene=new T.Scene(),quadCamera=new T.OrthographicCamera(-1,1,1,-1,0,1);
        const material=new T.ShaderMaterial({
          uniforms:{garden:{value:null},screen:{value:new T.Vector2()},radius:{value:0},zoom:{value:0}},
          vertexShader:'varying vec2 point;void main(){point=uv;gl_Position=vec4(position.xy,0.,1.);}',
          fragmentShader:[
            'varying vec2 point;uniform sampler2D garden;uniform vec2 screen;uniform float radius,zoom;',
            'void main(){vec2 sampleAt=.5+(point-.5)/(1.+zoom);vec2 r=radius/screen;',
            'vec2 a=r*vec2(.92,.38),b=r*vec2(-.38,.92);',
            'gl_FragColor=.28*texture2D(garden,sampleAt)+.18*(texture2D(garden,sampleAt+a)+texture2D(garden,sampleAt-a)+texture2D(garden,sampleAt+b)+texture2D(garden,sampleAt-b));}'
          ].join('\n'),
          depthWrite:false,depthTest:true,toneMapped:false
        });
        const quad=new T.Mesh(new T.PlaneGeometry(2,2),material);quad.frustumCulled=false;quadScene.add(quad);
        const eye=new T.PerspectiveCamera();eye.layers.set(29);eye.matrixAutoUpdate=false;
        this.finderPass={quadScene,quadCamera,quad,material,eye,origin:new T.Vector2(),front:V(),shift:new T.Matrix4()};
      }
      const pass=this.finderPass;
      if(pass.garden!==scene){
        scene.traverse(obj=>{if(obj.isLight)obj.layers.enable(29);});pass.garden=scene;
      }
      const mask=camera.layers.mask,clear=renderer.autoClear,background=scene.background;
      try{
        // Keep the uncropped 65-degree world render and its native colour pipeline.
        // Only scenery enters the blur texture; foreground model edges stay sharp.
        camera.layers.disable(29);renderer.render(scene,camera);
        const w=this.canvas.width,h=this.canvas.height;
        if(!pass.texture||pass.texture.image.width!==w||pass.texture.image.height!==h){
          pass.texture?.dispose();pass.texture=new T.FramebufferTexture(w,h);
          pass.texture.minFilter=pass.texture.magFilter=T.LinearFilter;
          pass.material.uniforms.garden.value=pass.texture;
        }
        renderer.copyFramebufferToTexture(pass.origin,pass.texture);
        pass.material.uniforms.screen.value.set(this.width,this.height);
        pass.material.uniforms.radius.value=2.25*focus;
        // The hand starts lifting first. The last portion of the approach
        // gently tightens the surround, following the same pose in reverse.
        const lens=clamp((focus-.035)/.965,0,1);
        const approach=lens*(.55+.45*lens)*T.MathUtils.smoothstep(lens,0,.14);
        pass.material.uniforms.zoom.value=.06*approach;
        renderer.autoClear=false;
        // A longer focal length for the hand camera keeps the rigid eyecup's
        // rear lip from swallowing the field. Its front aperture projects
        // onto precisely the same pixels throughout the lift and ejection.
        const eye=pass.eye;
        const depth=Math.max(.08,-pass.front.copy(this.hand.userData.finder.center).applyMatrix4(this.hand.matrix).z);
        const offset=.90*focus,focal=(depth+offset)/depth;
        eye.projectionMatrix.copy(camera.projectionMatrix);
        eye.projectionMatrix.elements[0]*=focal;eye.projectionMatrix.elements[5]*=focal;
        eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
        eye.matrix.copy(camera.matrixWorld).multiply(pass.shift.makeTranslation(0,0,offset));
        eye.matrixWorldNeedsUpdate=true;
        scene.background=null;renderer.clearDepth();
        this.hand.userData.finder.aperture.visible=true;
        renderer.render(scene,eye);
        // The camera has written its actual silhouette to the fresh depth
        // buffer. Only uncovered samples run the garden filter, including
        // the uncovered portion of an antialiased housing edge.
        renderer.render(pass.quadScene,pass.quadCamera);
      }finally{this.hand.userData.finder.aperture.visible=false;camera.layers.mask=mask;renderer.autoClear=clear;scene.background=background;}
    }
    resize() {
      const w = Math.round(this.canvas.clientWidth || innerWidth), h = Math.round(this.canvas.clientHeight || innerHeight);
      if (w === this.width && h === this.height) return;
      this.width = w; this.height = h;
      this.applyResolution(w,h);
      this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.emit();
    }
    tangent() { return this.filmSize() / this.height * Math.tan(T.MathUtils.degToRad(this.camera.fov / 2)); }
    setPhase(phase,seconds=0,extra=null) {
      if (this.reducedMotion && phase!=='ejecting' && phase!=='placing') seconds=Math.min(seconds,.09);
      this.phase=phase; this.progress=seconds ? 0 : 1;
      this.transition=seconds || phase==='placing' ? {time:0,duration:seconds,last:performance.now(),fromAim:this.cameraAim,
        fromEquip:this.cameraEquip,fromPhotoEquip:this.photoEquip,fromLift:this.photoLift,...extra} : null;
      if (phase==='ejecting') this.mode='print';
      else if (this.equipment==='camera' && (phase==='raising' || phase==='aimed')) this.mode='aim';
      else if (this.held && (phase==='held'||phase==='placing'||(phase==='rotating'&&this.photoLift===1))) this.mode='place';
      else this.mode='explore';
      this.emit();
    }
    equipCamera() { return this.switchEquipment(null); }
    selectPhoto(id) { return this.equipPhoto(id); }
    equipPhoto(id) {
      if (!this.active) return false;
      const selected=id ?? this.developing?.serial ?? this.selectedPhotoId ?? this.inventory.at(-1)?.serial;
      if (selected==null) { this.notify('Take a photograph to add a print to your inventory.'); return false; }
      return this.switchEquipment(selected);
    }
    cyclePhoto(direction) {
      if (!this.active || !this.inventory.length) return;
      const current=this.pendingEquipment?.id ?? this.selectedPhotoId;
      const i=this.inventory.findIndex(p=>p.serial===current), n=this.inventory.length;
      this.equipPhoto(this.inventory[(i+Math.sign(direction)+n)%n].serial);
    }
    cycleEquipment(direction) {
      if (!this.inventory.length && !this.developing) return;
      const ids=[null,...this.inventory.map(p=>p.serial)];
      if (this.developing) ids.push(this.developing.serial);
      const selected=this.pendingEquipment ? this.pendingEquipment.id : this.held?.serial ?? null;
      const next=(ids.indexOf(selected)+Math.sign(direction)+ids.length)%ids.length;
      this.switchEquipment(ids[next]);
    }
    switchEquipment(id,raiseFinder=false) {
      if (!this.active || this.phase==='placing') return false;
      if (id!==null && !this.inventory.some(p=>p.serial===id) && id!==this.developing?.serial) return false;
      if (this.phase==='ejecting' || this.phase==='rotating') {
        this.pendingEquipment={id,raiseFinder}; return true;
      }
      if (this.phase==='holstering') {
        this.pendingEquipment={id,raiseFinder}; return true;
      }
      if (id===(this.held?.serial ?? null)) {
        if (raiseFinder && this.phase==='equipping') {this.transition.raiseFinder=true;return true;}
        if (this.held && (this.phase==='held'||this.phase==='raising')) this.toggleAim();
        else if (!this.held && (this.phase==='aimed' || this.phase==='raising')) this.toggleAim();
        return true;
      }
      this.pendingEquipment={id,raiseFinder}; this.sound('stow'); this.setPhase('holstering',id!==null ? .27 : .345);
      return true;
    }
    beginEquip(id,raiseFinder=false) {
      const photo=this.inventory.find(p=>p.serial===id) || null;
      this.pendingEquipment=null; this.held=photo; this.equipment=photo?'photo':'camera';
      this.cameraAim=0; this.cameraEquip=0; this.photoLift=0;this.photoEquip=0;
      if (photo) this.selectedPhotoId=photo.serial;
      this.cb.photo?.(photo?.image || '');
      this.sound('equip'); this.setPhase('equipping',photo ? .33 : .44,{raiseFinder});
    }
    toggleFinder() {
      if (this.equipment==='camera' && !['ejecting','equipping','holstering'].includes(this.phase)) this.toggleAim();
      else this.switchEquipment(null,true);
    }
    toggleAim() {
      if (!this.active || ['placing','ejecting','equipping','holstering','rotating'].includes(this.phase)) return;
      const lower=['aimed','held','raising'].includes(this.phase);
      this.sound(lower?'lower':'raise');
      const seconds=this.held ? (lower ? .40 : .47) : (lower ? .57 : .66);
      this.setPhase(lower ? 'lowering' : 'raising',seconds);
    }
    action() {
      if (!this.active) return;
      if (this.phase==='idle' || this.phase==='carried' || this.phase==='lowering') this.toggleAim();
      else if (this.phase==='aimed') this.capture();
      else if (this.phase==='held') this.place();
      else if (this.phase==='raising' || this.phase==='rotating') this.transition.primaryQueued=true;
    }
    capture() {
      if (!this.active || this.phase!=='aimed') return;
      this.sound('shutter');
      let photo;
      try { photo=this.capturePhoto(); }
      catch (error) { console.error(error);this.notify('Exposure failed. Try taking the photograph again.');return; }
      photo.serial=++this.shots; photo.quarterTurns=0;
      this.developing=photo;
      this.hand?.userData.setExposureCount?.(this.shots);
      this.setPhase('ejecting',2.08);
    }
    insertPrint(photo) {
      if (!this.inventory.includes(photo)) this.inventory.push(photo);
      this.inventory.sort((a,b)=>a.serial-b.serial);
      this.selectedPhotoId=photo.serial;
    }
    discardPhoto(id=this.held?.serial) {
      if (!this.active || id==null || this.transition) return false;
      const i=this.inventory.findIndex(p=>p.serial===id);
      if (i<0) return false;
      const [photo]=this.inventory.splice(i,1);
      if (this.selectedPhotoId===id) this.selectedPhotoId=this.inventory.at(-1)?.serial ?? null;
      if (this.held===photo) this.beginEquip(null);
      releaseExposure(photo); this.emit(); this.notify('Print discarded');
      return true;
    }
    rotatePrint() {
      if (!this.active || !this.held) return;
      if (this.phase==='rotating') {
        this.transition.queuedTurns=(this.transition.queuedTurns+1)%4;
        return;
      }
      if (this.phase!=='held'&&this.phase!=='carried') return;
      const start=this.held.quarterTurns*90;
      this.setPhase('rotating',.44,{start,angle:start,queuedTurns:0,returnPhase:this.phase});
    }
    place() {
      if (!this.active || this.phase!=='held' || !this.held) return;
      this.camera.updateMatrixWorld(true);
      this.setPhase('placing',0,{viewPosition:this.camera.position.clone(),viewRotation:this.camera.quaternion.clone()});
      this.commitPlacement();
    }
    commitPlacement() {
      const photo=this.held, history={photo,removed:[],added:[],materials:new Set()};
      this.camera.position.copy(this.transition.viewPosition);this.camera.quaternion.copy(this.transition.viewRotation);
      this.scene.updateMatrixWorld(true);
      try { this.applyPhoto(photo,history); }
      catch (error) {
        console.error(error);this.restorePlacement(history);this.setPhase('held');
        this.notify('Placement failed. The print is still in your inventory.');return;
      } finally {this.pose();}
      this.history.push(history); this.placements++;
      this.inventory=this.inventory.filter(p=>p!==photo);
      this.selectedPhotoId=this.inventory.at(-1)?.serial ?? null;
      this.transition.committed=true; this.renderer.shadowMap.needsUpdate=true;
      this.sound('place');
      this.beginEquip(null);
    }
    advanceEquipment(now) {
      const t=this.transition;
      if (!t) return;
      // Shader compilation and disk reads can cause a long frame. Keep the
      // camera lift, ejection and transfer visible through those stalls.
      const dt=clamp((now-t.last)/1000,0,.3);
      t.time=Math.min(t.duration,t.time+dt); t.last=now;
      const p=this.progress=t.time/t.duration, ease=p*p*p*(10+p*(-15+6*p));
      const lerp=T.MathUtils.lerp;
      switch(this.phase) {
        case 'raising': case 'lowering': {
          const target=this.phase==='raising'?1:0;
          if (this.held) this.photoLift=lerp(t.fromLift,target,ease);
          else this.cameraAim=lerp(t.fromAim,target,ease);
          if (p>=1) {
            if (target && t.primaryQueued && !t.atEye) {t.atEye=true;this.emit();return;}
            this.setPhase(target ? (this.held?'held':'aimed') : (this.held?'carried':'idle'));
            if (t.primaryQueued && target) this.action();
            return;
          }
          break;
        }
        case 'holstering':
          this.cameraEquip=lerp(t.fromEquip,0,ease); this.cameraAim=lerp(t.fromAim,0,ease);
          this.photoLift=lerp(t.fromLift,0,ease);this.photoEquip=lerp(t.fromPhotoEquip,0,ease);
          if (p>=1) { const next=this.pendingEquipment;this.beginEquip(next?.id ?? null,next?.raiseFinder);return; }
          break;
        case 'equipping':
          if (this.held) this.photoEquip=ease; else this.cameraEquip=ease;
          if (p>=1) { this.setPhase(this.held?'carried':'idle');if(t.raiseFinder && !this.held)this.toggleAim();return; }
          break;
        case 'rotating':
          t.angle=t.start+90*ease;
          if (p>=1) {
            this.held.quarterTurns=(this.held.quarterTurns+1)%4;
            const next=this.pendingEquipment;this.pendingEquipment=null;
            this.setPhase(t.returnPhase);
            if (next) this.switchEquipment(next.id,next.raiseFinder);
            else if (t.queuedTurns) {
              this.rotatePrint();
              this.transition.queuedTurns=t.queuedTurns-1;
              this.transition.primaryQueued=t.primaryQueued;
            } else if (t.primaryQueued) this.action();
            return;
          }
          break;
        case 'ejecting': {
          const lower=clamp(p/.29,0,1);this.cameraAim=t.fromAim*(1-lower*lower*lower*(10+lower*(-15+6*lower)));
          if(p>=.30 && !this.developing.warmMaterials)this.preparePrintPrograms(this.developing);
          else if(p>=.36 && dt<.055)this.warmPrintDraw(this.developing);
          if (!t.motor && p>=.215) { t.motor=true;this.sound('print'); }
          if (!t.released && p>=.64) { t.released=true;this.sound('filmRelease'); }
          if (p>=1) {
            // Finish the flight into the left hand before accepting input.
            if (!t.paperAtFinder) {t.paperAtFinder=true;this.emit();return;}
            const photo=this.developing, next=this.pendingEquipment;
            this.developing=null; this.pendingEquipment=null;
            this.insertPrint(photo);
            this.held=photo;this.equipment='photo';this.cameraAim=0;this.cameraEquip=0;this.photoLift=0;this.photoEquip=1;
            this.cb.photo?.(photo.image);this.sound('equip');this.setPhase('carried');
            if (next && next.id!==photo.serial) this.switchEquipment(next.id,next.raiseFinder);
            return;
          }
          break;
        }
      }
      this.emit();
    }
    candidates(planes) {
      const result = [];
      for (const mesh of visibleObjects(this.scene)) {
        if (!mesh.isInstancedMesh) {
          if (testBox(bounds(mesh), planes)) result.push(mesh);
          continue;
        }
        // Retain individual source transforms while the garden renders in batches.
        // A print can copy one arch or carve one tree without changing its neighbours.
        let instances = this.instanceCache.get(mesh);
        if (!instances) {
          const local = new T.Matrix4();
          if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
          instances = [];
          for (let i = 0; i < mesh.count; ++i) {
            mesh.getMatrixAt(i, local);
            const world = new T.Matrix4().multiplyMatrices(mesh.matrixWorld, local);
            instances.push({world, local:local.clone(), box:mesh.geometry.boundingBox.clone().applyMatrix4(world),
              i, batch:mesh, hidden:false, proxy:null});
          }
          this.instanceCache.set(mesh, instances);
        }
        for (const item of instances) {
          if (item.hidden || !testBox(item.box, planes)) continue;
          if (!item.proxy) {
            item.proxy = new T.Mesh(mesh.geometry, mesh.material);
            if(mesh.instanceColor){
              const tint=new T.Color();mesh.getColorAt(item.i,tint);
              if(tint.r!==1||tint.g!==1||tint.b!==1){
                this.donorTints??=new Set();
                item.proxy.material=instanceSurface(mesh.material,tint,this.donorTints);
              }
            }
            item.proxy.matrixWorld.copy(item.world);
            item.proxy.userData.instance = item;
          }
          result.push(item.proxy);
        }
      }
      return result;
    }
    capturePhoto() {
      this.pose(); this.scene.updateMatrixWorld(true);
      const renderer=this.renderer,tan=this.tangent(),planes=cameraPlanes(this.camera,tan);
      const candidates=this.candidates(planes);
      const {visible,depth}=this.readVisibility(candidates,tan);
      const shutter=this.camera.clone(false);
      shutter.layers.disable(29);shutter.aspect=1;shutter.fov=T.MathUtils.radToDeg(2*Math.atan(tan));shutter.updateProjectionMatrix();
      if(!this.filmTarget){
        this.filmTarget=new T.WebGLRenderTarget(INK_SIZE,INK_SIZE,{colorSpace:renderer.outputColorSpace,
          samples:renderer.capabilities.isWebGL2?Math.min(4,renderer.capabilities.maxSamples):0});
        // Three r160's display-target path applies the same per-material
        // tone mapping and output transfer as the screen, including ink.
        this.filmTarget.isXRRenderTarget=true;
        if(renderer.capabilities.isWebGL2)this.filmTarget.texture.internalFormat='RGBA8';
        this.filmBytes=new Uint8Array(INK_SIZE*INK_SIZE*4);
      }
      const target=this.filmTarget,previous=renderer.getRenderTarget();
      let skyLayer,paper;
      try{
        renderer.setRenderTarget(target);
        const sky=shutter.clone(false);sky.layers.set(27);
        renderer.render(this.scene,sky);skyLayer=squareExposure(renderer,target,this.filmBytes);
        // Three r160 leaves the resolved framebuffer bound after readback.
        // Select the multisample draw buffer again for the actual exposure.
        renderer.setRenderTarget(target);
        renderer.render(this.scene,shutter);paper=squareExposure(renderer,target,this.filmBytes);
      }finally{
        renderer.setRenderTarget(previous);
      }
      const image=paper.canvas.toDataURL('image/jpeg',.94),texture=new T.CanvasTexture(paper.canvas);
      texture.generateMipmaps=false; texture.minFilter=T.LinearFilter;
      const backdrop = skyTexture(skyLayer.canvas);
      const local=this.camera.matrixWorldInverse,records=[],pigments=new Map();
      const atShutter=m=>{
        if(Array.isArray(m))return m.map(atShutter);
        if(!m.userData.captureMutable)return m;
        if(!pigments.has(m)){
          const frozen=m.clone();
          frozen.userData.captureMutable=false;
          frozen.onBeforeCompile=m.onBeforeCompile;frozen.customProgramCacheKey=()=>m.customProgramCacheKey();
          pigments.set(m,frozen);
        }
        return pigments.get(m);
      };
      for (let i=0;i<candidates.length;i++) {
        const mesh=candidates[i], id=visible.get(mesh)||0;
        const heavy=mesh===this.world.weightSource||mesh.userData.counterweight;
        // Structural pieces behind a facade belong to the same 3D volume.
        // A completely hidden puzzle weight is not a photographed subject.
        if(heavy&&!id)continue;
        const shared=containsBox(mesh.userData.instance?.box||bounds(mesh),planes);
        // Use the already deformed physical mesh for a new donor. Its original
        // model remains available to the instanced visibility pass below.
        const template=mesh.userData.printTemplate?.projected?null:mesh.userData.printTemplate;
        const transform=shared?new T.Matrix4().multiplyMatrices(local,mesh.matrixWorld):null;
        if(transform&&template)transform.multiply(template.pose);
        const geometry=shared?(template?.geometry||mesh.geometry):clipMesh(mesh,planes,false,local);
        if (geometry) {
          const mass=heavy?solidVolume(geometry)*Math.abs(transform?.determinant()??1)/this.weightVolume:0;
          const box=geometry.boundingBox.clone();
          if(transform)box.applyMatrix4(transform);
          let snapshots;
          if(this.weights.bodies.has(mesh)){
            snapshots=new Map();
            for(const m of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
              const ink=freezeInk(m);if(ink)snapshots.set(m,ink);
            }
          }
          records.push({geometry,local:transform,bounds:box,material:atShutter(mesh.material),id,source:mesh,mass,snapshots,
            backdrop:!!mesh.userData.photoBackdrop,solid:this.isPrintSolid(mesh)});
        }
      }
      const sample = visible.has(this.world.sample)?this.world.sample:null;
      const weight=records.reduce((best,r)=>r.mass>=.50&&r.mass>(best?.mass||0)?r:best,null);
      const sight=this.world.shots?.landscapeCapture;
      const landscape=!!sight && this.feet.distanceTo(sight.from)<2 &&
        this.camera.getWorldDirection(V()).dot(sight.at.clone().sub(this.camera.position).normalize())>.91;
      const depthLog=Math.log2(1+this.camera.far)/65535;
      const photo = {records,image,texture,backdrop,depth,depthLog,pigments,sample,weight,landscape,...printLayout(records),cameraMatrix:this.camera.matrixWorld.clone(),tangent:tan,quarterTurns:0};
      retainExposure(photo);
      return photo;
    }
    readVisibility(candidates, tangent) {
      const renderer = this.renderer, visible = new Map();
      const idSize = INK_SIZE, bytes = new Uint8Array(idSize * idSize * 4);
      const depth = new T.DataTexture(bytes,idSize,idSize);
      depth.needsUpdate=true;
      if (!candidates.length) return {visible,depth};
      const target = this.maskTarget??=new T.WebGLRenderTarget(idSize,idSize,{minFilter:T.NearestFilter,magFilter:T.NearestFilter});
      const camera = this.camera.clone(false); camera.aspect = 1; camera.layers.disable(29);
      camera.fov = T.MathUtils.radToDeg(2 * Math.atan(tangent)); camera.updateProjectionMatrix();
      const maskScene = new T.Scene(); maskScene.background = new T.Color(0);
      const originalTarget = renderer.getRenderTarget();
      const shadows = renderer.shadowMap.enabled, tone = renderer.toneMapping;
      const masks=this.maskMaterials??=new Map(),groups = new Map();
      const ownerPage=this.maskOwnerPage??={value:false};
      function maskFor(source) {
        if(Array.isArray(source))return source.map(maskFor);
        const key=[camera.far,source.side,source.visible,source.alphaTest,source.alphaTest&&source.map?.id,source.alphaMap?.id].join('/');
        if(masks.has(key))return masks.get(key);
        const mask=new T.MeshBasicMaterial({side:source.side,fog:false,toneMapped:false,
          alphaTest:source.alphaTest,map:source.alphaTest?source.map:null,alphaMap:source.alphaMap||null});
        mask.visible=source.visible;
        mask.onBeforeCompile=shader=>{
          const vary='varying vec3 inkOwner;varying float inkDepth;\n';
          shader.vertexShader=vary+shader.vertexShader.replace('#include <project_vertex>',
            '#include <project_vertex>\n mvPosition/=mvPosition.w;gl_Position=projectionMatrix*mvPosition;inkDepth=-mvPosition.z;inkOwner=instanceColor;');
          shader.uniforms.inkDepthScale={value:65535/Math.log2(1+camera.far)};
          shader.uniforms.inkOwnerPage=ownerPage;
          shader.fragmentShader='uniform float inkDepthScale;uniform bool inkOwnerPage;\n'+vary+shader.fragmentShader.replace('#include <dithering_fragment>',[
            '#include <dithering_fragment>',
            'float packedDepth=floor(clamp(log2(1.+inkDepth)*inkDepthScale,0.,65535.)+.5);',
            'gl_FragColor=inkOwnerPage?vec4(inkOwner,1.):vec4(inkOwner.rg,floor(packedDepth/256.)/255.,mod(packedDepth,256.)/255.);'
          ].join('\n'));
        };
        masks.set(key,mask);return mask;
      }
      const add = (mesh, matrix, id) => {
        const mask=maskFor(mesh.material);
        // Repeated prints of the same model can share one instanced draw
        // in the shutter even though their colliders and ink are independent.
        const template=mesh.userData.printTemplate,geometry=template?.geometry||mesh.geometry;
        if(template)matrix=new T.Matrix4().multiplyMatrices(matrix,template.pose);
        const key=geometry.id+':'+(Array.isArray(mask)?mask.map(m=>m.id).join('/'):mask.id);
        let group=groups.get(key);
        if(!group){group={geometry,material:mask,items:[]};groups.set(key,group);}
        group.items.push({matrix,id});
      };
      candidates.forEach((m, i) => add(m, m.matrixWorld, i + 1));
      // Opaque, non-printable surfaces can still hide printable objects.
      this.scene.traverseVisible(m => {
        if (!m.isMesh || m.userData.renderBatch || m.userData.photoBackdrop || !m.layers.test(camera.layers) ||
            m.material?.side === T.BackSide || m.material?.transparent) return;
        let ancestor=m;
        while(ancestor&&!ancestor.userData.noPhoto)ancestor=ancestor.parent;
        if(!ancestor)return;
        if(m.isInstancedMesh){
          const matrix=new T.Matrix4();
          for(let i=0;i<m.count;i++){m.getMatrixAt(i,matrix);add(m,matrix.clone().premultiply(m.matrixWorld),0);}
        }else add(m,m.matrixWorld,0);
      });
      try {
        const color = new T.Color();
        for (const {geometry,material,items} of groups.values()) {
          const batch = new T.InstancedMesh(geometry,material,items.length);
          // The scene candidates already passed the shutter bounds. An
          // affine bounding sphere cannot bound a projective instance.
          batch.frustumCulled=false;
          items.forEach(({matrix, id}, i) => {
            batch.setMatrixAt(i, matrix);
            const owner=id?1+(id-1)%65535:0;
            color.setRGB((owner&255)/255,(owner>>8)/255,id?Math.floor((id-1)/65535)/255:0);
            batch.setColorAt(i, color);
          });
          maskScene.add(batch);
        }
        renderer.shadowMap.enabled = false; renderer.toneMapping = T.NoToneMapping;
        renderer.setRenderTarget(target); renderer.render(maskScene, camera);
        renderer.readRenderTargetPixels(target, 0, 0, idSize, idSize, bytes);
        // A deeply nested print can exceed sixteen bits of object IDs. Only
        // that case needs another pass to attribute visible puzzle pieces.
        let pages;
        if(candidates.length>65535){
          pages=new Uint8Array(bytes.length);ownerPage.value=true;
          renderer.render(maskScene,camera);
          renderer.readRenderTargetPixels(target,0,0,idSize,idSize,pages);
        }
        const seen=new Uint8Array(candidates.length+1);
        for (let i = 0; i < bytes.length; i += 4) {
          const owner=bytes[i]+(bytes[i+1]<<8),id=owner+(pages?65535*pages[i+2]:0);
          if(owner && !seen[id] && candidates[id-1]){seen[id]=1;visible.set(candidates[id-1],owner);}
        }
      } finally {
        ownerPage.value=false;
        for (const batch of maskScene.children) batch.dispose();
        renderer.shadowMap.enabled = shadows; renderer.toneMapping = tone;
        renderer.setRenderTarget(originalTarget);
      }
      return {visible,depth};
    }
    isSkyPrint(photo) {
      if(!photo||photo.weight)return false;
      if(photo.openSky!==undefined)return photo.openSky;
      const foreground=new Set(photo.records.filter(r=>r.id && r.solid && r.bounds.max.z>-10).map(r=>r.id));
      if(!foreground.size)return photo.openSky=true;
      const mask=photo.depth?.image;
      if(!mask?.data)return false;
      // A little of the brass sky window can enter the corners of a genuine
      // sky exposure. Judge visible pixels, including the central subject.
      let near=0,centerNear=0,centerCount=0;
      for(let iy=0;iy<32;iy++)for(let ix=0;ix<32;ix++){
        const x=Math.floor((ix+.5)*mask.width/32),y=Math.floor((iy+.5)*mask.height/32);
        const i=4*(y*mask.width+x),d=mask.data;
        const central=Math.abs(ix-15.5)<8 && Math.abs(iy-15.5)<8;
        if(central)centerCount++;
        if(foreground.has(d[i]+256*d[i+1]) && (d[i+2]*256+d[i+3])*photo.depthLog<Math.log2(11)){
          near++;if(central)centerNear++;
        }
      }
      return photo.openSky=near<.14*32*32 && centerNear<.02*centerCount;
    }
    preparePrintPrograms(photo) {
      // The exposure already knows its surface types, even though the player
      // can still place it anywhere. Submit their shaders while the film feeds.
      const group=new T.Group(), variants=new Set(), identity=new T.Matrix4();
      const parallel=this.renderer.extensions.has('KHR_parallel_shader_compile');
      photo.warmMaterials=new Set();photo.warmProbes=[];
      const add=(geometry,material)=>{
        photo.warmMaterials.add(material);
        // Without a nonblocking readiness query, only submit the program.
        if(!parallel){group.add(new T.Mesh(geometry,material));return;}
        // Drivers may specialize a linked program on its first actual draw.
        // A zero-area triangle exercises that path without covering a pixel.
        const triangle=new T.BufferGeometry();
        for(const [name,attr] of Object.entries(geometry.attributes)){
          triangle.setAttribute(name,new T.Float32BufferAttribute(new Float32Array(3*attr.itemSize),attr.itemSize));
        }
        const info=printedMaterials.get(material);
        if(info.layers.some(l=>l.id<0))for(let i=0;i<info.layers.length;i+=4){
          const size=Math.min(4,info.layers.length-i);
          triangle.setAttribute('photoOwners'+i,new T.Float32BufferAttribute(new Float32Array(3*size),size));
        }
        const mesh=new T.Mesh(triangle,material);
        mesh.frustumCulled=false;mesh.userData.noPhoto=true;mesh.receiveShadow=true;
        group.add(mesh);photo.warmProbes.push(mesh);
      };
      const limit=Math.max(1,Math.floor((this.renderer.capabilities.maxTextures-7)/2));
      for(const rec of photo.records){
        for(const source of Array.isArray(rec.material)?rec.material:[rec.material]){
          const previous=rec.snapshots?.get(source)||printedMaterials.get(source);
          const base=previous?.base||source;
          const layers=(previous?.layers||[]).slice();
          if(layers.length<limit)layers.push({ink:photo.ink,id:rec.id,view:identity});
          const key=[base.type,base.customProgramCacheKey(),base.side,!!base.map,!!base.normalMap,base.vertexColors,
            Object.keys(base.defines||{}).join(','),layers.length,rec.geometry.attributes.color?.itemSize||0].join('/');
          if(variants.has(key))continue;
          variants.add(key);
          add(rec.geometry,inkMaterial(base,identity,layers));
          add(rec.geometry,inkMaterial(base,identity,layers.map(layer=>({...layer,id:-1}))));
        }
      }
      this.renderer.compile(group,this.camera,this.scene);
      this.renderer.initTexture(photo.depth);this.renderer.initTexture(photo.backdrop);
    }
    warmPrintDraw(photo) {
      const mesh=photo.warmProbes?.[0];
      if(!mesh)return;
      // Readiness is polled on active game frames only. Restart or disposal
      // can release every program immediately, with no outstanding timer.
      const program=this.renderer.properties.get(mesh.material).currentProgram;
      if(!program?.isReady())return;
      photo.warmProbes.shift();
      this.scene.add(mesh);
      mesh.onAfterRender=()=>{mesh.removeFromParent();mesh.geometry.dispose();};
    }
    addResult(mesh, solid, history, precise = true) {
      this.scene.add(mesh); mesh.updateMatrixWorld(true);
      mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.userData.printed = true;
      if (solid) {
        this.solidSet.add(mesh); this.colliders.set(mesh, bounds(mesh));
        mesh.userData.preciseCollision = precise;
      }else mesh.userData.noCollision=true;
      history.added.push(mesh);
    }
    replace(mesh, history) {
      this.setHidden(mesh, true); history.removed.push(mesh);
    }
    batchPrintDraws(history) {
      // Keep every logical mesh for collision, clipping and the shutter ID
      // pass. Shared visual batches reduce draw calls without changing which
      // objects the next photograph sees or which portion an undo restores.
      const groups=new Map();
      for(const mesh of history.added){
        if(Array.isArray(mesh.material)||mesh.userData.counterweight||mesh.userData.photoBackdrop)continue;
        const ink=printedMaterials.get(mesh.material);
        const attrs=Object.entries(mesh.geometry.attributes);
        if(attrs.some(([,a])=>a.isInterleavedBufferAttribute))continue;
        // Nested prints can batch when every exposure and donor pose agrees.
        // Per-object visibility IDs travel as compact vertex attributes.
        const common=ink?.layers.length===1&&ink.layers[0].ink===history.photo.ink;
        const poses=ink&&!common?ink.space.elements.join(',')+';'+ink.layers.map(l=>
          l.ink.texture.id+':'+l.view.elements.join(',')).join(';'):ink?.layers[0].view.elements.join(',')||'';
        const key=(ink?'photo':'surface')+(ink?.base||mesh.material).id+';'+poses+';'+
          attrs.map(([n,a])=>n+a.itemSize+a.array.constructor.name+a.normalized).join('/');
        if(!groups.has(key))groups.set(key,[]);
        groups.get(key).push(mesh);
      }
      history.batches=[];
      for(const meshes of groups.values()){
        if(meshes.length<3)continue;
        const first=meshes[0],ink=printedMaterials.get(first.material);
        const count=meshes.reduce((sum,m)=>sum+m.geometry.attributes.position.count,0);
        const indices=meshes.reduce((sum,m)=>sum+(m.geometry.index?.count??m.geometry.attributes.position.count),0);
        const geometry=new T.BufferGeometry(),owners=[];
        if(ink)for(let i=0;i<ink.layers.length;i+=4){
          const size=Math.min(4,ink.layers.length-i);
          const attr=new T.Float32BufferAttribute(new Float32Array(count*size),size);
          geometry.setAttribute('photoOwners'+i,attr);owners.push(attr);
        }
        for(const [name,a] of Object.entries(first.geometry.attributes)){
          const array=new a.array.constructor(count*a.itemSize);let offset=0;
          for(const mesh of meshes){const src=mesh.geometry.attributes[name].array;array.set(src,offset);offset+=src.length;}
          geometry.setAttribute(name,new T.BufferAttribute(array,a.itemSize,a.normalized));
        }
        const packed=count>65535?new Uint32Array(indices):new Uint16Array(indices);
        let offset=0,vertex=0;
        for(const mesh of meshes){
          const g=mesh.geometry,n=g.attributes.position.count,len=g.index?.count??n;
          for(let j=0;j<len;j++)packed[offset+j]=vertex+(g.index?g.index.getX(j):j);
          if(ink)owners.forEach((attr,group)=>{
            const source=printedMaterials.get(mesh.material).layers;
            if(attr.itemSize===1){attr.array.fill(source[4*group].id,vertex,vertex+n);return;}
            for(let k=0;k<attr.itemSize;k++)for(let v=vertex;v<vertex+n;v++)attr.array[v*attr.itemSize+k]=source[4*group+k].id;
          });
          mesh.userData.visualRange={geometry,packed,start:offset,length:len};mesh.layers.set(28);
          offset+=len;vertex+=n;
        }
        geometry.setIndex(new T.BufferAttribute(packed.slice(),1));
        geometry.computeBoundingSphere();
        const material=ink?inkMaterial(ink.base,ink.space,ink.layers.map(layer=>({...layer,id:-1}))):first.material;
        if(ink)history.materials.add(material);
        const batch=new T.Mesh(geometry,material);batch.castShadow=batch.receiveShadow=true;
        batch.userData.noPhoto=batch.userData.renderBatch=true;this.scene.add(batch);history.batches.push(batch);
      }
    }
    setHidden(mesh, hidden) {
      const item = mesh.userData.instance;
      if (item) {
        item.hidden = hidden;
        item.batch.setMatrixAt(item.i, hidden ? new T.Matrix4().makeScale(0,0,0) : item.local);
        item.batch.instanceMatrix.needsUpdate = true;
      } else mesh.visible = !hidden;
      const range=mesh.userData.visualRange;
      if(range){
        const {geometry,packed,start,length}=range,index=geometry.index;
        if(hidden)index.array.fill(packed[start],start,start+length);
        else index.array.set(packed.subarray(start,start+length),start);
        index.needsUpdate=true;
      }
    }
    applyPhoto(photo,history) {
      history.weightMotion=this.weights.snapshot();
      const layerLimit=Math.max(1,Math.floor((this.renderer.capabilities.maxTextures-7)/2));
      const ratio = this.tangent() / photo.tangent;
      const roll = new T.Matrix4().makeRotationZ(-(photo.quarterTurns || 0) * Math.PI / 2);
      const targetMatrix = this.camera.matrixWorld.clone().multiply(roll).scale(V(ratio,ratio,1));
      const region=(far,scale=1)=>{
        const pose=targetMatrix.clone();if(far)pose.multiply(farProjection);
        if(scale!==1)pose.scale(V(scale,scale,scale));
        const view=pose.clone().invert(),cache=new Map();
        const boundary=far?new T.Plane(V(0,0,-1),-LIFE_SIZE_DEPTH):new T.Plane(V(0,0,1),LIFE_SIZE_DEPTH);
        return {far,pose,cache,boundary,material:r=>printMaterial(r.material,photo,view,r.id,cache,layerLimit,r.snapshots)};
      };
      const near=region(false),far=region(true),planes=cameraPlanes(this.camera,this.tangent(),photo.reach);
      const miniature=photo.miniature && region(false,photo.miniature.scale);
      for (const mesh of this.candidates(planes)) {
        if(mesh.userData.immutable || mesh.userData.instance?.batch.userData.immutable ||
            mesh===this.world.weightSource || mesh===this.world.plate?.mesh)continue;
        const geometry = clipMesh(mesh, planes, true);
        if(geometry===INTACT)continue;
        this.replace(mesh, history);
        if (geometry) {
          const body=this.weights.bodies.get(mesh);
          const result = new T.Mesh(geometry, body?separateInk(mesh.material,history.materials):mesh.material);
          this.addResult(result, this.solidSet.has(mesh), history);
          if(mesh.userData.photoBackdrop)this.markBackdrop(result);
          // A distant island can be solid in a photograph even when the
          // original set dressing did not need a walking collider.
          result.userData.noCollision=!this.isPrintSolid(mesh);
          if(body)this.weights.add(result,solidVolume(geometry)/this.weightVolume,body.velocity);
        }
      }
      for (const rec of photo.records) {
        const mesh=miniature && -rec.bounds.max.z>=photo.miniature.front
          ? exposeRegion(rec,miniature,rec.geometry,rec.local) : printedObject(rec,near,far);
        this.addResult(mesh,rec.solid,history);
        if(rec.backdrop)this.markBackdrop(mesh);
        if(rec.mass>0)this.weights.add(mesh,solidVolume(mesh.geometry)/this.weightVolume);
      }
      for(const r of miniature?[near,far,miniature]:[near,far])for(const material of r.cache.values())history.materials.add(material);
      const sky=skyPatch(photo,targetMatrix);
      this.scene.add(sky);history.added.push(sky);history.materials.add(sky.material);
      this.markBackdrop(sky);
      this.batchPrintDraws(history);
      this.evaluateRoute();
      this.weights.step(0);
    }
    markBackdrop(mesh) {
      mesh.userData.noCollision=mesh.userData.photoBackdrop=true;
      mesh.castShadow=mesh.receiveShadow=false;
    }
    restorePlacement(h) {
      for(const batch of h.batches||[]){batch.removeFromParent();batch.geometry.dispose();}
      for (const mesh of h.added) {
        this.weights.bodies.delete(mesh);
        this.scene.remove(mesh);this.solidSet.delete(mesh);this.colliders.delete(mesh);mesh.geometry.dispose();
      }
      for (const mesh of h.removed) this.setHidden(mesh,false);
      h.materials.forEach(material=>material.dispose());
      this.weights.restore(h.weightMotion);
      this.evaluateRoute();this.weights.step(0);
      this.renderer.shadowMap.needsUpdate = true;
    }
    undo() {
      if (!this.active || this.phase==='ejecting') return;
      if (this.phase==='placing' && !this.transition.committed) {
        this.setPhase('held'); this.notify('Placement cancelled');return;
      }
      const h=this.history.pop();
      if (!h) { this.notify('No placement to undo');return; }
      this.restorePlacement(h);this.placements--;
      this.insertPrint(h.photo);
      if (this.held===h.photo) {
        this.photoLift=1;this.setPhase('held');
      } else this.equipPhoto(h.photo.serial);
      this.sound('undo');this.notify('Print restored');this.emit();
    }
    wallAt(x, z, contact) {
      const old=this.feet, step=this.grounded?STEP:.012;
      const low=old.y+step+RADIUS, high=old.y+HEIGHT-RADIUS;
      if (x===old.x && z===old.z) return false;
      const limit=RADIUS*RADIUS-1e-7;
      for(const m of this.colliders.within(x-RADIUS,z-RADIUS,x+RADIUS,z+RADIUS)){
        const b=this.colliders.get(m);
        if (!m.visible || b.max.y<=low-RADIUS || b.min.y>=high+RADIUS || outsideFootprint(b,x,z)) continue;
        if (!m.userData.preciseCollision) {
          const dy=Math.max(low-b.max.y,b.min.y-high,0);
          const d=boxHorizontalDistance(b,x,z);
          if (d+dy*dy < limit && d < boxHorizontalDistance(b,old.x,old.z)-1e-10) {
            if (contact) contact.set(x-clamp(x,b.min.x,b.max.x), z-clamp(z,b.min.z,b.max.z)).normalize();
            return true;
          }
          continue;
        }
        for (const face of facesOf(m)) {
          const b=face.box;
          if (face.normal.y>=WALK_NORMAL || b.max.y<=low-RADIUS || b.min.y>=high+RADIUS || outsideFootprint(b,x,z)) continue;
          const distance=axisDistance(face,x,z,low,high);
          if (distance<limit && distance<axisDistance(face,old.x,old.z,low,high)-1e-10) {
            if (contact) {
              // The distance gradient also supplies the radial normal at triangle
              // edges, where sliding along the face normal alone catches corners.
              const e=.0005;
              contact.set(axisDistance(face,x+e,z,low,high)-axisDistance(face,x-e,z,low,high),
                axisDistance(face,x,z+e,low,high)-axisDistance(face,x,z-e,low,high)).normalize();
            }
            return true;
          }
        }
      }
      return false;
    }
    surfaceAt(x,z,top,bottom,sign) {
      let best=-Infinity;
      const overlapsHeight = box => {
        const min=sign>0?box.min.y:-box.max.y, max=sign>0?box.max.y:-box.min.y;
        return max>=bottom-.002 && min<=top+RADIUS+.002;
      };
      const accept=y=>{if (y>=bottom-.002 && y<=top+.002) best=Math.max(best,y);};
      for(const mesh of this.colliders.within(x-RADIUS,z-RADIUS,x+RADIUS,z+RADIUS)){
        const b=this.colliders.get(mesh);
        if (!mesh.visible || outsideFootprint(b,x,z) || !overlapsHeight(b)) continue;
        if (!mesh.userData.preciseCollision) {
          const room=RADIUS*RADIUS-boxHorizontalDistance(b,x,z);
          if (room>=0) accept((sign>0?b.max.y:-b.min.y)+Math.sqrt(room)-RADIUS);
          continue;
        }
        for (const face of facesOf(mesh)) {
          if (sign*face.normal.y<(sign>0?WALK_NORMAL:.025) || outsideFootprint(face.box,x,z) || !overlapsHeight(face.box)) continue;
          accept(faceSurface(face,x,z,sign));
        }
      }
      return best;
    }
    floorAt(x,z,top,bottom) { return this.surfaceAt(x,z,top,bottom,1); }
    ceilingAt(x,z,headFrom,headTo) { return -this.surfaceAt(x,z,-headFrom,-headTo,-1); }
    move(dt) {
      if(this.needsGround){this.pose();return;}
      const keys = this.keys;
      const arrowX = +keys.has('ArrowRight') - +keys.has('ArrowLeft'), arrowY = +keys.has('ArrowUp') - +keys.has('ArrowDown');
      if(arrowX||arrowY)this.hintTurn=null;
      if(this.hintTurn){
        const t=this.hintTurn;
        t.elapsed=Math.min(.46,t.elapsed+dt);
        const u=t.elapsed/.46,blend=u*u*(3-2*u);
        this.yaw=t.yaw+t.deltaYaw*blend;this.pitch=t.pitch+t.deltaPitch*blend;
        if(u>=1)this.hintTurn=null;
      }
      for(const mesh of this.world.gate?.solids||[]){
        if(mesh.userData.lastGateY!==mesh.position.y){
          mesh.userData.lastGateY=mesh.position.y;mesh.updateMatrixWorld(true);
          this.colliders.set(mesh,bounds(mesh));SOLID_FACES.delete(mesh);
        }
      }
      this.weights.step(dt);
      this.yaw -= arrowX * dt * 1.75; this.pitch = clamp(this.pitch + arrowY * dt * 1.35, -1.48, 1.48);
      const x = (+keys.has('KeyD') - +keys.has('KeyA')) + this.touchMove.x;
      const f = (+keys.has('KeyW') - +keys.has('KeyS')) + this.touchMove.y;
      const oldX=this.feet.x, oldZ=this.feet.z, wasGrounded=this.grounded;
      this.groundGrace = wasGrounded ? .095 : Math.max(0, (this.groundGrace || 0) - dt);
      this.jumpBuffer = Math.max(0, (this.jumpBuffer || 0) - dt);
      if (x || f) {
        const speed = (this.mode === 'explore' ? 4.15 : 3.35) * dt / Math.max(1, Math.hypot(x, f));
        const dx = (x * Math.cos(this.yaw) - f * Math.sin(this.yaw)) * speed;
        const dz = (-x * Math.sin(this.yaw) - f * Math.cos(this.yaw)) * speed;
        const normal=this.slideNormal;
        if (!this.wallAt(oldX+dx,oldZ+dz,normal)) {
          this.feet.x+=dx; this.feet.z+=dz;
        } else {
          const into=Math.min(0,dx*normal.x+dz*normal.y);
          const slideX=dx-into*normal.x, slideZ=dz-into*normal.y;
          if (into<0 && !this.wallAt(oldX+slideX,oldZ+slideZ)) {
            this.feet.x+=slideX;this.feet.z+=slideZ;
          } else {
            if (!this.wallAt(oldX+dx,oldZ)) this.feet.x+=dx;
            if (!this.wallAt(this.feet.x,oldZ+dz)) this.feet.z+=dz;
          }
        }
      }
      const previous = this.feet.y;
      this.ySpeed = Math.max(this.ySpeed - 15.5 * dt, -24);
      this.feet.y += this.ySpeed * dt;
      if (this.ySpeed <= 0) {
        const bottom=wasGrounded?Math.min(this.feet.y-.012,previous-.30):this.feet.y-.01;
        let floor = this.floorAt(this.feet.x, this.feet.z, previous+(wasGrounded?STEP:.028), bottom);
        if (floor>previous+.005 && Number.isFinite(this.ceilingAt(this.feet.x,this.feet.z,previous+HEIGHT-.002,floor+HEIGHT))) {
          this.feet.x=oldX;this.feet.z=oldZ;
          floor=this.floorAt(oldX,oldZ,previous+.005,bottom);
        }
        this.grounded = Number.isFinite(floor);
        if (this.grounded) {
          this.feet.y=floor;this.ySpeed=0;
          if(this.jumpBuffer>0) this.launchJump();
        }
      } else {
        const ceiling=this.ceilingAt(this.feet.x,this.feet.z,previous+HEIGHT-.002,this.feet.y+HEIGHT);
        if (Number.isFinite(ceiling)) { this.feet.y=ceiling-HEIGHT;this.ySpeed=0; }
      }
      if(this.grounded && (!this.footprints.length||this.footprints.at(-1).distanceToSquared(this.feet)>2.25)){
        this.footprints.push(this.feet.clone());if(this.footprints.length>80)this.footprints.shift();
      }
      if(this.feet.y< -5)this.respawn();
      this.pose();
      this.advanceJourney();
    }
    focusHint() {
      if (!this.world) return;
      const w = this.world;
      const stage=this.checkpoint,prints=[this.held,...this.inventory].filter(Boolean);
      const eyeLevel=p=>p.clone().add(V(0,1.1,0));
      let point,tip;
      const shots=w.shots||{};
      const frame=(shot,fallback,walkText,frameText,radius=.8)=>{
        if(shot && Math.hypot(this.feet.x-shot.from.x,this.feet.z-shot.from.z)>radius){
          point=eyeLevel(shot.from);tip=walkText;
        }else{point=shot?.at||fallback;tip=frameText;}
      };
      if(stage<0){
        if(this.spanReady){point=eyeLevel(w.checkpoints[0]);tip='Walk across the span you placed.';}
        else if(prints.some(p=>p.sample))frame(shots.bridgePlace,w.gap.center,
          'Carry the slab print to the matching mark facing the gap.','Line the printed stone up with the banks. Your angle and position determine the bridge.');
        else frame(shots.bridgeCapture,w.source,'Walk to the workshop sight facing the long slab.',
          'Photograph the suspended slab and its far landing.');
      }else if(stage===0){
        if(this.passageReady){point=eyeLevel(w.checkpoints[1]);tip='Walk through the opening you cut.';}
        else if(prints.some(p=>p.landscape||this.isSkyPrint(p)))frame(shots.wallPlace,w.wallTarget,
          'Follow the left causeway to the wall sight.','Place the print so its open sky crosses the wall at walking height.');
        else frame(shots.landscapeCapture,w.skyReference||w.wallTarget,
          'Follow the left causeway to the sight facing the distant island.','Frame the distant island, with sky at walking height and stone at the bottom of the photograph.');
      }else if(stage===1){point=eyeLevel(w.checkpoints[2]);tip='Follow the far landing to the short gallery steps.';}
      else if(!this.gateOpen&&!this.ended){
        if(prints.some(p=>p.weight?.mass>=.50))frame(shots.weightPlace,w.plate.center.clone().add(V(0,9,-.4)),
          'Stand on the floor button to the left of the stair shutter.','Place the cube overhead. Step aside so it lands on the button.',.65);
        else frame(shots.weightCapture,w.weightTarget,'Walk to the west edge of the button, left of the gate.',
          'Look beyond the button and photograph the cube on its stone platform.');
      }else if(w.gate&&this.feet.z>w.gate.mesh.position.z+.4){
        point=V(w.gate.mesh.position.x,this.feet.y+1.1,w.gate.mesh.position.z);tip='Walk through the shutter and climb the observatory stairs.';
      }else{point=eyeLevel(w.exit);tip=this.ended?'You have reached the observatory.':'Walk up to the brass rings beneath the dome.';}
      const dir = point.clone().sub(this.camera.position).normalize();
      const delta=Math.atan2(-dir.x,-dir.z)-this.yaw,deltaYaw=Math.atan2(Math.sin(delta),Math.cos(delta));
      const targetPitch=clamp(Math.asin(clamp(dir.y,-1,1)),-1.48,1.48);
      if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){
        this.hintTurn=null;this.yaw+=deltaYaw;this.pitch=targetPitch;this.pose();
      }else this.hintTurn={yaw:this.yaw,pitch:this.pitch,deltaYaw,deltaPitch:targetPitch-this.pitch,elapsed:0};
      return tip;
    }
    tick(now) {
      const dt = Math.max(0,Math.min((now - this.lastTime) / 1000, .20));
      this.lastTime = now;
      if (this.scene) {
        const oldWidth = this.width, oldHeight = this.height;
        this.resize();
        if (this.active) {
          const step=1/90;
          this.physicsRemainder=(this.physicsRemainder || 0)+dt;
          while (this.physicsRemainder>=step && this.active) {
            this.physicsRemainder-=step;this.move(step);
          }
          this.elapsed += dt;
          if (this.active) this.advanceEquipment(now);
          this.updateHand(dt);
          this.world.update?.(this.elapsed, dt);
          this.renderView(dt);
        } else if (oldWidth !== this.width || oldHeight !== this.height) {
          this.updateHand(0); this.renderView(0);
        }
      }
      this.frame = requestAnimationFrame(t => this.tick(t));
    }
    dispose() {
      this.pause(); cancelAnimationFrame(this.frame);
      this.listeners.forEach(fn => fn()); this.clearLevel();
      if(this.finderPass){
        this.finderPass.texture?.dispose();this.finderPass.quad.geometry.dispose();this.finderPass.material.dispose();
        this.finderPass=null;
      }
      this.renderer.dispose();
      this.scene = null;
    }
  }
  window.StillframeEngine = StillframeEngine;
})();
