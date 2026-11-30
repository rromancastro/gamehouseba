// Inline before hydration so booking events can queue before GTM is downloaded.
// Keep this bootstrap dependency-free: it runs directly in the browser.
export const tagManagerBootstrap = `
(function(w,d){
  try{
    var fbclid=new URLSearchParams(w.location.search).get('fbclid');
    if(fbclid){
      d.cookie='_fbc=fb.1.'+Date.now()+'.'+fbclid+';path=/;max-age=7776000;domain=.gamehouseba.com;SameSite=Lax';
    }
  }catch(e){}
  if(w.gamehouseLoadTagManager) return;
  var containerId='GTM-T4LTBQDC';
  var events=['pointerdown','keydown','touchstart','wheel'];
  var started=false,loadTimer,deadlineTimer;
  w.dataLayer=w.dataLayer||[];
  w.dataLayer.push({'gtm.start':Date.now(),event:'gtm.js'});

  function cleanup(){
    w.clearTimeout(loadTimer);
    w.clearTimeout(deadlineTimer);
    w.removeEventListener('load',afterLoad);
    events.forEach(function(name){w.removeEventListener(name,start,true);});
  }
  function start(){
    if(started) return;
    started=true;
    cleanup();
    var script=d.createElement('script');
    script.id='gamehouse-gtm-container';
    script.async=true;
    script.src='https://www.googletagmanager.com/gtm.js?id='+containerId;
    d.head.appendChild(script);
  }
  function afterLoad(){loadTimer=w.setTimeout(start,2000);}
  w.gamehouseLoadTagManager=start;

  // Checkout and Tag Assistant must not wait for interaction or the timer.
  if(/^\\/(es|en)\\/(reservar|book|gift-card)(\\/|$)/.test(w.location.pathname) ||
      /[?&]gtm_(debug|preview)=/.test(w.location.search)){
    start();
    return;
  }
  events.forEach(function(name){w.addEventListener(name,start,{capture:true,passive:true});});
  // A hard deadline also covers slow pages whose load event takes too long.
  deadlineTimer=w.setTimeout(start,4000);
  if(d.readyState==='complete') afterLoad();
  else w.addEventListener('load',afterLoad,{once:true});
})(window,document);
`;
