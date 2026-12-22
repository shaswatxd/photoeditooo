/**
 * libraw-wasm is built with Emscripten's embind, which creates its function
 * wrappers with `new Function(...)`. The site's Content-Security-Policy does
 * not allow 'unsafe-eval' (and should not), so in production Develop RAW
 * failed. This swaps the generator for an equivalent closure, what Emscripten
 * itself does with DYNAMIC_EXECUTION=0.
 *
 * The match is exact on purpose: if a library update changes the code, the
 * build fails here instead of shipping a RAW tool that breaks only in production.
 */

/** Start of embind's invoker generator in libraw-wasm 1.6.0's worker.js. */
const START = 'function li(e,r,t,n){var i=vt(e),o=e.length-2,';
const END = 'new Function(_,c)}';

/*
 * Same contract as the generated code: called as li(argTypes, isClassMethod,
 * returns, isAsync)(humanName, throwBindingError, invoker, fn, runDestructors,
 * fromRetWire, toClassParamWire, toArg0Wire..toArgNWire, ...argDestructors).
 */
const REPLACEMENT = `function li(e,r,t,n){var needs=vt(e),count=e.length-2;return function(humanName,throwBindingError,invoker,fn,runDestructors,fromRetWire,toClassParamWire,...rest){var toArg=rest.slice(0,count),dtors=rest.slice(count);return function(...args){var destructors=needs?[]:null,wired=[fn];r&&wired.push(toClassParamWire(destructors,this));for(var u=0;u<count;++u)wired.push(toArg[u](destructors,args[u]));var rv=invoker(...wired);if(needs)runDestructors(destructors);else{var d=0;for(var u=r?1:2;u<e.length;++u)if(e[u].destructorFunction!==null){var at=u===1?1:(r?2:1)+(u-2);dtors[d++](wired[at])}}if(t)return fromRetWire(rv)}}}`;

/*
 * embind's emval method caller (zi in the minified worker): same four call
 * kinds as the generated source. n = 8 bytes per argument slot.
 */
const EMVAL_GENERATED = 'var _=new Function(Object.keys(u),v)(...Object.values(u))';
const EMVAL_CLOSURE = `var _=function(handle,methodName,destructorsRef,args){var a=l.map((h,w)=>h(args+w*n)),val;switch(t){case 0:val=P.toValue(handle)(...a);break;case 2:val=new(P.toValue(handle))(...a);break;case 3:val=a[a.length-1];break;case 1:val=P.toValue(handle)[pr(methodName)](...a);break}if(!i.isVoid)return ji(s,destructorsRef,val)}`;

export function patchLibrawWorker(code) {
  const emval = code.indexOf(EMVAL_GENERATED);
  if (emval < 0 || code.indexOf(EMVAL_GENERATED, emval + 1) >= 0) {
    throw new Error('libraw-wasm: emval invoker not found exactly once; update scripts/librawNoEval.mjs');
  }
  code = code.slice(0, emval) + EMVAL_CLOSURE + code.slice(emval + EMVAL_GENERATED.length);
  const start = code.indexOf(START);
  if (start < 0) throw new Error('libraw-wasm: embind invoker not found; update scripts/librawNoEval.mjs');
  const end = code.indexOf(END, start);
  if (end < 0) throw new Error('libraw-wasm: embind invoker end not found; update scripts/librawNoEval.mjs');
  const patched = code.slice(0, start) + REPLACEMENT + code.slice(end + END.length);
  if (/new Function\s*\(/.test(patched)) throw new Error('libraw-wasm: another new Function() remains');
  return patched;
}

/** Vite plugin: applies the patch to libraw-wasm's worker, in dev and in the build. */
export function librawNoEval() {
  return {
    name: 'photoeditooo-libraw-no-eval',
    enforce: 'pre',
    transform(code, id) {
      if (!/libraw-wasm[\\/]dist[\\/]worker\.js/.test(id.split('?')[0])) return null;
      return { code: patchLibrawWorker(code), map: null };
    },
  };
}
