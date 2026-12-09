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
