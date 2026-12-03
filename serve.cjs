const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const pages=['index','about-us','products','mechanical-solutions','services','our-brands','certificates','enquire-now'];
const publicFiles=new Set([...pages.map(p=>p+'.html'),'app.js','site.js','styles.css','pages.css','home.css']);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp'};
const port=Number(process.env.PORT||4178);
const base=new URL(process.env.PUBLIC_SITE_URL||('http://127.0.0.1:'+port));
const wa={
  version:process.env.WHATSAPP_GRAPH_VERSION,
  sender:process.env.WHATSAPP_PHONE_NUMBER_ID,
  token:process.env.WHATSAPP_ACCESS_TOKEN,
  to:process.env.WHATSAPP_ENQUIRY_RECIPIENT,
  template:process.env.WHATSAPP_ENQUIRY_TEMPLATE,
  language:process.env.WHATSAPP_TEMPLATE_LANGUAGE||'en_US'
};
const enabled=Boolean(/^v\d+\.\d+$/.test(wa.version)&&/^\d+$/.test(wa.sender)&&/^\d{7,15}$/.test(wa.to)&&wa.token&&wa.template);
let lastSend=0;
function reply(res,status,type,body){
  res.writeHead(status,{'Content-Type':type,'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache'});res.end(body);
}
async function whatsapp(req,res){
  const json=(code,data)=>reply(res,code,'application/json',JSON.stringify(data));
  if(!enabled)return json(503,{enabled:false});
  if(req.method!=='POST')return json(405,{error:'Use POST'});
  if(req.headers.origin!==base.origin || !req.headers['content-type']?.startsWith('application/json'))return json(403,{error:'Invalid request'});
  const chunks=[];let size=0;
  for await(const chunk of req){
    chunks.push(chunk);size+=chunk.length;
    if(size>8192)return json(413,{error:'Request too large'});
  }
  let message;
  try{message=JSON.parse(Buffer.concat(chunks).toString('utf8')).message;}catch{return json(400,{error:'Invalid JSON'});}
  if(typeof message!=='string'||!message.trim()||message.length>1600)return json(400,{error:'Invalid enquiry'});
  if(Date.now()-lastSend<15000)return json(429,{error:'Please wait before submitting'});
  lastSend=Date.now();
  const payload={messaging_product:'whatsapp',to:wa.to,type:'template',template:{
    name:wa.template,language:{code:wa.language},components:[{type:'body',parameters:[{type:'text',text:message.replace(/\s+/g,' ').trim()}]}]
  }};
  try{
    const result=await fetch('https://graph.facebook.com/'+wa.version+'/'+wa.sender+'/messages',{
      method:'POST',headers:{Authorization:'Bearer '+wa.token,'Content-Type':'application/json'},
      body:JSON.stringify(payload),signal:AbortSignal.timeout(12000)
    });
    const response=await result.json();
    if(!result.ok||!response.messages?.[0]?.id)return json(502,{error:'Delivery unconfirmed'});
    return json(200,{accepted:true});
  }catch{return json(502,{error:'Delivery unconfirmed'});}
}
http.createServer(async(req,res)=>{
  try{
    let pathname;
    try{pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);}catch{return reply(res,400,'text/plain','Invalid path');}
    if(pathname==='/api/whatsapp-enquiry')return await whatsapp(req,res);
    if(!['GET','HEAD'].includes(req.method))return reply(res,405,'text/plain','Method unavailable');
    if(pathname==='/api/whatsapp-status')return reply(res,200,'application/json',JSON.stringify({enabled}));
    if(pathname==='/robots.txt')return reply(res,200,'text/plain','User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: '+base.origin+'/sitemap.xml\n');
    if(pathname==='/sitemap.xml')return reply(res,200,'application/xml','<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+pages.map(p=>'<url><loc>'+base.origin+'/'+(p==='index'?'':p+'.html')+'</loc></url>').join('')+'</urlset>');
    const name=pathname==='/'?'index.html':pathname.slice(1);
    if(!publicFiles.has(name)&&!/^(assets|vendor)\/[\w-]+(?:\.min)?\.(?:webp|svg|js)$/.test(name))return reply(res,404,'text/plain','Page not found');
    let data=await fs.readFile(path.join(__dirname,name));
    if(name.endsWith('.html')){
      const canonical=base.origin+'/'+(name==='index.html'?'':name);
      data=data.toString('utf8').replace('</head>','<link rel="canonical" href="'+canonical+'"></head>');
    }
    reply(res,200,types[path.extname(name)],data);
  }catch(e){reply(res,e.code==='ENOENT'?404:500,'text/plain',e.code==='ENOENT'?'Page not found':'Request failed');}
}).listen(port,'127.0.0.1',()=>console.log('Pragati Bearing — http://127.0.0.1:'+port));
