import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const $ = (id) => document.getElementById(id);
const screens = ["home-screen","specialist-screen","levels-screen","game-screen","result-screen"];
const levels = [
  {title:"Nivel 1 - Dirección del viento",time:40,wind:"Este",speed:null,intensity:null,seismic:null,objective:"Predice qué pueblo podría recibir la ceniza según la dirección del viento y activa su evacuación.",risk:["west"],required:["west"],points:100},
  {title:"Nivel 2 - Dirección y velocidad",time:50,wind:"Este",speed:"60 km/h",intensity:null,seismic:null,objective:"Con la dirección y velocidad del viento, identifica los pueblos que podrían verse afectados por la ceniza.",risk:["west","north"],required:["west","north"],points:150},
  {title:"Nivel 3 - Viento e intensidad",time:60,wind:"Sureste",speed:"80 km/h",intensity:"Alta",seismic:null,objective:"Considera la dirección, velocidad del viento y la intensidad de la erupción para evacuar las poblaciones expuestas.",risk:["north","west","east"],required:["north","west","east"],points:200},
  {title:"Nivel 4 - Escenario completo",time:70,wind:"Este",speed:"70 km/h",intensity:"Muy alta",seismic:"Temblor moderado (Mag. 4.8)",objective:"Analiza todas las variables del escenario y evacúa los pueblos que se encuentran en las zonas de mayor riesgo.",risk:["north","east","south","west"],required:["north","east","south"],points:250}
];
const townNames = {north:"Norte",south:"Sur",east:"Este",west:"Oeste"};
let currentLevel=0, score=0, unlocked=1, timerId=null, remaining=0, scene,camera,renderer,controls,clock;
let smoke=[], sparks=[], lavaMats=[], townMarkers={};

