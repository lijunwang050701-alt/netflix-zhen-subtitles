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
