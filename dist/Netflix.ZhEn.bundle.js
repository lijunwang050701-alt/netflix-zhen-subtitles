// Netflix-ZhEn-Subtitles 1.0.0: English original + Simplified Chinese for Netflix on Apple TV.
// Derived from Netflix-ZhAr-Subtitles (MIT, (c) 2026 Ameder0201). See LICENSE.
(function(){
// In-memory WebVTT helpers. Derived from Netflix-ZhAr-Subtitles (MIT, (c) 2026 Ameder0201).
var DSV11=(function(){
 function bytes(s){if(typeof s!=='string')return -1;var n=0;for(var i=0;i<s.length;i++){var c=s.charCodeAt(i);if(c<128)n++;else if(c<2048)n+=2;else if(c>=0xd800&&c<=0xdbff){var d=s.charCodeAt(++i);if(!(d>=0xdc00&&d<=0xdfff))return -1;n+=4;}else if(c>=0xdc00&&c<=0xdfff)return -1;else n+=3;}return n;}
 function parse(text){
  if(bytes(text)<=0||! /^(?:﻿)?WEBVTT(?:[ \t\r\n]|$)/.test(text)||text.indexOf('�')>=0)throw Error('Invalid VTT');
  var parts=text.split(/((?:\r?\n){2,})/),cues=[];
  parts.forEach(function(part,index){
   if(!part||/^\s*$/.test(part))return;
   var lines=part.split(/\r?\n/),first=lines[0];
   if(/^(?:﻿)?WEBVTT(?:[ \t]|$)/.test(first)||/^(?:NOTE(?:[ \t]|$)|STYLE$|REGION$)/.test(first))return;
   var ti=lines[0].indexOf('-->')>=0?0:lines[1]&&lines[1].indexOf('-->')>=0?1:-1;
   if(ti<0)throw Error('Unrecognized block');
   if(!/^(?:\d{2,}:)?\d{2}:\d{2}\.\d{3}[ \t]+-->[ \t]+(?:\d{2,}:)?\d{2}:\d{2}\.\d{3}(?:[ \t].*)?$/.test(lines[ti]))throw Error('Invalid timing');
   var nl=part.indexOf('\r\n')>=0?'\r\n':'\n',head=lines.slice(0,ti+1).join(nl),original=lines.slice(ti+1).join(nl);
   var input=original.replace(/<[^<>]*>/g,'').replace(/&(amp|lt|gt|quot|apos|nbsp|lrm|rlm);/g,function(m,k){return {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',lrm:'',rlm:''}[k];}).replace(/[\r\n]+/g,' ').trim();
   if(input.indexOf('\r')>=0||input.length>4000)throw Error('Cue budget');
   cues.push({part:index,head:head,original:original,input:input,nl:nl});
  });
  if(!cues.length||cues.length>2500)throw Error('Cue count budget');
  return {parts:parts,cues:cues};
 }
 // Google gtx response: segments are concatenated, cues are separated by \r.
 function decode(body,count){
  if(typeof body!=='string'||body.length>131072)throw Error('Response budget');
  var data=JSON.parse(body),segments;
  if(Array.isArray(data)&&Array.isArray(data[0]))segments=data[0].map(function(x){if(!Array.isArray(x)||typeof x[0]!=='string')throw Error('Segment');return x[0];});
  else if(data&&Array.isArray(data.sentences))segments=data.sentences.map(function(x){if(typeof x.trans!=='string')throw Error('Segment');return x.trans;});
  else throw Error('Response format');
  var rows=segments.join('').split(/\r/);
  if(rows.length!==count||rows.some(function(x){return !x.trim()||x.indexOf('�')>=0;}))throw Error('Translation count/text');return rows;
 }
 return {bytes:bytes,parse:parse,decode:decode};
})();

// Byte-exact helpers for Netflix's indexed WebVTT (NOTE SegmentIndex) served with HTTP 206.
// Derived from Netflix-ZhAr-Subtitles (MIT, (c) 2026 Ameder0201).
var DSS19=(function(){
 function slice(s,start,end){
  var at=0,a=-1,z=-1;
  for(var i=0;i<s.length;){
   if(at===start)a=i;if(at===end){z=i;break;}
   var c=s.charCodeAt(i),n=c<128?1:c<2048?2:c>=0xd800&&c<=0xdbff?4:3;
   if(c>=0xdc00&&c<=0xdfff)throw Error('UTF8');
   if(n===4&&!(s.charCodeAt(i+1)>=0xdc00&&s.charCodeAt(i+1)<=0xdfff))throw Error('UTF8');
   if(at<start&&at+n>start||at<end&&at+n>end)throw Error('UTF8 boundary');
   at+=n;i+=n===4?2:1;
  }
  if(at===start&&a<0)a=s.length;if(at===end&&z<0)z=s.length;
  if(a<0||z<0)throw Error('Byte interval');return s.slice(a,z);
 }
 function index(prefix,total){
  if(typeof prefix!=='string'||! /^(?:﻿)?WEBVTT(?:[ \t\r\n]|$)/.test(prefix)||!Number.isInteger(total)||total<1||total>524288)throw Error('Not subtitle');
  var m=prefix.match(/(?:^|\n)NOTE SegmentIndex\r?\n([\s\S]*?)\r?\nNOTE \/SegmentIndex(?:\r?\n|$)/);
  if(!m)throw Error('Missing index');
  var rows=m[1].split(/\r?\n/).map(function(line){
   var n=line.match(/^NOTE Segment=(\d+(?:\.\d+)?) (\d+)@(\d+) (\d+)$/);
   if(!n)throw Error('Index syntax');return {duration:Number(n[1]),bytes:Number(n[2]),offset:Number(n[3]),cueCount:Number(n[4])};
  });
  if(!rows.length||rows.length>30||rows[0].offset>8192)throw Error('Index budget');
  var count=0;
  rows.forEach(function(r,i){count+=r.cueCount;if(!Number.isInteger(r.bytes)||r.bytes<1||r.bytes>49152||!Number.isInteger(r.offset)||r.offset<88||!Number.isInteger(r.cueCount)||r.cueCount<1||r.cueCount>250||r.duration<=0||r.offset+r.bytes!==(i+1<rows.length?rows[i+1].offset:total))throw Error('Index boundary');});
  if(count>2500)throw Error('Cue budget');
  var header;
  try{header=slice(prefix,0,rows[0].offset);}catch(e){}
  if((!header||!/(?:\r?\n){2}$/.test(header))&&prefix.charAt(0)!=='﻿')header=slice('﻿'+prefix,0,rows[0].offset);
  if(header.indexOf('�')>=0||header.indexOf('NOTE /SegmentIndex')<0||!/(?:\r?\n){2}$/.test(header))throw Error('Header boundary');
  return {header:header,rows:rows,bytes:total};
 }
 function range(value,total){
  var m=String(value||'').match(/^bytes=(\d*)-(\d*)$/);if(!m||!m[1]&&!m[2])throw Error('Range syntax');
  var a=m[1]?Number(m[1]):Math.max(0,total-Number(m[2])),z=m[1]?(m[2]?Math.min(total-1,Number(m[2])):total-1):total-1;
  if(!Number.isSafeInteger(a)||!Number.isSafeInteger(z)||a>=total||z<a||!m[1]&&Number(m[2])<1)return null;
  return {start:a,end:z,bytes:z-a+1};
 }
 return {slice:slice,index:index,range:range};
})();

// Configuration: defaults plus optional literal module arguments. No BoxJS, no persistence.
var DSConfig21=(function(){
 var defaults={sourceLanguage:'AUTO',position:'zh-first',layout:'bilingual',retry:{maxRetries:1,baseDelayMs:500},logLevel:'WARN'};
 var languages=['AUTO','EN','JA','KO','FR','DE','ES','IT','RU','PT','TR','ID','TH','AR','ZH','ZH-HANS','ZH-CN','ZH-HANT','ZH-TW','ZH-HK'];
 function resolve(value){
  if(value==null)value={};if(typeof value!=='object'||Array.isArray(value))throw Error('CONFIG_INVALID');
  Object.keys(value).forEach(function(k){if(!Object.prototype.hasOwnProperty.call(defaults,k))throw Error('CONFIG_UNKNOWN_FIELD');});
  var c=Object.assign({},defaults,value);c.retry=Object.assign({},defaults.retry,value.retry||{});
  if(languages.indexOf(c.sourceLanguage)<0||['zh-first','original-first'].indexOf(c.position)<0||['bilingual','zh-only'].indexOf(c.layout)<0||['OFF','ERROR','WARN','INFO'].indexOf(c.logLevel)<0)throw Error('CONFIG_INVALID');
  if(!Number.isInteger(c.retry.maxRetries)||c.retry.maxRetries<0||c.retry.maxRetries>1||!Number.isInteger(c.retry.baseDelayMs)||c.retry.baseDelayMs<250||c.retry.baseDelayMs>1500)throw Error('CONFIG_BUDGET_INVALID');
  return c;
 }
 return {resolve:resolve};
})();
// Module argument parser. Unexpanded {{{templates}}}, empty or malformed arguments fall back to defaults.
var DSPublicConfig21=(function(){
 var allowed=['Provider','SourceLanguage','Position','Layout'];
 function resolve(raw){
  var values=Object.create(null);
  if(raw&&typeof raw==='object'&&!Array.isArray(raw))Object.keys(raw).forEach(function(k){values[k]=String(raw[k]);});
  else if(typeof raw==='string'&&raw&&raw.indexOf('{{{')<0){
   if(raw.length>2048)throw Error('ARGUMENT_INVALID');
   if(raw.charAt(0)==='{'){var o=JSON.parse(raw);if(!o||typeof o!=='object'||Array.isArray(o))throw Error('ARGUMENT_INVALID');Object.keys(o).forEach(function(k){values[k]=String(o[k]);});}
   else raw.split('&').forEach(function(pair){var at=pair.indexOf('=');if(at<1)throw Error('ARGUMENT_INVALID');values[decodeURIComponent(pair.slice(0,at))]=decodeURIComponent(pair.slice(at+1));});
  }
  Object.keys(values).forEach(function(k){if(allowed.indexOf(k)<0)throw Error('ARGUMENT_INVALID');});
  if(values.Provider&&values.Provider!=='Google')throw Error('ARGUMENT_INVALID');
  return DSConfig21.resolve({sourceLanguage:String(values.SourceLanguage||'AUTO').toUpperCase(),position:values.Position||'zh-first',layout:values.Layout||'bilingual'});
 }
 return {resolve:resolve};
})();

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

// Translate each cue of one segment into Simplified Chinese; the second line is the original cue text.
var DSPipeline21=(function(){
 var cjk=/[㐀-鿿]/;
 function run(cues,c,ctx,cb){
  var original=cues.map(function(x){return x.input;}),spoken=original.filter(function(t){return t;});
  // Already Chinese (chosen in Netflix, or set in arguments): leave the segment untouched.
  if(/^ZH(?:-|$)/.test(c.sourceLanguage)||spoken.length&&spoken.every(function(t){return cjk.test(t);})){cb('SOURCE_ALREADY_CHINESE');return;}
  var groups;try{groups=DSProviders21.groups(original);}catch(e){cb('CUE_REQUEST_TOO_LARGE');return;}
  var zh=original.map(function(){return '';});
  function next(n){
   if(ctx.cancelled())return;
   if(n===groups.length){finish();return;}
   var ids=groups[n];
   DSProviders21.google(ids.map(function(i){return original[i];}),c.sourceLanguage,c,ctx,function(e,r){if(e){cb(e);return;}ids.forEach(function(i,j){zh[i]=r.texts[j];});next(n+1);});
  }
  function finish(){
   for(var i=0;i<original.length;i++)if(original[i]&&(!zh[i]||!zh[i].trim()||zh[i].indexOf('�')>=0)){cb('TRANSLATION_INCOMPLETE');return;}
   if(original.some(function(t){return t.length>20;})&&!zh.some(function(t){return cjk.test(t);})){cb('CHINESE_TARGET_MISSING');return;}
   cb(null,{zhTexts:zh,originalTexts:original});
  }
  next(0);
 }
 return {run:run};
})();

// Render one segment so that its UTF-8 byte length stays exactly the same as the original
// (Netflix on tvOS fetches indexed segments by byte range, so a longer body breaks playback).
// Order tried: bilingual (original layout -> compact metadata -> standard layout),
// then Chinese only (same three layouts). If nothing fits, the caller keeps the original.
// Derived from Netflix-ZhAr-Subtitles (MIT, (c) 2026 Ameder0201).
var DSRender21=(function(){
 function clean(s){if(typeof s!=='string'||DSV11.bytes(s)<0||s.indexOf('�')>=0)throw Error('BILINGUAL_TEXT_INVALID');return s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').replace(/[\r\n]+/g,' ').trim().replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
 function timing(head){var line=head.split(/\r?\n/).pop(),m=line.match(/^(\S+)[ \t]+-->[ \t]+(\S+)(.*)$/);if(!m)throw Error('BILINGUAL_RENDER_INVALID');return m;}
 function shortTime(t){return t.replace(/^00:(\d{2}:\d{2}\.\d{3})$/,'$1');}
 function timeKey(head){var t=timing(head);return shortTime(t[1])+'|'+shortTime(t[2]);}
 function shortHead(head,plain){
  var lines=head.split(/\r?\n/),m=timing(head),settings=m[3].trim();
  if(plain)settings=settings.split(/[ \t]+/).filter(function(s){return s&&!/^(?:line|position|size|align|region):/.test(s);}).join(' ');
  else settings=settings.replace(/[ \t]+/g,' ');
  return (plain?'':lines.slice(0,-1).join('\n')+(lines.length>1?'\n':''))+shortTime(m[1])+' --> '+shortTime(m[2])+(settings?' '+settings:'');
 }
 function compact(parsed,texts,plain){
  var byPart={};parsed.cues.forEach(function(c,i){byPart[c.part]=i;});
  var blocks=[];
  parsed.parts.forEach(function(part,n){
   if(n===0||!part||/^\s*$/.test(part))return;
   if(Object.prototype.hasOwnProperty.call(byPart,n)){var i=byPart[n],c=parsed.cues[i];blocks.push(shortHead(c.head,plain)+'\n'+texts[i]);}
   else if(!/^NOTE(?:[ \t\r\n]|$)/.test(part)&&!(plain&&/^(?:STYLE|REGION)(?:\r?\n|$)/.test(part)))blocks.push(part.replace(/\r\n/g,'\n'));
  });
  return blocks.join('\n\n')+'\n\n';
 }
 function cueTexts(p,zh,orig,position,layout){
  return p.cues.map(function(c,i){
   if(!c.input)return c.original.replace(/\r\n/g,'\n');
   var a=clean(zh[i]);if(!a)throw Error('BILINGUAL_TEXT_INVALID');
   if(layout==='zh-only')return a;
   var b=clean(orig[i]);if(!b||b===a)return a;
   return position==='original-first'?b+'\n'+a:a+'\n'+b;
  });
 }
 function layoutOut(p,texts,sourceBytes){
  var parts=p.parts.slice();
  p.cues.forEach(function(c,i){if(c.input)parts[c.part]=c.head+c.nl+texts[i].replace(/\n/g,c.nl);});
  var out=parts.join('').slice(8),mode='OriginalLayout';
  if(DSV11.bytes(out)>sourceBytes){out=compact(p,texts,false);mode='CompactMetadata';}
  if(DSV11.bytes(out)>sourceBytes){out=compact(p,texts,true);mode='StandardLayout';}
  return {out:out,mode:mode,bytes:DSV11.bytes(out)};
 }
 function pad(out,free){
  if(!free)return out;
  var sep=/\n\n$/.test(out)?'':/\n$/.test(out)?'\n':'\n\n';
  return free>=sep.length+7?out+sep+'NOTE\n'+' '.repeat(free-sep.length-7)+'\n\n':out+'\n'.repeat(free);
 }
 function compileDetailed(source,zh,orig,position,layout,count){
  var p=DSV11.parse('WEBVTT\n\n'+source),sourceBytes=DSV11.bytes(source);
  if(p.cues.length!==count||zh.length!==count||orig.length!==count)throw Error('BILINGUAL_COUNT_INVALID');
  var layouts=layout==='zh-only'?['zh-only']:['bilingual','zh-only'],smallest=null;
  for(var k=0;k<layouts.length;k++){
   var texts=cueTexts(p,zh,orig,position,layouts[k]),r=layoutOut(p,texts,sourceBytes);
   if(smallest===null||r.bytes<smallest)smallest=r.bytes;
   if(r.bytes>sourceBytes)continue;
   var out=pad(r.out,sourceBytes-r.bytes),q=DSV11.parse('WEBVTT\n\n'+out);
   if(DSV11.bytes(out)!==sourceBytes||q.cues.length!==count||q.cues.some(function(c,i){
    return timeKey(c.head)!==timeKey(p.cues[i].head)||(r.mode==='OriginalLayout'&&c.head!==p.cues[i].head)||c.original.replace(/\r\n/g,'\n').replace(/\n+$/,'')!==texts[i].replace(/\n+$/,'');
   }))throw Error('BILINGUAL_RENDER_INVALID');
   return {body:out,mode:r.mode,layout:layouts[k],payloadBytes:r.bytes,sourceBytes:sourceBytes};
  }
  var error=Error('BILINGUAL_SEGMENT_OVERFLOW');error.capacity={sourceBytes:sourceBytes,smallestBytes:smallest,cueCount:count};throw error;
 }
 return {compileDetailed:compileDetailed};
})();

var DEVICE_CONFIG;
try{DEVICE_CONFIG=DSPublicConfig21.resolve(typeof $argument==='undefined'?'':$argument);}
catch(e){try{console.log('Netflix-ZhEn ARGUMENT_DEFAULTS');}catch(ignore){}DEVICE_CONFIG=DSConfig21.resolve({});}
// Request-phase gateway for Netflix subtitle ranges on *.oca.nflxvideo.net.
// Fetches the requested indexed segment itself, translates it, and answers with an
// exact-length 206 body. Any failure returns the original bytes or passes the request through.
// Derived from Netflix-ZhAr-Subtitles (MIT, (c) 2026 Ameder0201).
(function(){
 var url=String($request.url||''),method=String($request.method||'GET').toUpperCase(),version='zhen-1.0.0',stopped=false,timer,start=Date.now();
 var originalSegment=null,originalOffset=0,renderCapacity=null,cfg=DEVICE_CONFIG,idx,rng,ctx;
 function done(r){if(!stopped){stopped=true;if(timer)clearTimeout(timer);$done(r||{});}}
 function header(h,n){var keys=Object.keys(h||{});for(var i=0;i<keys.length;i++)if(keys[i].toLowerCase()===n)return String(h[keys[i]]);return '';}
 function log(code){if(cfg&&cfg.logLevel!=='OFF')try{console.log('Netflix-ZhEn '+version+' '+code+(renderCapacity?' '+JSON.stringify(renderCapacity):''));}catch(e){}}
 function send(text,status,contentRange,extra){
  var h={'Content-Type':'text/vtt; charset=utf-8','Cache-Control':'no-store','Accept-Ranges':'bytes','Content-Length':String(DSV11.bytes(text)),'X-ZhEn-Version':version,'X-ZhEn-Translation-Calls':String(ctx?ctx.calls:0)};
  if(contentRange)h['Content-Range']=contentRange;
  Object.keys(extra||{}).forEach(function(k){h[k]=String(extra[k]);});
  done({response:{status:status,headers:h,body:text}});
 }
 function fallback(code){
  if(stopped)return;
  log(code);
  if(originalSegment&&rng){try{send(DSS19.slice(originalSegment,rng.start-originalOffset,rng.end-originalOffset+1),206,'bytes '+rng.start+'-'+rng.end+'/'+idx.bytes,{'X-ZhEn-Outcome':code});return;}catch(e){}}
  done({});
 }
 function pass(){done({});}
 function sourceGet(a,z,cb){
  if(stopped)return;
  var h={};Object.keys($request.headers||{}).forEach(function(k){if(!/^(range|accept-encoding|content-length|host|connection|if-.+)$/i.test(k))h[k]=$request.headers[k];});
  h.Range='bytes='+a+'-'+z;h['Accept-Encoding']='identity';h['X-ZhEn-Probe']=version;
  try{$httpClient.get({url:url,headers:h,timeout:5},function(e,r,b){if(!stopped)cb(e,r,b);});}catch(e){cb('source-request');}
 }
 function completePart(e,r,b,row){
  return !e&&r&&Number(r.status||r.statusCode)===206&&header(r.headers,'content-range')==='bytes '+row.offset+'-'+(row.offset+row.bytes-1)+'/'+idx.bytes&&header(r.headers,'content-length')===String(row.bytes)&&typeof b==='string'&&b.indexOf('�')<0&&DSV11.bytes(b)===row.bytes;
 }
 function segment(n,cb){
  var row=idx.rows[n];
  sourceGet(row.offset,row.offset+row.bytes-1,function(e,r,source){
   if(!completePart(e,r,source,row)){cb('SUBTITLE_SOURCE_RANGE');return;}
   originalSegment=source;originalOffset=row.offset;
   var parsed;try{parsed=DSV11.parse('WEBVTT\n\n'+source);if(parsed.cues.length!==row.cueCount)throw Error('Count');}catch(e2){cb('SUBTITLE_SOURCE_FORMAT');return;}
   DSPipeline21.run(parsed.cues,cfg,ctx,function(e3,result){
    if(e3){cb(e3);return;}
    try{cb(null,DSRender21.compileDetailed(source,result.zhTexts,result.originalTexts,cfg.position,cfg.layout,row.cueCount));}
    catch(err){renderCapacity=err.capacity||null;cb(err.message==='BILINGUAL_SEGMENT_OVERFLOW'?'BILINGUAL_SEGMENT_OVERFLOW':'BILINGUAL_RENDER_INVALID');}
   });
  });
 }
 function deliver(){
  try{rng=DSS19.range(header($request.headers,'range'),idx.bytes);}catch(e){pass();return;}
  if(!rng){done({response:{status:416,headers:{'Content-Range':'bytes */'+idx.bytes,'Accept-Ranges':'bytes','Content-Length':'0'},body:''}});return;}
  var cr='bytes '+rng.start+'-'+rng.end+'/'+idx.bytes;
  if(rng.end<idx.rows[0].offset){try{send(DSS19.slice(idx.header,rng.start,rng.end+1),206,cr,{'X-ZhEn-Outcome':'HEADER'});}catch(e){pass();}return;}
  // Only ranges that sit inside one indexed segment are rewritten; anything else stays original.
  var n=idx.rows.findIndex(function(row){return rng.start>=row.offset&&rng.end<row.offset+row.bytes;});
  if(n<0){pass();return;}
  segment(n,function(error,rendered){
   if(error){fallback(error);return;}
   try{send(DSS19.slice(rendered.body,rng.start-idx.rows[n].offset,rng.end-idx.rows[n].offset+1),206,cr,{'X-ZhEn-Outcome':rendered.layout==='zh-only'?'CHINESE_ONLY':'BILINGUAL','X-ZhEn-Segment':n,'X-ZhEn-Render-Mode':rendered.mode,'X-ZhEn-Source-Bytes':rendered.sourceBytes,'X-ZhEn-Payload-Bytes':rendered.payloadBytes});}
   catch(e){fallback('UTF8_RANGE_BOUNDARY');}
  });
 }
 function prepareIndex(){
  function parsePrefix(e,r,b){
   try{
    if(e||!r||Number(r.status||r.statusCode)!==206||typeof b!=='string')throw Error('Prefix');
    var m=header(r.headers,'content-range').match(/^bytes 0-(\d+)\/(\d+)$/);if(!m||Number(m[1])>8191)throw Error('Range');
    idx=DSS19.index(b,Number(m[2]));
   }catch(e2){pass();return;}
   deliver();
  }
  sourceGet(0,127,function(e,r,b){
   if(e||!r||typeof b!=='string'||! /^(?:﻿)?WEBVTT(?:[ \t\r\n]|$)/.test(b)){pass();return;}
   var m=header(r.headers,'content-range').match(/^bytes 0-(\d+)\/(\d+)$/);
   if(Number(r.status||r.statusCode)!==206||!m||Number(m[1])>127||Number(m[2])>524288){pass();return;}
   sourceGet(0,Math.min(8191,Number(m[2])-1),parsePrefix);
  });
 }
 try{
  // Skip our own probe requests and anything that is not a small subtitle range.
  if(!/^https?:\/\/[^/]+\.oca\.nflxvideo\.net\/\?o=\d+&v=\d+&e=\d+&t=.+/.test(url)||header($request.headers,'x-zhen-probe')){done({});return;}
  var candidate=header($request.headers,'range').match(/^bytes=(\d+)-(\d+)$/);
  if(method!=='GET'||!candidate||Number(candidate[2])-Number(candidate[1])+1>49152||Number(candidate[2])>=524288){done({});return;}
  ctx={deadline:start+28000,calls:0,cancelled:function(){return stopped;}};
  timer=setTimeout(function(){fallback('TRANSLATION_DEADLINE');},28000);
  prepareIndex();
 }catch(e){done({});}
})();

})();
