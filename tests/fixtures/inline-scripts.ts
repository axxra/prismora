/**
 * The no-flash scripts of earlier releases, as a page's HTML still holds them after an update of the package: the copy
 * is in the app's own file. 0.15.0 set the saved mode and theme without a record of what the page was written with;
 * 0.16.1 kept that record.
 */
export const INLINE_SCRIPTS = {
  '0.15.0': String.raw`(()=>{try{var s=JSON.parse(localStorage.getItem('pm-theme')||'{}'),d=document.documentElement,ok=function(v){return typeof v==='string'&&/^[a-z0-9-]{1,32}$/.test(v)},p={"font":"data-font","surface":"data-surface","radius":"data-radius","density":"data-density","motion":"data-motion","textSize":"data-text-size","transition":"data-theme-transition"};if(s.mode==='light'||s.mode==='dark')d.dataset.mode=s.mode;if(ok(s.theme))d.dataset.theme=s.theme;var a=d.__pmAuthored||(d.__pmAuthored={tune:{}}),w=a.prefs||(a.prefs={});for(var k in p)if(ok(s[k])){if(!(p[k] in w))w[p[k]]=d.getAttribute(p[k]);d.setAttribute(p[k],s[k])}if(s.mobile==='native'||s.mobile==='web'){if(!('mobile' in a))a.mobile=d.getAttribute('mobile');d.setAttribute('mobile',s.mobile==='web'?'false':'')}var t=s.tune;if(t&&typeof t==='object')for(var n in t)if(/^--pm-[a-z-]{1,40}$/.test(n)&&typeof t[n]==='string'&&/^-?\d{1,4}(\.\d{1,4})?(deg|px|%|rem|em)?$/.test(t[n])){if(!(n in a.tune))a.tune[n]=d.style.getPropertyValue(n);d.style.setProperty(n,t[n])}}catch(e){}})();`,
  '0.16.1': String.raw`(()=>{try{var s=JSON.parse(localStorage.getItem('pm-theme')||'{}'),d=document.documentElement,ok=function(v){return typeof v==='string'&&/^[a-z0-9-]{1,32}$/.test(v)},p={"mode":"data-mode","theme":"data-theme","font":"data-font","surface":"data-surface","radius":"data-radius","density":"data-density","motion":"data-motion","textSize":"data-text-size","transition":"data-theme-transition"};var a=d.__pmAuthored||(d.__pmAuthored={tune:{}}),w=a.prefs||(a.prefs={});for(var k in p)if(k==='mode'?s.mode==='light'||s.mode==='dark':ok(s[k])){if(!(p[k] in w))w[p[k]]=d.getAttribute(p[k]);d.setAttribute(p[k],s[k])}if(s.mobile==='native'||s.mobile==='web'){if(!('mobile' in a))a.mobile=d.getAttribute('mobile');d.setAttribute('mobile',s.mobile==='web'?'false':'')}var t=s.tune;if(t&&typeof t==='object')for(var n in t)if(/^--pm-[a-z-]{1,40}$/.test(n)&&typeof t[n]==='string'&&/^-?\d{1,4}(\.\d{1,4})?(deg|px|%|rem|em)?$/.test(t[n])){if(!(n in a.tune))a.tune[n]=d.style.getPropertyValue(n);d.style.setProperty(n,t[n])}}catch(e){}})();`,
} as const;

/**
 * What a `ThemeController` of 0.15 and 0.16 saved: every choice there is, null where the visitor made none. The mode was
 * then `system`.
 */
export const savedByController = (choices: Record<string, unknown>): string => JSON.stringify({
  mode: 'system', theme: null, font: null, surface: null, radius: null, density: null, motion: null, textSize: null, transition: null, mobile: null, tune: null, ...choices,
});
