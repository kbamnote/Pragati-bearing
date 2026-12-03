import * as THREE from "three";
import heroImage from "../assets/hero.webp";

const pitch = 1.48;
const ballRadius = .285;
const ballCount = 8;
const openingTilt = -.835;
const steps = 192;
const lerp = THREE.MathUtils.lerp;

async function photograph() {
  const image = new Image();
  image.src = heroImage;
  await image.decode();
  const texture = new THREE.Texture(image);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

// Recover the studio reflections from a chrome ball in the original hero photograph.
function studioProbe(photo) {
  const canvas = document.createElement("canvas");
  canvas.width = photo.image.width;
  canvas.height = photo.image.height;
  const ctx = canvas.getContext("2d", {willReadFrequently:true});
  ctx.drawImage(photo.image, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const w = 384, h = 192;
  const data = new Float32Array(w*h*4);
  const half = new THREE.Vector3();
  for (let y=0;y<h;y++) {
    const latitude = ((y+.5)/h-.5)*Math.PI;
    for (let x=0;x<w;x++) {
      const phi = ((x+.5)/w-.5)*Math.PI*2;
      half.set(Math.cos(phi)*Math.cos(latitude),Math.sin(latitude),1+Math.sin(phi)*Math.cos(latitude)).normalize();
      const pixel = 4*(Math.round(426-42*half.y)*canvas.width+Math.round(1094+42*half.x));
      const index = 4*(y*w+x);
      for (let channel=0;channel<3;channel++) {
        const value = pixels[pixel+channel]/255;
        data[index+channel] = Math.pow(value,2.2)*(1+2.8*Math.pow(value,12));
      }
      data[index+3]=1;
    }
  }
  const texture = new THREE.DataTexture(data,w,h,THREE.RGBAFormat,THREE.FloatType);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.needsUpdate = true;
  return texture;
}

// Trace each annular face and side wall in the hero image. UVs stay attached
// to that race as it moves, including its warm edge and machining marks.
const racePhoto = {
  outer: {outer:[765,423,454,302],inner:[765,414,408,268]},
  inner: {outer:[770,399,267,177],inner:[770,396,221,148]}
};
function raceUV(kind, surface, angle, across) {
  const c=Math.cos(angle), s=Math.sin(angle);
  const {inner,outer}=racePhoto[kind];
  if(surface==="face") {
    return [lerp(inner[0]+inner[2]*c,outer[0]+outer[2]*c,across),
      lerp(inner[1]-inner[3]*s,outer[1]-outer[3]*s,across)];
  }
  // Sample the unobstructed front of the outside wall or the rear of the bore.
  // Folding the hidden hemisphere supplies continuous steel when the part turns.
  const outside=surface==="outside";
  const sine=Math.sqrt(1-(c*.94)**2);
  if(kind==="outer" && outside) return [765+450*c*.94,427+300*sine+across*(100+38*sine)];
  if(kind==="inner" && !outside) return [770+214*c*.94,398-145*sine+across*(66+39*sine)];
  return [765+414*c*.94,425+306*sine+across*66];
}
function race(kind,inside,outside,photo) {
  const wall = .42, bevel = .026;
  const profile=[
    [inside+bevel,wall],[outside-bevel,wall],[outside,wall-bevel],
    [outside,-wall+bevel],[outside-bevel,-wall],[inside+bevel,-wall],
    [inside,-wall+bevel],[inside+(kind==="outer"?.042:0),0],[inside,wall-bevel]
  ];
  const surfaces=["face","face","outside","face","face","face","bore","bore","face"];
  const positions=[],uvs=[],indices=[];
  for(let j=0;j<profile.length;j++) {
    const k=(j+1)%profile.length, first=positions.length/3;
    for(let i=0;i<=steps;i++) {
      const a=i/steps*Math.PI*2;
      for(const side of [j,k]) {
        const [r,z]=profile[side];
        positions.push(r*Math.cos(a),r*Math.sin(a),z);
        const fraction=surfaces[j]==="face"?(r-inside)/(outside-inside):(wall-z)/(2*wall);
        const [u,v]=raceUV(kind,surfaces[j],a,THREE.MathUtils.clamp(fraction,.025,.975));
        uvs.push(u/1536,1-v/1024);
      }
      if(i<steps) {
        const n=first+2*i;
        indices.push(n,n+1,n+2,n+1,n+3,n+2);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material=new THREE.MeshStandardMaterial({color:0x74787a,metalness:1,roughness:.24,
    emissive:0xffffff,emissiveMap:photo,emissiveIntensity:.86,side:THREE.DoubleSide,toneMapped:false});
  return new THREE.Mesh(geometry,material);
}

function pressedCage(){
  const positions=[],indices=[];
  const pocket=.273,inner=1.185,outer=1.774;
  const limit=Math.asin(pocket/pitch),halfBay=Math.PI/ballCount;
  for(let bay=0;bay<ballCount;bay++){
    const centre=bay*2*halfBay-.13;
    // Sample each half-pocket in polar coordinates so its lips stay round.
    const angles=[];
    for(let i=0;i<=10;i++)angles.push(lerp(-halfBay,-limit,i/10));
    for(let i=1;i<=40;i++)angles.push(-limit*Math.cos(Math.PI*i/40));
    for(let i=1;i<=10;i++)angles.push(lerp(limit,halfBay,i/10));
    for(const band of ['inner','outer']){
      const first=positions.length/3;
      for(const angle of angles){
        const axis=pitch*Math.cos(angle), offset=pitch*Math.sin(angle);
        const delta=Math.sqrt(Math.max(0,pocket*pocket-offset*offset));
        const lo=band==='inner'?inner:axis+delta;
        const hi=band==='inner'?axis-delta:outer;
        const a=centre+angle;
        const lift=.056*Math.cos(angle*ballCount);
        for(const [r,z] of [[lo,lift],[hi,lift],[hi,lift-.105],[lo,lift-.105]]){
          positions.push(r*Math.cos(a),r*Math.sin(a),z);
        }
      }
      for(let i=0;i<angles.length-1;i++){
        for(let edge=0;edge<4;edge++){
          const atPocket=edge===(band==='inner'?1:3);
          if(atPocket && (i<10 || i>=50))continue;
          const n=first+i*4+edge,next=first+i*4+(edge+1)%4;
          indices.push(n,next,n+4,next,next+4,n+4);
        }
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  return geometry;
}

function createAssembly(photo) {
  const group=new THREE.Group();
  const outer=race("outer",1.755,2,photo);
  const inner=race("inner",.95,1.205,photo);
  const balls=new THREE.Group();
  const chrome=new THREE.MeshStandardMaterial({color:0xf5f5f4,metalness:1,roughness:.065});
  const sphere=new THREE.SphereGeometry(ballRadius,48,32);
  for(let i=0;i<ballCount;i++) {
    const angle=(i/ballCount)*Math.PI*2-.13;
    const x=pitch*Math.cos(angle),y=pitch*Math.sin(angle);
    const ball=new THREE.Mesh(sphere,chrome);
    ball.position.set(x,y,0);
    balls.add(ball);
  }
  const cageMaterial=new THREE.MeshStandardMaterial({color:0xb5b6b4,metalness:.97,roughness:.28,side:THREE.DoubleSide});
  const cage=new THREE.Mesh(pressedCage(),cageMaterial);
  group.add(outer,balls,cage,inner);
  return {group,parts:[outer,balls,cage,inner],materials:[outer.material,chrome,cageMaterial,inner.material]};
}

window.createBearingScene = async function(host) {
  const photo=await photograph();
  const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:"low-power"});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,1.65));
  renderer.setClearColor(0x101113,0);
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  host.append(renderer.domElement);
  const scene=new THREE.Scene(),generator=new THREE.PMREMGenerator(renderer);
  const probe=studioProbe(photo);
  const env=generator.fromEquirectangular(probe);
  scene.environment=env.texture;
  generator.dispose();probe.dispose();
  const {group,parts,materials}=createAssembly(photo);
  scene.add(group);
  const camera=new THREE.OrthographicCamera(-2,2,2,-2,.1,100);
  camera.position.z=15;
  const marker=new THREE.Vector3(),aim=new THREE.Vector3();
  const anchors=[new THREE.Vector3(1.76,.7,.40),new THREE.Vector3(1.46,-.19,.22),
    new THREE.Vector3(.83,1.26,.12),new THREE.Vector3(.99,.43,.41)];
  let w=0,h=0;
  return function draw({spread,turn,zoom,selected,compact,snapshot=false,landing=null}){
    const width=host.clientWidth,height=host.clientHeight;
    if(!width || !height)return;
    if(w!==width || h!==height){w=width;h=height;renderer.setSize(w,h,false);}
    const aspect=w/h;
    // The loading poster uses this same 4.6-unit square, centred at the model origin.
    const openingSize=compact?Math.min(w*.94,h*.49):Math.min(w*.49,h*.90);
    const openingHeight=4.6*h/openingSize;
    const explodedHeight=compact?Math.max(8.5,7.65/aspect):Math.max(5.8,10.9/aspect);
    const vertical=snapshot?(spread?Math.max(4.7,7.6/aspect):4.6):lerp(openingHeight,explodedHeight,turn);
    camera.left=-vertical*aspect/2;camera.right=-camera.left;camera.top=vertical/2;camera.bottom=-camera.top;
    camera.updateProjectionMatrix();
    const x=compact?0:lerp(.15,.18,turn),y=compact?lerp(-.135,-.12,turn):.015*turn;
    group.position.set(snapshot?0:x*vertical*aspect,snapshot?0:y*vertical,0);
    group.rotation.set(lerp(openingTilt,-.25,turn),-1.18*turn,-.07*turn);
    group.scale.setScalar(1+zoom*.85);
    if(landing){
      const worldPerPixel=vertical/h;
      group.position.x=lerp(group.position.x,(landing.x-w/2)*worldPerPixel,landing.progress);
      group.position.y=lerp(group.position.y,(h/2-landing.y)*worldPerPixel,landing.progress);
      group.scale.multiplyScalar(lerp(1,landing.size*worldPerPixel/4.6,landing.progress));
    }
    parts[0].position.z=-2.42*spread;
    parts[1].position.z=-.69*spread;
    parts[2].position.z=-.045+1.095*spread;
    parts[3].position.z=2.52*spread;
    materials.forEach((material,i)=>{
      const active=i===selected;
      if(material.emissiveMap) material.emissive.setHex(active?0xffc382:0xffffff);
      else material.emissive.setHex(active?0x5f360e:0);
    });
    renderer.render(scene,camera);
    parts[Math.max(0,selected)].localToWorld(marker.copy(anchors[Math.max(0,selected)]));
    marker.project(camera);aim.copy(group.position).project(camera);
    return {x:(marker.x+1)*w/2,y:(1-marker.y)*h/2,cx:(aim.x+1)*50,cy:(1-aim.y)*50};
  };
};