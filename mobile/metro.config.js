const http=require("node:http"),https=require("node:https");
const {getDefaultConfig}=require("expo/metro-config");
const config=getDefaultConfig(__dirname);
// The API sends no CORS headers. In development the browser calls this server, which
// forwards /api/v1 to the backend. Exported bundles are not affected.
const backend=new URL(process.env.NUMMIVIO_API_PROXY||"http://localhost:8080");
function proxy(req,res){
  const {origin,referer,...headers}=req.headers;
  const upstream=(backend.protocol==="https:"?https:http).request({protocol:backend.protocol,hostname:backend.hostname,port:backend.port,method:req.method,path:req.url,headers:{...headers,host:backend.host}},reply=>{
    res.writeHead(reply.statusCode||502,reply.headers);reply.pipe(res);
  });
  upstream.on("error",()=>{if(!res.headersSent)res.writeHead(502,{"Content-Type":"application/json"});res.end("{}");});
  res.on("close",()=>upstream.destroy());
  req.pipe(upstream);
}
const previous=config.server.enhanceMiddleware;
config.server.enhanceMiddleware=(middleware,server)=>{
  const next=previous?previous(middleware,server):middleware;
  return (req,res,done)=>req.url?.startsWith("/api/v1/")?proxy(req,res):next(req,res,done);
};
module.exports=config;
