/* node tools/render.cjs JOB...   renders media into site/assets/render */
const {chromium}=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),path=require('path');const OUT=path.join(__dirname,'../site/assets/render/');fs.mkdirSync(OUT,{recursive:true});
const FILMS={
 road:['road',[{who:'scout_bot',x0:.36,x1:.6,z0:-15,z1:-7.2,ry:.25,sway:.25,wave:0,speed:2.6},{who:'bolt',x0:.3,x1:.3,z0:-13,z1:-9,ry:.1,sway:.2,ph:2,wave:.9,speed:1.3}]],
 beach:['beach',[{who:'moss_hauler',x0:.12,x1:.62,z0:-9.5,z1:-8,ry:.95,speed:1.1,look:-.4},{who:'blue_courier',x0:-.05,x1:.36,z0:-12,z1:-11,ry:1.1,speed:1.8,wave:.9,look:-.5}]],
 desert:['desert',[{who:'night_drill',x0:.7,x1:.6,z0:-11,z1:-7.6,ry:-.3,speed:1.1,wave:.6},{who:'siren_unit',x0:.95,x1:.24,z0:-16,z1:-11,ry:-1,speed:2.6}]],
 park:['park',[{who:'rose_guard',x0:.32,x1:.4,z0:-10.5,z1:-7.6,ry:.12,speed:1.1,wave:.8},{who:'violet_dj',x0:.66,x1:.64,z0:-11,z1:-8.6,ry:-.2,speed:1.1,ph:1,wave:.9}]],
 garden:['garden',[{who:'sky_medic',x0:.5,x1:.5,z0:-9.8,z1:-6.6,ry:.05,sway:.5,speed:.01,wave:1}]],
 duo:['road',[{who:'scout_bot',mod:{paint:'red',accent:'cream',addon:'lightbar',glow:'mint'},x0:.4,x1:.64,z0:-15,z1:-7,ry:.25,sway:.2,speed:2.8},{who:'blue_courier',x0:.3,x1:.32,z0:-14,z1:-8,ry:.2,sway:.3,ph:1.5,speed:2.8},{who:'sky_medic',x0:.52,x1:.46,z0:-20,z1:-13,ry:0,sway:.6,speed:.01,wave:.7}]]};
const VAR={rescue_bot:['scout_bot',{paint:'red',accent:'cream',addon:'lightbar'}],sky_rescue:['scout_bot',{paint:'red',accent:'cream',addon:'wings',drive:'hover',glow:'mint'}],night_bolt:['bolt',{paint:'black',accent:'amber'}],horned_bolt:['bolt',{paint:'black',accent:'amber',addon:'horns',face:'angry',glow:'red'}],sea_hauler:['moss_hauler',{paint:'blue',accent:'cream'}],deep_hauler:['moss_hauler',{paint:'blue',accent:'cream',addon:'jetpack',arms:'drill'}]};
const busy=[];(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
for(const job of process.argv.slice(2)){const p=await b.newPage({viewport:{width:1920,height:1080}});p.on('pageerror',e=>console.log('ERR',job,e.message));await p.goto('http://localhost:4173/tools/render.html');await p.waitForFunction(()=>document.title=='ready');
 const [k,n]=job.split(':');let N,fps,crf,still=.32;
 if(k==='film'){N=120;fps=24;crf=21;await p.evaluate(([i,c])=>film(i,c,1920,1080),FILMS[n]);still=.8}
 else{N=72;fps=24;crf=22;const t=await p.evaluate(async([n,v,w])=>{const R=await import('/js/robot.js');const r=v?{...R.PRESETS.find(x=>x.name===v[0]),...v[1],name:n}:R.STARTERS.find(x=>x.name===n);return turn(r,960,720,w)},[n,VAR[n],k==='wire']);console.log(n,t)}
 const get=async(u,q)=>Buffer.from((await p.evaluate(([u,q])=>shot(u,q),[u,q])).split(',')[1],'base64');const name=(k==='wire'?n+'-wire':k==='film'?'film-'+n:n);
 fs.writeFileSync('/tmp/'+name+'.jpg',await get(k==='film'?still:.05,.98));await new Promise(r=>spawn('ffmpeg',['-v','error','-y','-i','/tmp/'+name+'.jpg','-quality','86',OUT+name+'.webp']).on('close',r));
 if(k!=='wire'){const T=fs.mkdtempSync('/tmp/render-');for(let i=0;i<N;i++)fs.writeFileSync(path.join(T,String(i).padStart(4,'0')+'.jpg'),await get(i/N,.97));
  /* no larger than CAP/NAME.mp4 when a folder with earlier files is given */const old=process.env.CAP&&path.join(process.env.CAP,name+'.mp4'),cap=old&&fs.existsSync(old)?fs.statSync(old).size:1e9;busy.push((async()=>{let q=cap<1e9?crf+(k==='film'?2:5):crf;for(;;q+=.5){await new Promise(r=>spawn('ffmpeg',['-v','error','-y','-r',fps,'-i',path.join(T,'%04d.jpg'),'-c:v','libx264','-preset','slow','-crf',q,'-pix_fmt','yuv420p','-movflags','+faststart',OUT+name+'.mp4'],{stdio:'inherit'}).on('close',r));if(fs.statSync(OUT+name+'.mp4').size<=cap)break}console.log(name,'crf',q);fs.rmSync(T,{recursive:true})})())}
 console.log('done',job);await p.close()}await b.close();await Promise.all(busy)})()
