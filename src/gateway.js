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