function showScreen(id){screens.forEach(s=>$(s).classList.toggle("active",s===id));}
function toast(msg){const el=$("toast");el.textContent=msg;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2200);}
function openModal(title,html){$("modal-title").textContent=title;$("modal-content").innerHTML=html;$("info-modal").classList.remove("hidden");}
function updateMenu(){
  $("menu-score").textContent=score;
  document.querySelectorAll(".level-card").forEach((card,i)=>{
    const ok=i<unlocked;card.classList.toggle("unlocked",ok);card.classList.toggle("locked",!ok);
    card.querySelector(".lock")?.remove();
    if(!ok){const lock=document.createElement("span");lock.className="lock";lock.textContent="🔒";card.append(lock);}
  });
}
function startLevel(i){
  currentLevel=i;const data=levels[i];remaining=data.time;
  $("level-title").textContent=data.title;$("timer").textContent=formatTime(remaining);
  $("alert-banner").textContent=i===3?"⚠ ¡Alerta máxima!":"⚠ ¡Alerta de erupción!";
  $("objective-text").textContent=data.objective;
  let rows=`<div class="data-row"><span class="data-symbol">🌬</span><span><b>Dirección del viento:</b><br>➜ ${data.wind}</span></div>`;
  if(data.speed) rows+=`<div class="data-row"><span class="data-symbol">↗</span><span><b>Velocidad del viento:</b><br>${data.speed}</span></div>`;
  if(data.intensity) rows+=`<div class="data-row"><span class="data-symbol">⚠</span><span><b>Intensidad de la erupción:</b><br>${data.intensity}</span></div>`;
  if(data.seismic) rows+=`<div class="data-row"><span class="data-symbol">〰</span><span><b>Actividad sísmica:</b><br>${data.seismic}</span></div>`;
  $("data-card").innerHTML=rows;
  document.querySelectorAll('.town-options input').forEach(x=>x.checked=false);
  $("game-feedback").textContent="";
  showScreen("game-screen");resizeRenderer();
  clearInterval(timerId);timerId=setInterval(()=>{remaining--; $("timer").textContent=formatTime(Math.max(remaining,0));if(remaining<=0){clearInterval(timerId);toast("Se agotó el tiempo. Revisa tu decisión.");}},1000);
}
function formatTime(s){return `00:${String(s).padStart(2,"0")}`;}
function confirmEvacuation(){
  const selected=[...document.querySelectorAll('.town-options input:checked')].map(x=>x.value);
  if(!selected.length){$("game-feedback").textContent="Selecciona al menos un pueblo antes de confirmar.";return;}
  clearInterval(timerId);
  const required=levels[currentLevel].required;
  const correct=required.filter(x=>selected.includes(x)).length;
  const missed=required.filter(x=>!selected.includes(x)).length;
  const falseAlarms=selected.filter(x=>!required.includes(x)).length;
  const accuracy=required.length?correct/required.length:0;
  const points=Math.max(0,Math.round(levels[currentLevel].points*accuracy - falseAlarms*25 + Math.max(0,remaining)*1.5));
  score+=points;
  const success=missed===0;
  if(success)unlocked=Math.max(unlocked,Math.min(4,currentLevel+2));
  $("result-heading").textContent=success?"¡Misión completada!":"Simulación finalizada";
  $("result-points").textContent=points;
  $("result-details").innerHTML=`<p>✓ Pueblos correctamente evacuados: <b>${correct}/${required.length}</b></p><p>⚠ Pueblos en riesgo no seleccionados: <b>${missed}</b></p><p>ⓘ Alertas innecesarias: <b>${falseAlarms}</b></p><p>◷ Tiempo restante: <b>${formatTime(Math.max(remaining,0))}</b></p><p>${success?"Buen trabajo: identificaste todas las poblaciones definidas como prioritarias.":"Puedes repetir el nivel para mejorar tu resultado."}</p>`;
  $("next-level-btn").style.display=currentLevel<3&&success?"inline-block":"none";
  $("next-level-btn").textContent=currentLevel===3?"Finalizar misión":"Siguiente nivel ➜";
  updateMenu();showScreen("result-screen");
}
function resizeRenderer(){
  const host=$("three-container");if(!renderer||!host)return;
  const w=host.clientWidth,h=host.clientHeight;
  if(w&&h){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
}
function initScene(){
  const host=$("three-container");if(!host)return;
  scene=new THREE.Scene();scene.background=new THREE.Color(0x9bb6c2);scene.fog=new THREE.Fog(0x9bb6c2,22,65);
  camera=new THREE.PerspectiveCamera(45,1,.1,150);camera.position.set(0,11,23);
  renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;host.appendChild(renderer.domElement);
  controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.maxPolarAngle=Math.PI*.48;controls.minDistance=10;controls.maxDistance=36;controls.target.set(0,3,0);
  scene.add(new THREE.HemisphereLight(0xcdeeff,0x344b32,2.0));
  const sun=new THREE.DirectionalLight(0xffe1bd,2.3);sun.position.set(-8,16,8);sun.castShadow=true;scene.add(sun);
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(70,70,1,1),new THREE.MeshStandardMaterial({color:0x426c45,roughness:1}));ground.rotation.x=-Math.PI/2;ground.position.y=-.3;ground.receiveShadow=true;scene.add(ground);
  // Terrain hills around the valley
  for(let i=0;i<22;i++){
    const a=(i/22)*Math.PI*2,r=17+(i%3)*2;
    const hill=new THREE.Mesh(new THREE.ConeGeometry(3.5+(i%4)*.6,4+(i%5),7),new THREE.MeshStandardMaterial({color:i%2?0x557c55:0x6b895d,roughness:1}));
    hill.position.set(Math.cos(a)*r,1.2,Math.sin(a)*r);hill.rotation.z=(Math.random()-.5)*.12;hill.castShadow=true;scene.add(hill);
  }
  // Main volcano body with irregular ridged cone
  const geo=new THREE.ConeGeometry(7.1,10,48,14,false);const pos=geo.attributes.position;
  for(let i=0;i<pos.count;i++){const y=pos.getY(i);const n=Math.sin(i*12.989)*.22+Math.cos(i*3.7)*.12;pos.setX(i,pos.getX(i)*(1+n));pos.setZ(i,pos.getZ(i)*(1+n));}
  geo.computeVertexNormals();
  const volcano=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:0x55483c,roughness:1,flatShading:true}));volcano.position.set(0,4.7,0);volcano.castShadow=true;volcano.receiveShadow=true;scene.add(volcano);
  const crater=new THREE.Mesh(new THREE.CylinderGeometry(2.0,2.7,.45,48),new THREE.MeshStandardMaterial({color:0x211b19,roughness:1}));crater.position.set(0,9.55,0);scene.add(crater);
  const glow=new THREE.PointLight(0xff4a0a,55,18,2);glow.position.set(0,9,0);scene.add(glow);
  const lavaMat=new THREE.MeshStandardMaterial({color:0xff4b12,emissive:0xff2a00,emissiveIntensity:2.5,roughness:.35});
  const paths=[
    [[-.8,8.9,.1],[-1.5,7.5,.5],[-2.1,6.3,1.4],[-3.3,4.4,2.3],[-4.2,2.5,3.3]],
    [[.8,8.9,.2],[1.5,7.4,-.5],[2.2,6.1,-1.1],[3.4,4.3,-2.1],[4.7,2.0,-2.7]],
    [[0,8.9,-.5],[-.1,7.2,-1.7],[.5,5.8,-3],[1.0,4.2,-4.5]]
  ];
  paths.forEach(path=>{const curve=new THREE.CatmullRomCurve3(path.map(v=>new THREE.Vector3(...v)));const tube=new THREE.Mesh(new THREE.TubeGeometry(curve,50,.24,8,false),lavaMat);scene.add(tube);lavaMats.push(lavaMat);});
  // Small settlements
  const townPos={north:[10,.2,-7],south:[-7,.2,11],east:[12,.2,5],west:[-12,.2,-2]};
  Object.entries(townPos).forEach(([key,v])=>{
    const group=new THREE.Group();group.position.set(...v);
    for(let j=0;j<5;j++){
      const house=new THREE.Group();const w=.65+(j%2)*.2;
      const body=new THREE.Mesh(new THREE.BoxGeometry(w,.65,w),new THREE.MeshStandardMaterial({color:j%2?0xe4d5b7:0xd6c6a5}));
      body.position.y=.45;house.add(body);
      const roof=new THREE.Mesh(new THREE.ConeGeometry(.62,.48,4),new THREE.MeshStandardMaterial({color:0x8b3c2e}));roof.position.y=1.02;roof.rotation.y=Math.PI/4;house.add(roof);
      house.position.set((j%3-1)*1.1,0,Math.floor(j/3)*1.1);group.add(house);
    }
    const marker=new THREE.Mesh(new THREE.SphereGeometry(.18,12,12),new THREE.MeshBasicMaterial({color:0x54e18c}));marker.position.y=1.8;group.add(marker);townMarkers[key]=marker;scene.add(group);
    for(let j=0;j<8;j++){const tree=new THREE.Group();const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.08,.12,.65,6),new THREE.MeshStandardMaterial({color:0x60452b}));trunk.position.y=.33;tree.add(trunk);const crown=new THREE.Mesh(new THREE.ConeGeometry(.48,1.2,7),new THREE.MeshStandardMaterial({color:0x23623c}));crown.position.y=1.1;tree.add(crown);tree.position.set(v[0]+(Math.random()-.5)*4,0,v[2]+(Math.random()-.5)*4);scene.add(tree);}
  });
  // Smoke particles
  const smokeGeo=new THREE.BufferGeometry();const count=360;const positions=new Float32Array(count*3);const sizes=[];
  for(let i=0;i<count;i++){positions[i*3]=(Math.random()-.5)*2.2;positions[i*3+1]=9+Math.random()*9;positions[i*3+2]=(Math.random()-.5)*2.2;sizes.push(Math.random());}
  smokeGeo.setAttribute("position",new THREE.BufferAttribute(positions,3));
  const smokeMat=new THREE.PointsMaterial({color:0x33383d,size:.62,transparent:true,opacity:.48,depthWrite:false,sizeAttenuation:true});
  const smokePoints=new THREE.Points(smokeGeo,smokeMat);scene.add(smokePoints);smoke.push({obj:smokePoints,geo:smokeGeo});
  // Incandescent sparks
  const sparkGeo=new THREE.BufferGeometry();const sparkCount=160;const sparkPos=new Float32Array(sparkCount*3);const velocities=[];
  for(let i=0;i<sparkCount;i++){sparkPos[i*3]=(Math.random()-.5)*2;sparkPos[i*3+1]=8+Math.random()*4;sparkPos[i*3+2]=(Math.random()-.5)*2;velocities.push([ (Math.random()-.5)*.07,Math.random()*.09+.02,(Math.random()-.5)*.07 ]);}
  sparkGeo.setAttribute("position",new THREE.BufferAttribute(sparkPos,3));const sparkPoints=new THREE.Points(sparkGeo,new THREE.PointsMaterial({color:0xff9a37,size:.12,transparent:true,opacity:.95}));scene.add(sparkPoints);sparks.push({obj:sparkPoints,vel:velocities});
  clock=new THREE.Clock();resizeRenderer();window.addEventListener("resize",resizeRenderer);animate();
}
function animate(){
  requestAnimationFrame(animate);if(!renderer||!scene)return;const t=clock.getElapsedTime();
  smoke.forEach(s=>{const a=s.geo.attributes.position;for(let i=0;i<a.count;i++){let y=a.getY(i)+.012;if(y>20)y=9+Math.random()*2;a.setY(i,y);a.setX(i,a.getX(i)+Math.sin(t+i)*.002); }a.needsUpdate=true;});
  sparks.forEach(s=>{const a=s.obj.geometry.attributes.position;for(let i=0;i<a.count;i++){let x=a.getX(i)+s.vel[i][0],y=a.getY(i)+s.vel[i][1],z=a.getZ(i)+s.vel[i][2];if(y>14){y=8.8;x=(Math.random()-.5)*1.5;z=(Math.random()-.5)*1.5;}a.setXYZ(i,x,y,z);}a.needsUpdate=true;});
  controls.update();renderer.render(scene,camera);
}
function updateTownRisk(){
  Object.entries(townMarkers).forEach(([key,m])=>{const atRisk=levels[currentLevel].risk.includes(key);m.material.color.set(atRisk?0xff5555:0x54e18c);});
}
$("play-btn").addEventListener("click",()=>showScreen("specialist-screen"));
$("how-btn").addEventListener("click",()=>openModal("Cómo jugar","<ol><li>Lee las condiciones del volcán y del viento.</li><li>Selecciona los pueblos que consideres expuestos.</li><li>Presiona Confirmar para ejecutar la simulación.</li><li>Revisa tu puntuación y completa los niveles.</li></ol><p>Los escenarios y resultados son didácticos y usan reglas simplificadas.</p>"));
$("credits-btn").addEventListener("click",()=>openModal("Créditos","<p><b>VolcanAsh 3D</b><br>Proyecto académico de Computación Gráfica y Visual.<br>Desarrollado con Three.js, JavaScript, HTML y CSS.</p><p>Integrantes: completar con los nombres del equipo.</p>"));
$("modal-close").addEventListener("click",()=>$("info-modal").classList.add("hidden"));
$("briefing-continue").addEventListener("click",()=>{updateMenu();showScreen("levels-screen");});
$("menu-back").addEventListener("click",()=>showScreen("home-screen"));
document.querySelectorAll(".level-card").forEach(card=>card.addEventListener("click",()=>{const i=Number(card.dataset.level);if(i>=unlocked){toast("Completa el nivel anterior para desbloquearlo.");return;}startLevel(i);updateTownRisk();}));
$("confirm-btn").addEventListener("click",confirmEvacuation);
$("retry-btn").addEventListener("click",()=>startLevel(currentLevel));
$("home-btn").addEventListener("click",()=>{clearInterval(timerId);showScreen("home-screen");});
$("next-level-btn").addEventListener("click",()=>{if(currentLevel<3){startLevel(currentLevel+1);updateTownRisk();}else{showScreen("home-screen");}});
initScene();
