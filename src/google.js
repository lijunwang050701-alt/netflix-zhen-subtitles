// Google translate (gtx endpoint, no key) into Simplified Chinese.
// Derived from Netflix-ZhAr-Subtitles (MIT, (c) 2026 Ameder0201).
var DSProviders21=(function(){
 function remaining(ctx){return ctx.deadline-Date.now()-3000;}
 function usable(ctx){return !ctx.cancelled()&&remaining(ctx)>200&&ctx.calls<16;}
 function validate(rows,n){if(!Array.isArray(rows)||rows.length!==n||rows.some(function(s){return typeof s!=='string'||!s.trim()||DSV11.bytes(s)<0||s.indexOf('�')>=0;}))throw Error('PROVIDER_RESPONSE_INVALID');return rows;}
 // Batches of at most 50 cues and 6000 URL-encoded characters.
 function groups(texts){
  var out=[],g=[];
  function fits(a){return a.length<=50&&encodeURIComponent(a.join('\r')).length<=6000;}
  texts.forEach(function(t,i){if(!t)return;var next=g.concat(i);if(!fits(next.map(function(j){return texts[j];}))){if(!g.length)throw Error('CUE_REQUEST_TOO_LARGE');out.push(g);g=[i];if(!fits([t]))throw Error('CUE_REQUEST_TOO_LARGE');}else g=next;});
  if(g.length)out.push(g);return out;
 }
 function retryDelay(r,c){var h=r&&r.headers||{},v='';Object.keys(h).forEach(function(k){if(k.toLowerCase()==='retry-after')v=String(h[k]);});var ms=0;if(v){ms=/^\d+(?:\.\d+)?$/.test(v)?Number(v)*1000:Math.max(0,Date.parse(v)-Date.now());if(!Number.isFinite(ms))ms=0;}return Math.max(ms,c.retry.baseDelayMs)+Math.floor(Math.random()*100);}
 function google(texts,source,c,ctx,callback,depth,retry){
  depth=depth||0;retry=retry||0;if(!usable(ctx)){callback('TRANSLATION_DEADLINE');return;}
  var sl=source==='AUTO'?'auto':source.toLowerCase();ctx.calls++;
  try{$httpClient.get({url:'https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&sl='+sl+'&tl=zh-CN&q='+encodeURIComponent(texts.join('\r')),headers:{Accept:'application/json'},timeout:Math.min(6,remaining(ctx)/1000)},function(e,r,b){
   if(ctx.cancelled())return;var status=Number(r&&(r.status||r.statusCode));
   if(e||status!==200){
    if(!e&&(status===429||status===529||status>=500)&&retry<c.retry.maxRetries){var delay=retryDelay(r,c);if(delay+1000<remaining(ctx)){setTimeout(function(){google(texts,source,c,ctx,callback,depth,retry+1);},delay);return;}}
    callback('GOOGLE_REQUEST_FAILED');return;
   }
   var rows;
   try{if(typeof b!=='string'||DSV11.bytes(b)>131072)throw Error('Budget');rows=validate(DSV11.decode(b,texts.length),texts.length);}
   catch(err){
    // Google occasionally merges or splits \r-separated rows: retry in halves.
    if(texts.length>1&&depth<4){var m=Math.floor(texts.length/2);google(texts.slice(0,m),source,c,ctx,function(err1,a){if(err1){callback(err1);return;}google(texts.slice(m),source,c,ctx,function(err2,z){callback(err2,err2?null:{texts:a.texts.concat(z.texts)});},depth+1,0);},depth+1,0);return;}
    callback('GOOGLE_RESPONSE_INVALID');return;
   }
   callback(null,{texts:rows});
  });}catch(e){callback('GOOGLE_REQUEST_FAILED');}
 }
 return {groups:groups,google:google};
})();
