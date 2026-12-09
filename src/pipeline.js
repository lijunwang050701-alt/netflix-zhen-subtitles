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
