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
