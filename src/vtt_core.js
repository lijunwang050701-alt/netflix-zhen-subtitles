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
