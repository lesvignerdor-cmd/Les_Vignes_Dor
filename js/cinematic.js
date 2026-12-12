/* ==========================================================================
   LES VIGNES D'OR — CINEMATIC LAYER
   GSAP + ScrollTrigger + Lenis, SVG și canvas.
   Se adaugă peste funcționalitățile existente (taburi, coș, formulare, RO/EN)
   fără să le înlocuiască.
   ========================================================================== */
(function(){
  'use strict';

  var doc = document, root = doc.documentElement;
  var intro = doc.getElementById('lvIntro');

  function bail(){
    root.classList.remove('lv-anim');
    if(intro && intro.parentNode) intro.parentNode.removeChild(intro);
  }
  if(!window.gsap || !window.ScrollTrigger){ bail(); return; }

  var gsap = window.gsap, ST = window.ScrollTrigger;
  gsap.registerPlugin(ST);
  ST.config({ ignoreMobileResize:true });

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(hover:hover) and (pointer:fine)').matches;
  var DPR = Math.min(2, window.devicePixelRatio || 1);
  var SVGNS = 'http://www.w3.org/2000/svg';

  function $(s, r){ return (r || doc).querySelector(s); }
  function $$(s, r){ return Array.prototype.slice.call((r || doc).querySelectorAll(s)); }
  function clamp(v, a, b){ return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t){ return a + (b - a) * t; }
  function seg(p, a, b){ return clamp((p - a) / (b - a), 0, 1); }
  function easeIO(t){ return t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3) / 2; }
  function easeOut(t){ return 1 - Math.pow(1 - t, 3); }
  function rnd(a, b){ return a + Math.random() * (b - a); }
  function lang(){ return root.getAttribute('lang') === 'en' ? 'en' : 'ro'; }
  function svg(tag, attrs){ var e = doc.createElementNS(SVGNS, tag); for(var k in attrs) e.setAttribute(k, attrs[k]); return e; }
  function headerOffset(){
    var h = $('.site-header'), v = $('#vineStrip');
    return (h ? h.offsetHeight : 0) + (v ? v.offsetHeight : 0);
  }
  function panelActive(id){ var p = doc.getElementById('tab-' + id); return !!(p && p.classList.contains('active')); }

  /* ------------------------------------------------------------------
     Ciorchini SVG (generați din atribute data-*)
     ------------------------------------------------------------------ */
  function buildCluster(g){
    var cx = +g.getAttribute('data-cx'), cy = +g.getAttribute('data-cy'), r = +g.getAttribute('data-r');
    var rows = +g.getAttribute('data-rows'), fill = g.getAttribute('data-fill'), wide = g.hasAttribute('data-wide');
    var out = [];
    for(var i = 0; i < rows; i++){
      // ciorchine organic: rânduri care se îngustează, ușor decalate, cu boabe de mărimi diferite
      var n = wide ? (rows + 3 - i) : Math.max(1, Math.round((rows - i) * (i === 0 ? .8 : 1) - (i > rows * .6 ? .4 : 0)));
      var y = wide ? cy - i * r * 1.4 : cy + i * r * 1.5;
      var shift = (i % 2 ? .45 : -.2) * r + (wide ? 0 : Math.sin(i * 1.3) * r * .5);
      for(var j = 0; j < n; j++){
        if(!wide && i > 0 && i < rows - 1 && n > 2 && Math.random() < .12) continue;
        var x = cx + shift + (j - (n - 1) / 2) * r * 1.72 + (Math.random() - .5) * r * .5;
        var c = svg('circle', {cx: x.toFixed(1), cy: (y + (Math.random() - .5) * r * .55).toFixed(1), r: (r * rnd(.82, 1.08)).toFixed(1), fill: fill});
        g.appendChild(c); out.push(c);
      }
    }
    if(!wide) out.reverse(); // de jos în sus pentru animații
    return out;
  }
  $$('[data-rows]').forEach(buildCluster);

  function prepStroke(el){
    var L = 0; try{ L = el.getTotalLength(); }catch(e){}
    if(!L) L = 1000;
    el.style.strokeDasharray = L + ' ' + L;
    el.style.strokeDashoffset = L;
    return L;
  }

  /* ------------------------------------------------------------------
     Sprite-uri pentru boabe (canvas) — reflexie 3D
     ------------------------------------------------------------------ */
  var PALETTES = {
    wine:  ['#F2BCD0', '#A0275C', '#4C0828', '#19020B'],
    deep:  ['#D99AB6', '#7A1844', '#3A0520', '#12010A'],
    gold:  ['#FFF6D6', '#E8CC85', '#B9893F', '#5E4216'],
    green: ['#F4F7C8', '#BACB6B', '#6E8A34', '#2C3D12']
  };
  function berrySprite(r, pal){
    var s = Math.ceil(r * 2 * DPR + 4), c = doc.createElement('canvas'); c.width = c.height = s;
    var x = c.getContext('2d'), m = s / 2, R = r * DPR;
    var g = x.createRadialGradient(m - R * .35, m - R * .4, R * .05, m, m, R);
    g.addColorStop(0, pal[0]); g.addColorStop(.22, pal[1]); g.addColorStop(.68, pal[2]); g.addColorStop(1, pal[3]);
    x.fillStyle = g; x.beginPath(); x.arc(m, m, R, 0, Math.PI * 2); x.fill();
    x.globalAlpha = .55; x.fillStyle = '#fff'; x.beginPath(); x.ellipse(m - R * .38, m - R * .42, R * .18, R * .11, -.7, 0, Math.PI * 2); x.fill();
    return c;
  }
  function fitCanvas(cv){
    var w = cv.clientWidth, h = cv.clientHeight;
    if(!w || !h) return null;
    if(cv.width !== Math.round(w * DPR) || cv.height !== Math.round(h * DPR)){ cv.width = Math.round(w * DPR); cv.height = Math.round(h * DPR); }
    var ctx = cv.getContext('2d'); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    return {ctx: ctx, w: w, h: h};
  }

  /* ------------------------------------------------------------------
     Smooth scrolling (Lenis)
     ------------------------------------------------------------------ */
  var lenis = null;
  if(!reduce && window.Lenis){
    lenis = new window.Lenis({
      lerp: .1, smoothWheel: true, wheelMultiplier: 1,
      prevent: function(node){ return !!(node && node.closest && node.closest('.cart-overlay,.tm-modal,.lv-lb,.lightbox,.main-nav,.lv-intro')); }
    });
    lenis.on('scroll', ST.update);
    gsap.ticker.add(function(t){ lenis.raf(t * 1000); });
    gsap.ticker.lagSmoothing(0);
    // oprește derularea paginii cât timp e deschisă o fereastră (coș, echipă, galerie)
    var modalSel = ['#cartOverlay', '#tmModal', '.lv-lb', '#lightbox'];
    var syncModal = function(){
      var open = modalSel.some(function(s){ var m = $(s); if(!m) return false; return !m.hidden && (m.id !== 'tmModal' && m.id !== 'lightbox' ? true : m.classList.contains('open')); });
      if(open) lenis.stop(); else if(!introRunning) lenis.start();
    };
    var mo = new MutationObserver(syncModal);
    modalSel.forEach(function(s){ var m = $(s); if(m) mo.observe(m, {attributes: true, attributeFilter: ['hidden', 'class']}); });
  }
  function scrollToEl(target, off){
    var el = typeof target === 'string' ? $(target) : target; if(!el) return;
    var o = -(off == null ? headerOffset() + 10 : off);
    if(lenis) lenis.scrollTo(el, {offset: o, duration: 1.4});
    else window.scrollTo({top: el.getBoundingClientRect().top + window.pageYOffset + o, behavior: reduce ? 'auto' : 'smooth'});
  }

  /* ------------------------------------------------------------------
     Registrul de panouri (taburi): fiecare panou își creează animațiile
     când devine vizibil prima dată; cele ascunse sunt dezactivate.
     ------------------------------------------------------------------ */
  var panelInits = {}, panelTriggers = {}, panelDone = {};
  function onPanel(id, fn){ (panelInits[id] = panelInits[id] || []).push(fn); }
  function activatePanel(id){
    Object.keys(panelTriggers).forEach(function(k){
      if(k !== id) panelTriggers[k].forEach(function(t){ t.disable(false); });
    });
    if(!panelDone[id]){
      panelDone[id] = true;
      var before = ST.getAll();
      (panelInits[id] || []).forEach(function(fn){ try{ fn(); }catch(e){ if(window.console) console.warn('[cinematic]', e); } });
      (panelInits['*'] || []).forEach(function(fn){ try{ fn(doc.getElementById('tab-' + id)); }catch(e){ if(window.console) console.warn('[cinematic]', e); } });
      panelTriggers[id] = ST.getAll().filter(function(t){ return before.indexOf(t) < 0; });
    } else {
      (panelTriggers[id] || []).forEach(function(t){ t.enable(false); });
    }
    requestAnimationFrame(function(){ ST.refresh(); });
  }
  function currentPanel(){ var p = $('.panel.active'); return p ? p.getAttribute('data-tab') : 'acasa'; }

  /* ==================================================================
     1. INTRO CINEMATIC
     ================================================================== */
  var introRunning = false;
  function runIntro(after){
    if(!intro || reduce || root.classList.contains('lv-no-intro')){
      if(intro && intro.parentNode) intro.parentNode.removeChild(intro);
      root.classList.remove('lv-intro-on');
      after(false); return;
    }
    introRunning = true;
    try{ sessionStorage.setItem('lvdo-intro', '1'); }catch(e){}
    intro.style.animation = 'none';
    root.style.overflow = 'hidden';
    if(lenis) lenis.stop();

    var stage = $('.lv-intro-stage', intro), stems = $$('.iv-stem', intro), tendrils = $$('.iv-tendril', intro);
    var leaves = $$('.iv-l', intro), berries = $$('.iv-cluster circle', intro);
    stems.forEach(prepStroke); tendrils.forEach(prepStroke);
    gsap.set(leaves, {scale: 0, transformOrigin: '50% 100%'});
    gsap.set(berries, {scale: 0, transformOrigin: '50% 50%'});
    var hole = {r: 0};
    var setMask = function(){
      var m = 'radial-gradient(circle at 50% 47%, transparent ' + hole.r + 'vmax, #000 ' + (hole.r + .6) + 'vmax)';
      intro.style.webkitMaskImage = m; intro.style.maskImage = m;
    };

    var finished = false;
    var finish = function(){
      if(finished) return; finished = true;
      introRunning = false;
      if(intro.parentNode) intro.parentNode.removeChild(intro);
      root.style.overflow = '';
      root.classList.remove('lv-intro-on');
      if(lenis) lenis.start();
    };
    var heroStarted = false;
    var startHero = function(){ if(!heroStarted){ heroStarted = true; after(true); } };

    var tl = gsap.timeline({onComplete: finish});
    tl.to($('.lv-intro-bar i', intro), {scaleX: 1, duration: 3.3, ease: 'none'}, 0)
      .to(stems, {strokeDashoffset: 0, duration: 1.7, ease: 'power2.inOut', stagger: .12}, .1)
      .to(tendrils, {strokeDashoffset: 0, duration: .7, ease: 'power1.out', stagger: .1}, 1.0)
      .to(leaves, {scale: 1, duration: .8, ease: 'back.out(1.8)', stagger: .12}, .55)
      .fromTo($('.lv-intro-logo', intro), {opacity: 0, scale: .86, filter: 'blur(14px)'}, {opacity: 1, scale: 1, filter: 'blur(0px)', duration: 1.3, ease: 'power3.out'}, .45)
      .to($('.lv-intro-glow', intro), {opacity: 1, duration: 1.4, ease: 'power2.out'}, .6)
      .fromTo($('.lv-shine', intro), {backgroundPosition: '120% 0'}, {backgroundPosition: '-40% 0', duration: 1.4, ease: 'power2.inOut'}, 1.25)
      .to(berries, {scale: 1, duration: .55, ease: 'back.out(3)', stagger: .035}, 1.05)
      .fromTo($('.lv-intro-name', intro), {opacity: 0, letterSpacing: '.7em'}, {opacity: 1, letterSpacing: '.32em', duration: 1.1, ease: 'power3.out'}, 1.55)
      .fromTo($('.lv-intro-slogan', intro), {opacity: 0, y: 18, filter: 'blur(8px)', clipPath: 'inset(0 100% 0 0)'}, {opacity: 1, y: 0, filter: 'blur(0px)', clipPath: 'inset(0 0% 0 0)', duration: 1.2, ease: 'power3.out'}, 1.85)
      .addLabel('out', 3.35)
      .to(stage, {scale: 1.14, opacity: 0, filter: 'blur(10px)', duration: .95, ease: 'power3.in'}, 'out')
      .to([$('.lv-intro-skip', intro), $('.lv-intro-bar', intro)], {opacity: 0, duration: .3}, 'out')
      .call(startHero, null, 'out+=.35')
      .to(hole, {r: 120, duration: 1.25, ease: 'expo.inOut', onUpdate: setMask}, 'out+=.3');

    var skip = $('.lv-intro-skip', intro);
    if(skip) skip.addEventListener('click', function(){ if(tl.time() < tl.labels.out) tl.seek('out'); });
    doc.addEventListener('keydown', function onKey(e){
      if(e.key === 'Escape' && introRunning){ if(tl.time() < tl.labels.out) tl.seek('out'); }
      if(!introRunning) doc.removeEventListener('keydown', onKey);
    });
  }

  /* ==================================================================
     2. HERO
     ================================================================== */
  var hero = $('#lvHero');
  var heroTitle = hero && $('.hero-title', hero);
  if(heroTitle){
    var text = heroTitle.textContent.trim();
    heroTitle.setAttribute('aria-label', text);
    heroTitle.textContent = '';
    text.split(' ').forEach(function(word){
      var w = doc.createElement('span'); w.className = 'w'; w.setAttribute('aria-hidden', 'true');
      var gold = /^d['’]Or$/i.test(word);
      word.split('').forEach(function(ch){
        var c = doc.createElement('span'); c.className = 'h1-char' + (gold ? ' gold' : ''); c.textContent = ch; w.appendChild(c);
      });
      heroTitle.appendChild(w);
    });
  }

  function heroIn(fromIntro){
    if(!hero) return;
    var copy = $('.hero-copy', hero), stats = $('.hero-stats', hero);
    if(reduce){ gsap.set([copy, stats], {opacity: 1}); return; }
    var chars = $$('.h1-char', hero);
    var stems = $$('.hv-stem', hero), tendrils = $$('.hv-tendril', hero);
    stems.forEach(prepStroke); tendrils.forEach(prepStroke);
    var leaves = $$('.hv-l', hero), berries = $$('.hv-cluster circle', hero);
    gsap.set([copy, stats], {opacity: 1, animation: 'none'});
    var tl = gsap.timeline({delay: fromIntro ? 0 : .15});
    tl.fromTo($('.hero-bg img', hero), {scale: 1.3, filter: 'saturate(.6) contrast(1.1) blur(6px)'}, {scale: 1.12, filter: 'saturate(1.08) contrast(1.05) blur(0px)', duration: 2.4, ease: 'expo.out'}, 0)
      .from($('.medallion', hero), {scale: .4, rotation: -120, opacity: 0, duration: 1.4, ease: 'expo.out'}, .1)
      .from($('.hero-place', hero), {opacity: 0, letterSpacing: '.7em', duration: 1.2, ease: 'power3.out'}, .3)
      .from($('.eyebrow', hero), {opacity: 0, x: -20, duration: .8, ease: 'power3.out'}, .4)
      .from(chars, {yPercent: 115, rotationX: -85, opacity: 0, filter: 'blur(8px)', transformOrigin: '50% 100% -40px', duration: 1.1, ease: 'expo.out', stagger: .045}, .35)
      .from($('.hero-slogan', hero), {clipPath: 'inset(0 100% 0 0)', opacity: 0, duration: 1.2, ease: 'power3.inOut'}, .9)
      .from($('.lede', hero), {opacity: 0, y: 24, filter: 'blur(6px)', duration: 1, ease: 'power3.out'}, 1.05)
      .from($$('.hero-actions > *', hero), {opacity: 0, y: 24, scale: .94, duration: .8, ease: 'back.out(1.6)', stagger: .07}, 1.2)
      .from($$('.hero-stat', hero), {opacity: 0, y: 30, duration: .9, ease: 'power3.out', stagger: .1}, 1.4)
      .to(stems, {strokeDashoffset: 0, duration: 2.2, ease: 'power2.inOut', stagger: .15}, .2)
      .to(tendrils, {strokeDashoffset: 0, duration: .9, ease: 'power1.out', stagger: .08}, 1.3)
      .from(leaves, {scale: 0, rotation: -30, transformOrigin: '50% 100%', duration: .9, ease: 'back.out(1.7)', stagger: .1}, .9)
      .from(berries, {scale: 0, transformOrigin: '50% 50%', duration: .5, ease: 'back.out(3)', stagger: .02}, 1.4)
      .from($('.hero-scroll', hero), {opacity: 0, y: -10, duration: .8}, 1.8);
    // frunzele se leagănă în vânt
    gsap.to($$('.hv-sway', hero), {rotation: function(i){ return i % 2 ? 3 : -3; }, transformOrigin: '50% 100%', duration: function(){ return rnd(2.6, 3.6); }, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 2});
  }

  function heroScroll(){
    if(!hero || reduce) return;
    var bg = $('.hero-bg', hero), copy = $('.hero-copy', hero), sun = $('.hero-sun', hero);
    gsap.to(bg, {yPercent: 22, ease: 'none', scrollTrigger: {trigger: hero, start: 'top top', end: 'bottom top', scrub: true}});
    gsap.to(sun, {yPercent: 40, ease: 'none', scrollTrigger: {trigger: hero, start: 'top top', end: 'bottom top', scrub: true}});
    gsap.fromTo([copy, $('.hero-stats', hero)], {y: 0, opacity: 1}, {y: -90, opacity: .15, ease: 'none', immediateRender: false, scrollTrigger: {trigger: hero, start: 'top top', end: 'bottom top', scrub: true}});
    gsap.to($('.hero-vines', hero), {y: 60, ease: 'none', scrollTrigger: {trigger: hero, start: 'top top', end: 'bottom top', scrub: true}});
  }

  function heroMouse(){
    if(!hero || reduce) return;
    var img = $('.hero-bg img', hero), sun = $('.hero-sun', hero), vines = $$('.hero-vines > div', hero);
    if(finePointer){
      var qx = gsap.quickTo(img, 'x', {duration: 1.2, ease: 'power3'}), qy = gsap.quickTo(img, 'y', {duration: 1.2, ease: 'power3'});
      var sx = gsap.quickTo(sun, 'x', {duration: 1.6, ease: 'power3'}), sy = gsap.quickTo(sun, 'y', {duration: 1.6, ease: 'power3'});
      hero.addEventListener('pointermove', function(e){
        var r = hero.getBoundingClientRect(), nx = (e.clientX - r.left) / r.width - .5, ny = (e.clientY - r.top) / r.height - .5;
        qx(-nx * 26); qy(-ny * 16); sx(nx * 70); sy(ny * 50);
        vines.forEach(function(v, i){ gsap.to(v, {rotation: (i ? -1 : 1) * nx * 2.2, transformOrigin: '50% 100%', duration: 1.2, ease: 'power3', overwrite: 'auto'}); });
      });
    }
    // praf auriu care reacționează la mouse
    var cv = $('.hero-dust', hero), P = [], mouse = {x: -999, y: -999}, dim = null, running = false;
    function seed(){
      dim = fitCanvas(cv); if(!dim) return;
      var n = Math.min(150, Math.round(dim.w * dim.h / 12000));
      P = []; for(var i = 0; i < n; i++) P.push({x: rnd(0, dim.w), y: rnd(0, dim.h), r: rnd(.6, 2.2), vx: rnd(-.12, .12), vy: rnd(-.45, -.08), a: rnd(.25, .9), tw: rnd(0, 6.28), ox: 0, oy: 0});
    }
    hero.addEventListener('pointermove', function(e){ var r = cv.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; });
    hero.addEventListener('pointerleave', function(){ mouse.x = mouse.y = -999; });
    function tick(t){
      if(!dim) seed(); if(!dim) return;
      var ctx = dim.ctx; ctx.clearRect(0, 0, dim.w, dim.h);
      ctx.globalCompositeOperation = 'lighter';
      for(var i = 0; i < P.length; i++){
        var p = P[i];
        p.x += p.vx; p.y += p.vy; p.tw += .03;
        if(p.y < -10){ p.y = dim.h + 10; p.x = rnd(0, dim.w); }
        if(p.x < -10) p.x = dim.w + 10; else if(p.x > dim.w + 10) p.x = -10;
        var dx = p.x + p.ox - mouse.x, dy = p.y + p.oy - mouse.y, d2 = dx*dx + dy*dy;
        if(d2 < 19600){ var d = Math.sqrt(d2) || 1, f = (140 - d) / 140; p.ox += dx / d * f * 2.4; p.oy += dy / d * f * 2.4; }
        p.ox *= .94; p.oy *= .94;
        var a = p.a * (.55 + .45 * Math.sin(p.tw));
        var x = p.x + p.ox, y = p.y + p.oy;
        var g = ctx.createRadialGradient(x, y, 0, x, y, p.r * 4);
        g.addColorStop(0, 'rgba(255,236,180,' + a + ')'); g.addColorStop(.4, 'rgba(228,201,131,' + (a * .45) + ')'); g.addColorStop(1, 'rgba(228,201,131,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, p.r * 4, 0, 6.283); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    ST.create({trigger: hero, start: 'top bottom', end: 'bottom top', onToggle: function(s){
      if(s.isActive && !running){ running = true; gsap.ticker.add(tick); }
      else if(!s.isActive && running){ running = false; gsap.ticker.remove(tick); }
    }});
    window.addEventListener('resize', function(){ dim = null; });
    var sc = $('.hero-scroll', hero);
    if(sc) sc.addEventListener('click', function(){ scrollToEl('#lvWelcome'); });
  }

  /* ==================================================================
     Vița care crește la scroll
     ================================================================== */
  function growVineScene(){
    var host = $('#lvWelcome'), svgEl = host && $('.lv-growvine svg', host); if(!svgEl) return;
    var stem = $('.gv-stem', svgEl), L = prepStroke(stem);
    var LEAF = 'M0,0 C-6,-4 -18,-2 -22,-10 C-30,-12 -34,-22 -28,-28 C-34,-36 -26,-46 -16,-42 C-14,-52 -4,-56 0,-48 C4,-56 14,-52 16,-42 C26,-46 34,-36 28,-28 C34,-22 30,-12 22,-10 C18,-2 6,-4 0,0Z';
    var tl = gsap.timeline({scrollTrigger: {trigger: host, start: 'top 75%', end: 'bottom 35%', scrub: reduce ? false : .8}});
    tl.to(stem, {strokeDashoffset: 0, duration: 1, ease: 'none'}, 0);
    [.07, .16, .27, .37, .48, .58, .69, .8, .9].forEach(function(f, i){
      var pt = stem.getPointAtLength(L * f), pt2 = stem.getPointAtLength(Math.min(L, L * f + 2));
      var ang = Math.atan2(pt2.y - pt.y, pt2.x - pt.x) * 180 / Math.PI + (i % 2 ? 60 : -60) - 90;
      var g = svg('g', {transform: 'translate(' + pt.x.toFixed(1) + ',' + pt.y.toFixed(1) + ') rotate(' + ang.toFixed(1) + ') scale(' + rnd(.9, 1.3).toFixed(2) + ')'});
      var inner = svg('g', {}); inner.appendChild(svg('path', {d: LEAF, class: 'gv-leaf'})); g.appendChild(inner); svgEl.appendChild(g);
      tl.from(inner, {scale: 0, rotation: -40, transformOrigin: '50% 100%', duration: .08, ease: 'back.out(2)'}, f);
    });
    [.22, .52, .76].forEach(function(f, k){
      var pt = stem.getPointAtLength(L * f);
      var g = svg('g', {'data-cx': (pt.x + (k % 2 ? -14 : 14)).toFixed(1), 'data-cy': (pt.y + 10).toFixed(1), 'data-r': '7', 'data-rows': '5', 'data-fill': 'url(#gvBerry)'});
      svgEl.appendChild(g);
      var b = buildCluster(g);
      b.forEach(function(c){ c.setAttribute('class', 'gv-berry'); });
      tl.from(b, {scale: 0, transformOrigin: '50% 50%', duration: .03, stagger: .006, ease: 'back.out(3)'}, f + .02);
    });
    if(reduce) tl.progress(1);
  }

  /* ==================================================================
     3A. TURNAREA VINULUI (sincronizată cu scroll-ul)
     ================================================================== */
  function pourScene(){
    var sec = $('#lvPour'); if(!sec) return;
    var bottle = $('#pgBottle'), stream = $('#pgStream'), glint = $('#pgStreamGlint'), fill = $('#pgWineFill'), top = $('#pgWineTop'), drops = $('#pgDrops');
    var lines = $$('.lv-pour-line', sec), bar = $('.lv-pour-meter .bar i', sec), pct = $('.lv-pour-pct', sec), halo = $('.lv-pour-halo', sec);
    var st = {p: reduce ? .97 : 0, level: 604, pouring: false, land: {x: 424, y: 604}};
    var D = [], lineIdx = -1, t0 = performance.now();

    function setLine(i){
      if(i === lineIdx) return; lineIdx = i;
      lines.forEach(function(l, k){
        if(reduce){ gsap.set(l, {opacity: k === i ? 1 : 0}); return; }
        if(k === i) gsap.fromTo(l, {opacity: 0, y: 40, filter: 'blur(8px)'}, {opacity: 1, y: 0, filter: 'blur(0px)', duration: .8, ease: 'power3.out', overwrite: true});
        else gsap.to(l, {opacity: 0, y: -30, filter: 'blur(6px)', duration: .5, ease: 'power2.in', overwrite: true});
      });
    }
    function wave(level, amp, t){
      var pts = [], x;
      for(x = 340; x <= 500; x += 8){
        var bump = Math.exp(-Math.pow((x - st.land.x) / 14, 2)) * (st.pouring ? -2.2 : 0);
        pts.push([x, level + Math.sin(x * .09 + t * 4) * amp + Math.sin(x * .05 - t * 2.3) * amp * .6 + bump]);
      }
      return pts;
    }
    function ptsD(pts){ return pts.map(function(q, i){ return (i ? 'L' : 'M') + q[0] + ',' + q[1].toFixed(2); }).join(' '); }
    function render(){
      var p = st.p, t = (performance.now() - t0) / 1000;
      var lift = easeIO(seg(p, .06, .3)), pourT = seg(p, .3, .78), back = easeIO(seg(p, .8, .94));
      var th = (lift * 112 + pourT * 12) * (1 - back);
      var cx = lerp(lerp(220, 207, lift), 220, back), cy = lerp(lerp(518, 333, lift), 518, back);
      bottle.setAttribute('transform', 'translate(' + cx.toFixed(2) + ',' + cy.toFixed(2) + ') rotate(' + th.toFixed(2) + ')');
      var rad = th * Math.PI / 180, mx = cx + 206 * Math.sin(rad), my = cy - 206 * Math.cos(rad);
      var level = 604 - 92 * easeOut(pourT); st.level = level;
      st.land.x = 424; st.land.y = level;
      var head = seg(p, .3, .33), tail = seg(p, .78, .82);
      st.pouring = head > 0 && tail < 1;
      if(st.pouring){
        var dx = Math.sin(rad), dy = -Math.cos(rad);
        var d = 'M' + mx.toFixed(1) + ',' + my.toFixed(1) + ' C' + (mx + dx * 26).toFixed(1) + ',' + (my + dy * 26).toFixed(1) + ' ' + st.land.x + ',' + (my + (level - my) * .42).toFixed(1) + ' ' + st.land.x + ',' + level.toFixed(1);
        stream.setAttribute('d', d); glint.setAttribute('d', d);
        var Lp = stream.getTotalLength() || 1;
        stream.style.strokeDasharray = (Lp * (head - tail)).toFixed(1) + ' ' + (Lp * 2).toFixed(1);
        stream.style.strokeDashoffset = (-Lp * tail).toFixed(1);
        glint.style.strokeDasharray = '10 22'; glint.style.strokeDashoffset = (-t * 140).toFixed(1);
        glint.style.opacity = head * (1 - tail);
        stream.style.opacity = 1;
      } else { stream.style.opacity = 0; glint.style.opacity = 0; }
      var amp = st.pouring ? 2.6 : (pourT > 0 ? 1 : .4);
      var surf = wave(level, amp, t);
      fill.setAttribute('d', ptsD(surf) + ' L500,640 L340,640 Z');
      var under = surf.map(function(q){ return [q[0], q[1] + 3.2]; }).reverse();
      top.setAttribute('d', ptsD(surf) + ' ' + ptsD(under).replace(/^M/, 'L') + ' Z');
      setLine(p < .34 ? 0 : p < .7 ? 1 : 2);
      bar.style.transform = 'scaleX(' + easeOut(pourT).toFixed(3) + ')';
      var v = Math.round(easeOut(pourT) * 100) + '%'; if(pct.textContent !== v) pct.textContent = v;
      halo.style.opacity = (.3 + .6 * easeOut(pourT)).toFixed(2);
      // stropi
      if(st.pouring && !reduce && Math.random() < .5 && head >= 1){
        var c = svg('circle', {r: rnd(1.2, 2.8).toFixed(1), fill: Math.random() < .3 ? '#E59AB4' : '#9E2447'});
        drops.appendChild(c); D.push({el: c, x: st.land.x + rnd(-4, 4), y: level, vx: rnd(-60, 60), vy: rnd(-170, -70)});
      }
      for(var i = D.length - 1; i >= 0; i--){
        var q = D[i]; q.vy += 900 / 60; q.x += q.vx / 60; q.y += q.vy / 60;
        if(q.vy > 0 && q.y > level){ drops.removeChild(q.el); D.splice(i, 1); continue; }
        q.el.setAttribute('cx', q.x.toFixed(1)); q.el.setAttribute('cy', q.y.toFixed(1));
      }
    }
    if(reduce){ render(); return; }
    var running = false, settle = null;
    function on(){ if(settle){ settle.kill(); settle = null; } if(!running){ running = true; gsap.ticker.add(render); } }
    function off(p){
      // lasă tween-ul să ajungă la capăt, apoi oprește bucla
      settle = gsap.to(st, {p: p, duration: .4, ease: 'power2.out', overwrite: true, onComplete: function(){ D.forEach(function(q){ q.el.remove(); }); D = []; render(); if(running){ running = false; gsap.ticker.remove(render); } }});
    }
    ST.create({
      trigger: sec, start: function(){ return 'top ' + headerOffset() + 'px'; }, end: function(){ return '+=' + Math.round(window.innerHeight * 2.4); },
      pin: true, anticipatePin: 1,
      onUpdate: function(s){ if(s.isActive){ on(); gsap.to(st, {p: s.progress, duration: .5, ease: 'power2.out', overwrite: true}); } },
      onToggle: function(s){ if(s.isActive) on(); else off(s.progress > .5 ? 1 : 0); },
      onRefresh: function(s){ if(!s.isActive){ st.p = s.progress > .5 ? 1 : 0; render(); } }
    });
    render();
  }

  /* ==================================================================
     3C. BOABELE CARE FORMEAZĂ NUMELE „Les Vignes d’Or”
     ================================================================== */
  function grapeLogoScene(){
    var sec = $('#lvGrapeLogo'); if(!sec) return;
    var cv = $('canvas', sec), cap = $('.lv-grapelogo-cap', sec), topCap = $('.lv-grapelogo-top', sec);
    var P = [], dim = null, sprites = null, prog = reduce ? 1 : 0, target = prog, ready = false;
    function setup(){
      dim = fitCanvas(cv); if(!dim) return false;
      var w = dim.w, h = dim.h, mobile = w < 700;
      var fs = mobile ? Math.min(w * .235, h * .17) : Math.min(w * .12, h * .26);
      var off = doc.createElement('canvas'); off.width = w; off.height = h;
      var o = off.getContext('2d');
      o.fillStyle = '#000'; o.textAlign = 'center'; o.textBaseline = 'middle';
      o.font = 'italic 700 ' + fs + 'px "Playfair Display", Georgia, serif';
      var mw = o.measureText(mobile ? 'Les Vignes' : 'Les Vignes d’Or').width;
      if(mw > w * .88){ fs = fs * w * .88 / mw; o.font = 'italic 700 ' + fs + 'px "Playfair Display", Georgia, serif'; }
      o.strokeStyle = '#000'; o.lineWidth = fs * (mobile ? .07 : .045); o.lineJoin = 'round';
      var line = function(t, x, y){ o.fillText(t, x, y); o.strokeText(t, x, y); };
      if(mobile){ line('Les Vignes', w / 2, h * .4); line('d’Or', w / 2, h * .4 + fs * 1.02); }
      else line('Les Vignes d’Or', w / 2, h * .47);
      var step = Math.max(4, Math.round(fs / (mobile ? 8.5 : 13)));
      var data = o.getImageData(0, 0, w, h).data, pts = [];
      for(var y = 0; y < h; y += step) for(var x = 0; x < w; x += step){ if(data[(y * w + x) * 4 + 3] > 140) pts.push([x + rnd(-.8, .8), y + rnd(-.8, .8)]); }
      var maxN = mobile ? 760 : 1700;
      while(pts.length > maxN) pts.splice(Math.floor(Math.random() * pts.length), 1);
      var r = step * (mobile ? .7 : .62);
      sprites = {wine: berrySprite(r, PALETTES.wine), deep: berrySprite(r, PALETTES.deep), gold: berrySprite(r, PALETTES.gold)};
      P = pts.map(function(pt){
        var a = rnd(0, Math.PI * 2), rr = rnd(.35, .9) * Math.max(w, h);
        var k = Math.random();
        return {tx: pt[0], ty: pt[1], sx: w / 2 + Math.cos(a) * rr, sy: h / 2 + Math.sin(a) * rr * .8,
          d: rnd(0, .28) + (pt[0] / w) * .14, ph: rnd(0, 6.28), s: k < .2 ? sprites.gold : k < .6 ? sprites.wine : sprites.deep, r: r};
      });
      ready = true; return true;
    }
    function draw(){
      if(!ready && !setup()) return;
      prog += (target - prog) * .12;
      var ctx = dim.ctx, w = dim.w, h = dim.h, t = performance.now() / 1000;
      ctx.clearRect(0, 0, w, h);
      for(var i = 0; i < P.length; i++){
        var q = P[i], e = easeIO(seg(prog, q.d, q.d + .42));
        var wob = (1 - e) * 10;
        var x = lerp(q.sx, q.tx, e) + Math.sin(t * 1.3 + q.ph) * wob + Math.sin(t * .8 + q.ph) * .6 * e;
        var y = lerp(q.sy, q.ty, e) + Math.cos(t * 1.1 + q.ph) * wob + Math.cos(t * .9 + q.ph) * .6 * e;
        var sc = .55 + .45 * e, sz = q.r * 2 * sc;
        ctx.globalAlpha = .35 + .65 * Math.min(1, e * 1.6 + .2);
        ctx.drawImage(q.s, x - sz / 2, y - sz / 2, sz, sz);
      }
      ctx.globalAlpha = 1;
      // reflexie aurie care trece peste nume după ce s-a format
      var sweep = seg(prog, .72, 1);
      if(sweep > 0 && sweep < 1){
        ctx.globalCompositeOperation = 'source-atop';
        var gx = lerp(-w * .3, w * 1.3, sweep), g = ctx.createLinearGradient(gx - 160, 0, gx + 160, 0);
        g.addColorStop(0, 'rgba(255,240,200,0)'); g.addColorStop(.5, 'rgba(255,240,200,.55)'); g.addColorStop(1, 'rgba(255,240,200,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'source-over';
      }
      cap.style.opacity = seg(prog, .62, .85).toFixed(2);
      cap.style.transform = 'translateY(' + ((1 - seg(prog, .62, .85)) * 24).toFixed(1) + 'px)';
      topCap.style.opacity = (1 - seg(prog, .5, .7) * .6).toFixed(2);
    }
    var go = function(){
      if(reduce){ setup(); draw(); return; }
      var running = false;
      var stop = function(){ if(running){ running = false; gsap.ticker.remove(draw); } prog = target; draw(); };
      ST.create({
        trigger: sec, start: function(){ return 'top ' + headerOffset() + 'px'; }, end: '+=160%', pin: true, anticipatePin: 1,
        onUpdate: function(s){ target = s.progress; },
        onToggle: function(s){ target = s.progress; if(s.isActive){ if(!running){ running = true; gsap.ticker.add(draw); } } else gsap.delayedCall(.5, function(){ if(!ST.getById || true) stop(); }); },
        onRefresh: function(s){ target = prog = s.isActive ? s.progress : (s.progress > .5 ? 1 : 0); if(!s.isActive) draw(); }
      });
    };
    window.addEventListener('resize', function(){ ready = false; });
    go();
    if(doc.fonts && doc.fonts.load) doc.fonts.load('italic 600 40px "Playfair Display"').then(function(){ ready = false; if(reduce) draw(); });
  }

  /* ==================================================================
     Drumul vinului — scroll orizontal (desktop) / vertical (telefon)
     ================================================================== */
  function journeyScene(){
    var sec = $('#lvJourney'); if(!sec) return;
    var track = $('.lv-journey-track', sec), steps = $$('.lv-step', sec);
    var bar = $('.lv-journey-progress .bar i', sec), num = $('.lv-jn', sec);
    // bule în cuva de fermentare
    var tank = $('.lv-tank', sec);
    if(tank){ for(var i = 0; i < 22; i++){ var b = doc.createElement('span'); b.className = 'lv-bubble'; b.style.cssText = '--x:' + rnd(8, 92).toFixed(0) + '%;--s:' + rnd(4, 14).toFixed(0) + 'px;--d:' + rnd(3, 6.5).toFixed(2) + 's;--dl:-' + rnd(0, 6).toFixed(2) + 's'; tank.appendChild(b); } }
    var reds = $$('.rp-red circle', sec);
    gsap.to($('.sw-wine', sec), {rotation: 7, y: 4, transformOrigin: '50% 0%', duration: 1.8, ease: 'sine.inOut', yoyo: true, repeat: -1});
    if(reduce){ gsap.set(reds, {opacity: 1}); return; }
    gsap.set(reds, {opacity: 0, scale: .7, transformOrigin: '50% 50%'});

    var mm = gsap.matchMedia();
    mm.add('(min-width: 901px)', function(){
      var dist = function(){ return Math.max(0, track.scrollWidth - window.innerWidth); };
      var tween = gsap.to(track, {x: function(){ return -dist(); }, ease: 'none', scrollTrigger: {
        trigger: sec, start: function(){ return 'top ' + headerOffset() + 'px'; }, end: function(){ return '+=' + dist(); }, pin: true, scrub: 1, invalidateOnRefresh: true, anticipatePin: 1,
        onUpdate: function(s){ bar.style.transform = 'scaleX(' + s.progress.toFixed(3) + ')'; var n = '0' + (1 + Math.min(3, Math.floor(s.progress * 3.999))); if(num.textContent !== n) num.textContent = n; }
      }});
      steps.forEach(function(st){
        var copy = st.querySelector('.lv-step-copy'), art = st.querySelector('.lv-step-art');
        gsap.from(copy.children, {opacity: 0, y: 50, stagger: .08, ease: 'power3.out', scrollTrigger: {trigger: st, containerAnimation: tween, start: 'left 75%', end: 'left 25%', scrub: true}});
        gsap.fromTo(art, {x: 120, rotation: 4}, {x: -60, rotation: -2, ease: 'none', scrollTrigger: {trigger: st, containerAnimation: tween, start: 'left right', end: 'right left', scrub: true}});
        gsap.fromTo(st.querySelector('.lv-step-num'), {x: 80}, {x: -80, ease: 'none', scrollTrigger: {trigger: st, containerAnimation: tween, start: 'left right', end: 'right left', scrub: true}});
      });
      gsap.to(reds, {opacity: 1, scale: 1, stagger: {each: .02, from: 'random'}, ease: 'none', scrollTrigger: {trigger: steps[0], containerAnimation: tween, start: 'left 60%', end: 'right 40%', scrub: true}});
      var barrelImg = $('.lv-barrel img', sec);
      if(barrelImg) gsap.fromTo(barrelImg, {scale: 1.35}, {scale: 1.05, ease: 'none', scrollTrigger: {trigger: steps[2], containerAnimation: tween, start: 'left right', end: 'right left', scrub: true}});
    });
    mm.add('(max-width: 900px)', function(){
      steps.forEach(function(st){
        gsap.from(st.querySelector('.lv-step-art'), {opacity: 0, scale: .85, y: 40, duration: 1, ease: 'power3.out', scrollTrigger: {trigger: st, start: 'top 80%'}});
        gsap.from(st.querySelector('.lv-step-copy').children, {opacity: 0, y: 30, duration: .8, stagger: .08, ease: 'power3.out', scrollTrigger: {trigger: st, start: 'top 70%'}});
      });
      gsap.to(reds, {opacity: 1, scale: 1, stagger: {each: .02, from: 'random'}, ease: 'none', scrollTrigger: {trigger: steps[0], start: 'top 70%', end: 'bottom 40%', scrub: true}});
    });
  }

  /* ==================================================================
     3B. COȘUL CU STRUGURI — fizică: gravitație, ricoșeuri, coliziuni
     ================================================================== */
  function harvestScene(){
    var sec = $('#lvHarvest'); if(!sec) return;
    var basket = $('.lv-basket', sec), cv = $('canvas', sec), pile = $$('.bk-pile circle', sec), big = $('.lv-harvest-copy .big', sec), copyP = $('.lv-harvest-copy p:not(.big)', sec);
    gsap.set(basket, {transformOrigin: '88% 96%'});
    if(reduce){ gsap.set(basket, {opacity: 1}); return; }
    var B = [], leaves = [], dim = null, running = false, playing = false, alpha = 1;
    var sprites = [berrySprite(11, PALETTES.wine), berrySprite(11, PALETTES.deep), berrySprite(9, PALETTES.wine), berrySprite(10, PALETTES.green)];
    function spawn(){
      dim = fitCanvas(cv); if(!dim) return;
      var sr = sec.getBoundingClientRect(), br = basket.getBoundingClientRect();
      var px = br.left - sr.left + br.width * .62, py = br.top - sr.top + br.height * .2;
      var n = dim.w < 700 ? 46 : 80; alpha = 1;
      for(var i = 0; i < n; i++){
        var k = Math.random(), s = k < .45 ? sprites[0] : k < .8 ? sprites[1] : k < .93 ? sprites[2] : sprites[3];
        var r = s === sprites[2] ? 9 : s === sprites[3] ? 10 : 11;
        B.push({x: px + rnd(-30, 40), y: py + rnd(-20, 30), vx: rnd(220, 720), vy: rnd(-420, -60), r: r * (dim.w < 700 ? .8 : 1), s: s, rot: 0});
      }
      for(var j = 0; j < 5; j++) leaves.push({x: px + rnd(-10, 30), y: py, vx: rnd(80, 300), vy: rnd(-260, -120), a: rnd(0, 6.28), va: rnd(-4, 4), s: rnd(10, 16)});
      gsap.to(pile, {opacity: 0, duration: .3});
    }
    function step(){
      if(!dim) return;
      var ctx = dim.ctx, w = dim.w, h = dim.h, floor = h * .79, dt = 1 / 60, i, j;
      for(i = 0; i < B.length; i++){
        var b = B[i]; b.vy += 1700 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.vx * dt / b.r;
        if(b.y + b.r > floor){ b.y = floor - b.r; b.vy *= -.42; b.vx *= .9; if(Math.abs(b.vy) < 30) b.vy = 0; }
        if(b.x + b.r > w){ b.x = w - b.r; b.vx *= -.5; } else if(b.x - b.r < 0){ b.x = b.r; b.vx *= -.5; }
      }
      for(i = 0; i < B.length; i++) for(j = i + 1; j < B.length; j++){
        var a = B[i], c = B[j], dx = c.x - a.x, dy = c.y - a.y, md = a.r + c.r, d2 = dx*dx + dy*dy;
        if(d2 < md * md && d2 > .01){
          var d = Math.sqrt(d2), nx = dx / d, ny = dy / d, ov = (md - d) / 2;
          a.x -= nx * ov; a.y -= ny * ov; c.x += nx * ov; c.y += ny * ov;
          var rv = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny;
          if(rv < 0){ var imp = -rv * .7; a.vx -= imp * nx; a.vy -= imp * ny; c.vx += imp * nx; c.vy += imp * ny; }
        }
      }
      ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = alpha;
      for(i = 0; i < B.length; i++){
        var q = B[i];
        ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(q.x, floor + 2, q.r * .9 * (1 - Math.min(1, (floor - q.y) / 300) * .6), q.r * .25, 0, 0, 6.283); ctx.fill();
        ctx.drawImage(q.s, q.x - q.r - 2 / DPR, q.y - q.r - 2 / DPR, q.r * 2 + 4 / DPR, q.r * 2 + 4 / DPR);
      }
      for(i = 0; i < leaves.length; i++){
        var l = leaves[i]; l.vy += 300 * dt; l.vx *= .985; l.vy *= .97; l.x += l.vx * dt + Math.sin(l.a) * .8; l.y = Math.min(floor - 4, l.y + l.vy * dt); l.a += l.va * dt;
        ctx.save(); ctx.translate(l.x, l.y); ctx.rotate(l.a); ctx.fillStyle = '#5E7D3F'; ctx.beginPath(); ctx.ellipse(0, 0, l.s, l.s * .55, 0, 0, 6.283); ctx.fill();
        ctx.strokeStyle = 'rgba(243,223,162,.5)'; ctx.lineWidth = .8; ctx.beginPath(); ctx.moveTo(-l.s, 0); ctx.lineTo(l.s, 0); ctx.stroke(); ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
    function startLoop(){ if(!running){ running = true; gsap.ticker.add(step); } }
    function stopLoop(){ if(running){ running = false; gsap.ticker.remove(step); } if(dim) dim.ctx.clearRect(0, 0, dim.w, dim.h); B = []; leaves = []; }
    function play(){
      if(playing) return; playing = true; stopLoop();
      gsap.set(pile, {opacity: 1});
      var fade = {a: 1};
      gsap.timeline({onComplete: function(){ playing = false; }})
        .fromTo(basket, {xPercent: -160, rotation: -8, opacity: 0}, {xPercent: 0, rotation: 0, opacity: 1, duration: 1, ease: 'power3.out'})
        .fromTo(big, {opacity: 0, scale: .9, letterSpacing: '.1em'}, {opacity: 1, scale: 1, letterSpacing: '-.01em', duration: 1.2, ease: 'power3.out'}, 0)
        .from(copyP, {opacity: 0, y: 20, duration: .8}, .4)
        .to(basket, {rotation: 64, duration: .75, ease: 'power2.in'}, '+=.1')
        .call(function(){ spawn(); startLoop(); }, null, '-=.28')
        .to(basket, {rotation: 58, duration: .5, ease: 'sine.inOut'})
        .to(fade, {a: 0, duration: .9, delay: 2.4, ease: 'power1.in', onUpdate: function(){ alpha = fade.a; }})
        .to(basket, {rotation: 0, opacity: 0, xPercent: -40, duration: .8, ease: 'power2.inOut'}, '<')
        .call(stopLoop);
    }
    ST.create({trigger: sec, start: 'top 55%', end: 'bottom top', onEnter: play, onEnterBack: function(){}, onLeaveBack: function(){ playing = false; gsap.killTweensOf([basket, big, copyP]); gsap.set(basket, {opacity: 0}); stopLoop(); }});
    window.addEventListener('resize', function(){ dim = null; });
  }

  /* ==================================================================
     Citatul care se umple cu vin, de jos în sus
     ================================================================== */
  function fillText(scope){
    $$('.lv-fill-text', scope).forEach(function(el){
      if(reduce){ el.style.setProperty('--fill', '100%'); return; }
      var o = {f: 0};
      gsap.to(o, {f: 100, ease: 'none', onUpdate: function(){ el.style.setProperty('--fill', o.f.toFixed(1) + '%'); },
        scrollTrigger: {trigger: el, start: 'top 85%', end: 'bottom 45%', scrub: .6}});
    });
  }

  /* ==================================================================
     6. REVEAL-URI LA SCROLL — fiecare tip de conținut are mișcarea lui
     ================================================================== */
  var SKIP = '#lvHero, .lv-collection, .lv-journey, .lv-pour, .lv-grapelogo, .lv-harvest, .cart-overlay';
  function notSkipped(el){ return !el.closest(SKIP); }
  function batch(scope, sel, from, opts){
    var els = $$(sel, scope).filter(function(el){ return notSkipped(el) && !el.matches(IMGBOX); });
    if(!els.length) return;
    opts = opts || {};
    gsap.set(els, from);
    ST.batch(els, {start: opts.start || 'top 90%', once: true, onEnter: function(b){
      var to = {opacity: 1, x: 0, y: 0, scale: 1, rotation: 0, rotationX: 0, rotationY: 0, filter: 'blur(0px)', clipPath: from.clipPath ? 'inset(0% 0% 0% 0%)' : undefined, duration: opts.d || .9, ease: opts.ease || 'power3.out', stagger: opts.stagger == null ? .08 : opts.stagger, overwrite: true};
      if(!from.clipPath) delete to.clipPath;
      if(from.filter === undefined) delete to.filter;
      gsap.to(b, to);
    }});
  }
  var IMGBOX = '.lv-ph, .pm-strip figure, #tab-acasa .grid-4 > .card, #tab-certificate .card, #tab-organigrama .card, .spot-wrap';
  function reveals(scope){
    if(!scope || reduce) return;
    // titluri de secțiune: linia aurie + titlu dezvăluit printr-o mască
    $$('.section-head', scope).filter(notSkipped).forEach(function(head){
      var eb = head.querySelector('.eyebrow'), h = head.querySelector('h1,h2'), rest = $$('p', head);
      var tl = gsap.timeline({scrollTrigger: {trigger: head, start: 'top 88%', once: true}});
      if(eb) tl.from(eb, {opacity: 0, x: -24, duration: .7, ease: 'power3.out'}, 0);
      if(h) tl.from(h, {clipPath: 'inset(0 0 100% 0)', y: 30, duration: 1, ease: 'expo.out'}, .08);
      if(rest.length) tl.from(rest, {opacity: 0, y: 18, filter: 'blur(4px)', duration: .8, stagger: .08, ease: 'power3.out'}, .25);
    });
    // carduri: se ridică în perspectivă
    batch(scope, '.grid > .card, .grid > .pm-card, .grid > .loc-card, .grid > .wine-card, .social-grid > .card', {opacity: 0, y: 60, rotationX: -14, transformPerspective: 900, transformOrigin: '50% 100%'}, {stagger: .1});
    // rânduri din liste de prețuri: alunecă din stânga, punctele se „trasează”
    batch(scope, '.pm-row', {opacity: 0, x: -30}, {stagger: .045, d: .7});
    batch(scope, '.pm-row .pm-d', {scaleX: 0, transformOrigin: 'left center'}, {stagger: .045, d: 1, ease: 'power2.inOut'});
    // echipa: portretele apar ca medalioane
    batch(scope, '.tm-card', {opacity: 0, scale: .82, y: 30}, {stagger: .06, ease: 'back.out(1.5)'});
    batch(scope, '.dept-label', {opacity: 0, x: -40}, {d: .8});
    // date de identificare / tabele
    batch(scope, '.info-row .k, .info-row .v', {opacity: 0, y: 12}, {stagger: .025, d: .6});
    batch(scope, '.simple-table tbody tr', {opacity: 0, x: 30}, {stagger: .06});
    batch(scope, '.tag', {opacity: 0, scale: .6}, {stagger: .05, ease: 'back.out(2)'});
    batch(scope, '.accordion-item', {opacity: 0, x: 40}, {stagger: .08});
    batch(scope, '.check-list li', {opacity: 0, x: -20}, {stagger: .06});
    batch(scope, '.two-col > *', {opacity: 0, y: 40, filter: 'blur(6px)'}, {stagger: .15, d: 1.1});
    batch(scope, '.feature-wine, .story-card, .lv-form, .map-wrap, .table-wrap, .pm-table', {opacity: 0, y: 50, scale: .97}, {d: 1.1});
    batch(scope, '.stat-card, .hero-stat', {opacity: 0, y: 24}, {stagger: .08});
    // imagini: mască + zoom invers
    $$(IMGBOX, scope).filter(notSkipped).forEach(function(box, i){
      var img = box.querySelector('img, video');
      var tl = gsap.timeline({scrollTrigger: {trigger: box, start: 'top 88%', once: true}});
      tl.fromTo(box, {clipPath: 'inset(100% 0% 0% 0%)'}, {clipPath: 'inset(0% 0% 0% 0%)', duration: 1.2, ease: 'expo.inOut', delay: (i % 4) * .08});
      if(img) tl.fromTo(img, {scale: 1.35}, {scale: 1, duration: 1.6, ease: 'expo.out', clearProps: 'transform'}, '<.1');
    });
    // vițe decorative: se desenează la scroll
    $$('.vine-divider .vine-path', scope).forEach(function(p){
      prepStroke(p);
      gsap.to(p, {strokeDashoffset: 0, ease: 'none', scrollTrigger: {trigger: p.closest('.vine-divider'), start: 'top 90%', end: 'bottom 50%', scrub: .6}});
    });
    // medalioane
    $$('.medallion', scope).filter(notSkipped).forEach(function(m){
      gsap.from(m, {rotation: -90, scale: .5, opacity: 0, duration: 1.4, ease: 'expo.out', scrollTrigger: {trigger: m, start: 'top 88%', once: true}});
    });
    tilt(scope);
    fillText(scope);
  }

  /* ---------- carduri cu înclinare 3D + reflexie aurie ---------- */
  function tilt(scope){
    if(!finePointer || reduce) return;
    $$('#tab-acasa .grid-4 > .card, .pm-card, .qr-card, .feature-wine, #tab-certificate .card, .loc-card, .story-card', scope).forEach(function(card){
      if(card.classList.contains('lv-tilt')) return;
      card.classList.add('lv-tilt');
      if(getComputedStyle(card).position === 'static') card.style.position = 'relative';
      var glare = doc.createElement('span'); glare.className = 'lv-glare'; card.appendChild(glare);
      var max = card.offsetWidth > 500 ? 3 : 7;
      card.addEventListener('pointermove', function(e){
        var r = card.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        card.style.transform = 'perspective(900px) rotateX(' + ((.5 - y) * max).toFixed(2) + 'deg) rotateY(' + ((x - .5) * max).toFixed(2) + 'deg) translateZ(0)';
        card.style.setProperty('--gx', (x * 100).toFixed(1) + '%'); card.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
      });
      card.addEventListener('pointerleave', function(){ card.style.transform = ''; });
    });
  }

  /* ==================================================================
     7. CURSOR PERSONALIZAT + BUTOANE MAGNETICE
     ================================================================== */
  function cursor(){
    if(!finePointer || reduce) return;
    var ring = $('.lv-cursor'), dot = $('.lv-cursor-dot'); if(!ring || !dot) return;
    root.classList.add('lv-has-cursor');
    var rx = gsap.quickTo(ring, 'x', {duration: .45, ease: 'power3'}), ry = gsap.quickTo(ring, 'y', {duration: .45, ease: 'power3'});
    var dx = gsap.quickTo(dot, 'x', {duration: .1, ease: 'power3'}), dy = gsap.quickTo(dot, 'y', {duration: .1, ease: 'power3'});
    var shown = false;
    window.addEventListener('pointermove', function(e){
      if(e.pointerType && e.pointerType !== 'mouse') return;
      if(!shown){ shown = true; ring.classList.remove('is-hidden'); dot.classList.remove('is-hidden'); gsap.set([ring, dot], {x: e.clientX, y: e.clientY}); }
      rx(e.clientX); ry(e.clientY); dx(e.clientX); dy(e.clientY);
    }, {passive: true});
    doc.addEventListener('pointerleave', function(){ shown = false; ring.classList.add('is-hidden'); dot.classList.add('is-hidden'); });
    doc.addEventListener('pointerover', function(e){
      var t = e.target;
      var view = t.closest && t.closest('.lv-ph, .lightbox-trigger, .tm-card, #tab-acasa .grid-4 > .card');
      var link = !view && t.closest && t.closest('a, button, [role="button"], label, select, summary, .map-pin');
      ring.classList.toggle('is-view', !!view);
      ring.classList.toggle('is-link', !!link);
    });
    doc.addEventListener('pointerdown', function(){ gsap.to(ring, {scale: .8, duration: .15}); });
    doc.addEventListener('pointerup', function(){ gsap.to(ring, {scale: 1, duration: .4, ease: 'back.out(3)'}); });
  }
  function magnetic(){
    if(!finePointer || reduce) return;
    var active = null;
    doc.addEventListener('pointermove', function(e){
      var el = e.target.closest && e.target.closest('.btn, .hero-scroll, .cart-fab, .fab-contact, .lv-col-tabs button');
      if(active && active !== el){ gsap.to(active, {x: 0, y: 0, duration: .8, ease: 'elastic.out(1,.4)'}); active = null; }
      if(!el || el.closest('.cart-overlay') || el.closest('.lv-intro')) return;
      active = el;
      var r = el.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
      var k = el.classList.contains('btn') ? .28 : .35;
      gsap.to(el, {x: (mx - r.width / 2) * k, y: (my - r.height / 2) * k, duration: .4, ease: 'power3.out'});
      if(el.classList.contains('btn')){
        if(!el.querySelector('.lv-btn-shine')){ var s = doc.createElement('span'); s.className = 'lv-btn-shine'; s.setAttribute('aria-hidden', 'true'); el.appendChild(s); if(getComputedStyle(el).position === 'static') el.style.position = 'relative'; el.style.overflow = 'hidden'; }
        el.style.setProperty('--mx', mx + 'px'); el.style.setProperty('--my', my + 'px');
      }
    }, {passive: true});
  }

  /* ==================================================================
     4. TRANZIȚII ÎNTRE PAGINI — val de vin, logo, boabe care traversează
     ================================================================== */
  var trans = $('#lvTrans');
  function wavePath(topY, botY, ampT, ampB, ph){
    var d = '', x, y;
    for(x = 0; x <= 100; x += 4){ y = topY + Math.sin(x * .13 + ph) * ampT + Math.sin(x * .07 - ph * 1.3) * ampT * .5; d += (x ? ' L' : 'M') + x + ',' + y.toFixed(2); }
    for(x = 100; x >= 0; x -= 4){ y = botY + Math.sin(x * .11 - ph) * ampB; d += ' L' + x + ',' + y.toFixed(2); }
    return d + ' Z';
  }
  window.LVDO_transition = function(tab, done){
    if(reduce || !trans){ done(); return; }
    var w1 = $('.w1', trans), w2 = $('.w2', trans), w3 = $('.w3', trans), logo = $('.lv-trans-logo', trans);
    var st = {c: 0, r: 0}, ph = rnd(0, 6);
    trans.classList.add('on');
    var drawC = function(){
      var y = lerp(104, -14, st.c), a = 5 * Math.sin(Math.PI * Math.min(1, st.c * 1.15));
      w3.setAttribute('d', wavePath(y - 3.2, 110, a, 0, ph));
      w1.setAttribute('d', wavePath(y - 1.6, 110, a, 0, ph + .6));
      w2.setAttribute('d', wavePath(y + 1.2, 110, a * .9, 0, ph + 1.2));
      ph += .05;
    };
    var drawR = function(){
      var y = lerp(110, -14, st.r), a = 5 * Math.sin(Math.PI * st.r);
      w3.setAttribute('d', wavePath(-20, y + 2.4, 0, a, ph));
      w1.setAttribute('d', wavePath(-20, y + 1.2, 0, a, ph + .6));
      w2.setAttribute('d', wavePath(-20, y - 1.2, 0, a * .9, ph + 1.2));
      ph += .05;
    };
    // boabe care traversează ecranul
    var grapes = [];
    for(var i = 0; i < 11; i++){
      var g = doc.createElement('span'); g.className = 'lv-trans-grape' + (i % 4 === 0 ? ' gold' : '');
      var s = rnd(16, 40); g.style.width = g.style.height = s + 'px';
      g.style.left = '-60px'; g.style.top = rnd(25, 85) + 'vh';
      trans.appendChild(g); grapes.push(g);
    }
    var newPanel = doc.getElementById('tab-' + tab);
    gsap.timeline({onComplete: function(){ trans.classList.remove('on'); grapes.forEach(function(g){ g.remove(); }); [w1, w2, w3].forEach(function(p){ p.setAttribute('d', ''); }); }})
      .to(st, {c: 1, duration: .62, ease: 'power2.in', onUpdate: drawC})
      .to(grapes, {x: function(){ return window.innerWidth + 120; }, y: function(){ return rnd(-180, 80); }, rotation: function(){ return rnd(180, 540); }, duration: function(){ return rnd(.8, 1.1); }, ease: 'power1.inOut', stagger: .03}, 0)
      .fromTo(logo, {opacity: 0, scale: .8, filter: 'blur(10px)'}, {opacity: 1, scale: 1, filter: 'blur(0px)', duration: .45, ease: 'power3.out'}, .32)
      .call(function(){
        done();
        if(newPanel){ newPanel.classList.remove('lv-entering'); void newPanel.offsetWidth; newPanel.classList.add('lv-entering'); setTimeout(function(){ newPanel.classList.remove('lv-entering'); }, 1000); }
      })
      .to({}, {duration: .12})
      .to(logo, {opacity: 0, scale: 1.12, filter: 'blur(8px)', duration: .4, ease: 'power2.in'})
      .to(st, {r: 1, duration: .7, ease: 'power3.inOut', onUpdate: drawR}, '<.05');
  };
  window.LVDO_afterSwap = function(tab){
    if(lenis) lenis.scrollTo(0, {immediate: true, force: true});
    activatePanel(tab);
  };

  /* ==================================================================
     5. COLECȚIA — sticle prezentate ca produse de lux
     ================================================================== */
  var COLLECTION = {
    alb: {theme: {bg1: '#2B2412', bg2: '#0E0A05', glow: 'rgba(228,201,131,.42)'}, bottle: {glass: 'clear', liquid: ['#F6E7A8', '#D9BE62'], foil: ['#6E4D1C', '#E8CC85', '#F7E7B5', '#8A6326'], shape: 'bdx'},
      items: [
        {key: 'Vin alb sec', short: {ro: 'Alb sec', en: 'Dry white'}, name: {ro: 'Vin alb sec', en: 'Dry white wine'}, sub: {ro: 'Prospețime și eleganță în fiecare pahar', en: 'Freshness and elegance in every glass'},
          notes: {ro: ['Vin alb sec, proaspăt și echilibrat', 'Note de fructe albe și citrice', 'Se servește bine răcit, la 8–10 °C'], en: ['A fresh, balanced dry white wine', 'Notes of white fruit and citrus', 'Best served well chilled, at 8–10 °C']}, glass: 12, bottle: 48},
        {key: 'Vin alb demisec', short: {ro: 'Alb demisec', en: 'Off-dry white'}, name: {ro: 'Vin alb demisec', en: 'Off-dry white wine'}, sub: {ro: 'Rotund și fructat', en: 'Round and fruity'},
          notes: {ro: ['Echilibru între prospețime și dulceața fructului', 'Note de piersică și flori albe', 'Se servește la 8–10 °C'], en: ['A balance of freshness and fruit sweetness', 'Notes of peach and white flowers', 'Served at 8–10 °C']}, glass: 11, bottle: 45},
        {key: 'Vin alb demidulce', short: {ro: 'Alb demidulce / dulce', en: 'Medium-sweet / sweet white'}, name: {ro: 'Vin alb demidulce / dulce', en: 'Medium-sweet / sweet white wine'}, sub: {ro: 'Dulceața strugurilor copți', en: 'The sweetness of ripe grapes'},
          notes: {ro: ['Gust dulce, catifelat', 'Note de fructe coapte și miere', 'Potrivit la deserturi'], en: ['Sweet, velvety taste', 'Notes of ripe fruit and honey', 'A good match for desserts']}, glass: 13, bottle: 52}
      ]},
    roze: {theme: {bg1: '#3A1220', bg2: '#12040A', glow: 'rgba(232,136,160,.42)'}, bottle: {glass: 'clear', liquid: ['#F7B3C2', '#E07A93'], foil: ['#5C1029', '#D9748F', '#F3C4D0', '#7C1B39'], shape: 'bdx'},
      items: [
        {key: 'Vin roze sec', short: {ro: 'Roze sec', en: 'Dry rosé'}, name: {ro: 'Vin roze sec', en: 'Dry rosé wine'}, sub: {ro: 'Din Merlot, prin macerare scurtă', en: 'From Merlot, through short maceration'},
          notes: {ro: ['Culoare roz delicată, prospețime vie', 'Note de căpșuni și zmeură', 'Se servește la 8–10 °C'], en: ['Delicate pink colour, lively freshness', 'Notes of strawberry and raspberry', 'Served at 8–10 °C']}, glass: 12, bottle: 48},
        {key: 'Vin roze demisec', short: {ro: 'Roze demisec', en: 'Off-dry rosé'}, name: {ro: 'Vin roze demisec', en: 'Off-dry rosé wine'}, sub: {ro: 'Din Merlot, prin macerare scurtă', en: 'From Merlot, through short maceration'},
          notes: {ro: ['Fructuozitate generoasă', 'Note de fructe roșii de vară', 'Perfect pentru serile de vară'], en: ['Generous fruitiness', 'Notes of red summer fruit', 'Perfect for summer evenings']}, glass: 11, bottle: 45}
      ]},
    rosu: {theme: {bg1: '#2E0612', bg2: '#0C0205', glow: 'rgba(163,38,78,.5)'}, bottle: {glass: 'dark', liquid: ['#7A0F2E', '#3A0414'], foil: ['#3A0512', '#9E2447', '#C9416A', '#3A0512'], shape: 'bdx'},
      items: [
        {key: 'Vin roșu sec', short: {ro: 'Roșu sec', en: 'Dry red'}, name: {ro: 'Vin roșu sec', en: 'Dry red wine'}, sub: {ro: 'Merlot și Cabernet Sauvignon', en: 'Merlot and Cabernet Sauvignon'},
          notes: {ro: ['Corpolent, cu tanini fini', 'Note de fructe negre și condimente', 'Se servește la 16–18 °C'], en: ['Full-bodied, with fine tannins', 'Notes of black fruit and spice', 'Served at 16–18 °C']}, glass: 14, bottle: 59},
        {key: 'Vin roșu demisec', short: {ro: 'Roșu demisec', en: 'Off-dry red'}, name: {ro: 'Vin roșu demisec', en: 'Off-dry red wine'}, sub: {ro: 'Fructat și catifelat', en: 'Fruity and velvety'},
          notes: {ro: ['Echilibru între fruct și structură', 'Note de cireșe și prune', 'Se servește la 15–17 °C'], en: ['A balance of fruit and structure', 'Notes of cherry and plum', 'Served at 15–17 °C']}, glass: 13, bottle: 54},
        {key: 'Vin roșu dulce', short: {ro: 'Roșu dulce', en: 'Sweet red'}, name: {ro: 'Vin roșu dulce', en: 'Sweet red wine'}, sub: {ro: 'Dulce și generos', en: 'Sweet and generous'},
          notes: {ro: ['Gust dulce, plin', 'Note de fructe de pădure coapte', 'Potrivit la deserturi și brânzeturi'], en: ['Sweet, full taste', 'Notes of ripe forest fruit', 'A good match for desserts and cheese']}, glass: 13, bottle: 56},
        {key: 'Cules T', short: {ro: 'Cules Târziu', en: 'Cules Târziu'}, small: true, star: true, name: {ro: 'Cules Târziu – Merlot', en: 'Cules Târziu – Merlot'}, sub: {ro: 'Vin roșu dulce, din struguri stafidiți pe butuc', en: 'Sweet red wine from grapes left to shrivel on the vine'},
          notes: {ro: ['Arome: cireșe negre, prune coapte, afine, stafide și o notă de ciocolată', 'Servire: 14–16 °C', 'Se potrivește cu ciocolată neagră, brânzeturi maturate și deserturi cu fructe roșii'], en: ['Aromas: black cherries, ripe plums, blueberries, raisins and a hint of chocolate', 'Serving: 14–16 °C', 'Pairs with dark chocolate, aged cheeses and red-fruit desserts']}, glass: 22, bottle: 90}
      ]},
    spumant: {theme: {bg1: '#2A2214', bg2: '#0D0905', glow: 'rgba(243,223,162,.42)'}, bottle: {glass: 'sparkling', liquid: ['#F8EBB8', '#E2C66E'], foil: ['#6E4D1C', '#E8CC85', '#FFF2C4', '#8A6326'], shape: 'spk'},
      items: [
        {key: 'Vin spumant alb', short: {ro: 'Spumant alb', en: 'White sparkling'}, name: {ro: 'Spumant alb – Chardonnay', en: 'White sparkling – Chardonnay'}, sub: {ro: 'Din Chardonnay', en: 'Made from Chardonnay'},
          notes: {ro: ['Perlaj fin și persistent', 'Note de măr verde și brioșă', 'Se servește la 6–8 °C'], en: ['Fine, persistent bubbles', 'Notes of green apple and brioche', 'Served at 6–8 °C']}, glass: 16, bottle: 70},
        {key: 'Vin spumant roze', short: {ro: 'Spumant roze', en: 'Rosé sparkling'}, name: {ro: 'Spumant roze – Merlot', en: 'Rosé sparkling – Merlot'}, sub: {ro: 'Din Merlot', en: 'Made from Merlot'}, liquid: ['#F7C1CC', '#E08A9E'],
          notes: {ro: ['Perlaj delicat, culoare roz pal', 'Note de fructe roșii proaspete', 'Pentru momentele care merită sărbătorite'], en: ['Delicate bubbles, pale pink colour', 'Notes of fresh red fruit', 'For the moments worth celebrating']}, glass: 17, bottle: 75}
      ]}
  };
  var bottleUid = 0;
  function bottleSVG(cat, item){
    var b = COLLECTION[cat].bottle, id = 'cb' + (++bottleUid), liq = item.liquid || b.liquid, f = b.foil;
    var body = b.shape === 'spk'
      ? 'M50,580 C42,580 38,572 38,562 L38,300 C38,232 82,204 86,144 L86,42 L114,42 L114,144 C118,204 162,232 162,300 L162,562 C162,572 158,580 150,580 Z'
      : 'M58,580 C50,580 46,574 46,566 L46,250 C46,200 84,188 86,150 L86,42 L114,42 L114,150 C116,188 154,200 154,250 L154,566 C154,574 150,580 142,580 Z';
    var clear = b.glass !== 'dark';
    var glassG = clear
      ? '<linearGradient id="' + id + 'g" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".2" stop-color="#fff" stop-opacity=".05"/><stop offset=".55" stop-color="#fff" stop-opacity=".02"/><stop offset=".85" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#fff" stop-opacity=".04"/></linearGradient>'
      : '<linearGradient id="' + id + 'g" x1="0" x2="1"><stop offset="0" stop-color="#040805"/><stop offset=".28" stop-color="#1B3021"/><stop offset=".42" stop-color="#3D6046"/><stop offset=".55" stop-color="#16281B"/><stop offset=".86" stop-color="#0D1A11"/><stop offset="1" stop-color="#030604"/></linearGradient>';
    var tr = item.small ? ' transform="translate(15,87) scale(.85)"' : '';
    var name = item.short[lang()];
    return '<svg viewBox="0 0 200 600" xmlns="http://www.w3.org/2000/svg"><defs>' + glassG +
      '<linearGradient id="' + id + 'l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + liq[0] + '"/><stop offset="1" stop-color="' + liq[1] + '"/></linearGradient>' +
      '<linearGradient id="' + id + 'f" x1="0" x2="1"><stop offset="0" stop-color="' + f[0] + '"/><stop offset=".45" stop-color="' + f[1] + '"/><stop offset=".6" stop-color="' + f[2] + '"/><stop offset="1" stop-color="' + f[3] + '"/></linearGradient>' +
      '<linearGradient id="' + id + 's" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".38"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>' +
      '<clipPath id="' + id + 'c"><path d="' + body + '"/></clipPath></defs><g' + tr + '>' +
      '<ellipse cx="100" cy="584" rx="62" ry="8" fill="rgba(0,0,0,.45)"/>' +
      (clear ? '<g clip-path="url(#' + id + 'c)"><rect x="30" y="' + (b.shape === 'spk' ? 236 : 214) + '" width="140" height="380" fill="url(#' + id + 'l)" opacity=".92"/><rect x="30" y="' + (b.shape === 'spk' ? 236 : 214) + '" width="140" height="4" fill="#fff" opacity=".35"/></g>' : '') +
      '<path d="' + body + '" fill="url(#' + id + 'g)" stroke="rgba(255,255,255,' + (clear ? .45 : .14) + ')" stroke-width="1.2"/>' +
      '<rect x="83" y="28" width="34" height="' + (b.shape === 'spk' ? 120 : 104) + '" rx="4" fill="url(#' + id + 'f)"/>' +
      '<rect x="81" y="24" width="38" height="12" rx="5" fill="url(#' + id + 'f)"/>' +
      (b.shape === 'spk' ? '<path d="M84,70 L116,70 M84,100 L116,100 M90,36 L86,140 M110,36 L114,140" stroke="rgba(255,250,220,.6)" stroke-width="1.2"/>' : '<rect x="83" y="122" width="34" height="3" fill="#F3DFA2" opacity=".9"/>') +
      '<rect x="56" y="330" width="88" height="152" rx="4" fill="#F5ECD6"/>' +
      '<rect x="60" y="334" width="80" height="144" rx="3" fill="none" stroke="#B9893F" stroke-width=".9"/>' +
      '<image href="img/logo.webp" x="70" y="342" width="60" height="60"/>' +
      '<text x="100" y="420" text-anchor="middle" font-family="Playfair Display, serif" font-size="8.6" font-weight="700" fill="#5C1029" letter-spacing=".6">LES VIGNES D’OR</text>' +
      '<text x="100" y="438" text-anchor="middle" font-family="Cormorant Garamond, serif" font-size="9.5" font-style="italic" font-weight="600" fill="#7C1B39">' + name + '</text>' +
      '<text x="100" y="456" text-anchor="middle" font-family="Cormorant Garamond, serif" font-size="7" fill="#9C7530" letter-spacing="1.2">TOHANI · 2026</text>' +
      '<rect x="56" y="' + (b.shape === 'spk' ? 300 : 258) + '" width="9" height="' + (b.shape === 'spk' ? 260 : 300) + '" rx="4.5" fill="#fff" opacity=".2"/>' +
      '<g clip-path="url(#' + id + 'c)"><rect class="cb-sheen" x="20" y="0" width="70" height="600" fill="url(#' + id + 's)" transform="skewX(-12)"/></g>' +
      '</g></svg>';
  }
  function collection(){
    var box = $('#lvCollection'); if(!box) return;
    var tabs = $$('.lv-col-tabs button', box), nameEl = $('.lv-col-name', box), subEl = $('.lv-col-sub', box), notesEl = $('.lv-col-notes', box);
    var pricesEl = $('.lv-col-prices', box), picksEl = $('.lv-col-picks', box), stage = $('.lv-col-stage', box), holder = $('.lv-col-bottle', box);
    var addBtn = $('.lv-col-add', box), allBtn = $('.lv-col-all', box);
    var cat = 'rosu', idx = 3;

    function money(n){ return n + (lang() === 'en' ? ' RON' : ' LEI'); }
    function renderText(animate){
      var C = COLLECTION[cat], it = C.items[idx], L = lang();
      tabs.forEach(function(t){ t.setAttribute('aria-selected', t.getAttribute('data-cat') === cat ? 'true' : 'false'); });
      nameEl.innerHTML = ''; var sp = doc.createElement('span'); sp.textContent = it.name[L]; nameEl.appendChild(sp);
      subEl.textContent = it.sub[L];
      notesEl.innerHTML = ''; it.notes[L].forEach(function(n){ var li = doc.createElement('li'); li.textContent = n; notesEl.appendChild(li); });
      var vol = it.small ? (L === 'en' ? '0.5 l' : '0,5 l') : (L === 'en' ? '0.75 l' : '0,75 l');
      pricesEl.innerHTML = '';
      [[L === 'en' ? 'Glass · 100 ml' : 'Pahar · 100 ml', it.glass], [(L === 'en' ? 'Bottle · ' : 'Sticlă · ') + vol, it.bottle]].forEach(function(p){
        var d = doc.createElement('div'), s = doc.createElement('small'), b = doc.createElement('b'); s.textContent = p[0]; b.textContent = money(p[1]); d.appendChild(s); d.appendChild(b); pricesEl.appendChild(d);
      });
      picksEl.innerHTML = '';
      C.items.forEach(function(x, i){
        var b = doc.createElement('button'); b.type = 'button'; b.textContent = (x.star ? '★ ' : '') + x.short[L]; b.setAttribute('aria-pressed', i === idx ? 'true' : 'false');
        b.addEventListener('click', function(){ if(i !== idx) select(cat, i); }); picksEl.appendChild(b);
      });
      if(animate && !reduce){
        gsap.from(sp, {yPercent: 110, duration: .9, ease: 'expo.out'});
        gsap.from(subEl, {opacity: 0, x: -16, duration: .7, ease: 'power3.out', delay: .1});
        gsap.from(notesEl.children, {opacity: 0, x: -18, duration: .6, ease: 'power3.out', stagger: .1, delay: .2});
        gsap.from(pricesEl.children, {opacity: 0, y: 14, duration: .6, ease: 'power3.out', stagger: .08, delay: .35});
      }
    }
    function renderBottle(animate){
      var html = bottleSVG(cat, COLLECTION[cat].items[idx]);
      if(!animate || reduce){ holder.innerHTML = html; return; }
      gsap.to(holder, {rotationY: -80, opacity: 0, filter: 'blur(6px)', duration: .35, ease: 'power2.in', overwrite: true, onComplete: function(){
        holder.innerHTML = html;
        gsap.fromTo(holder, {rotationY: 80, opacity: 0, filter: 'blur(6px)'}, {rotationY: 0, opacity: 1, filter: 'blur(0px)', duration: .9, ease: 'power3.out'});
      }});
    }
    function select(c, i, animate){
      if(animate === undefined) animate = true;
      var catChanged = c !== cat; cat = c; idx = i;
      var th = COLLECTION[c].theme;
      if(catChanged && !reduce) gsap.to(box, {'--bg1': th.bg1, '--bg2': th.bg2, '--glow': th.glow, duration: .9, ease: 'power2.out'});
      else { box.style.setProperty('--bg1', th.bg1); box.style.setProperty('--bg2', th.bg2); box.style.setProperty('--glow', th.glow); }
      renderText(animate); renderBottle(animate);
    }
    tabs.forEach(function(t){ t.addEventListener('click', function(){ var c = t.getAttribute('data-cat'); if(c !== cat) select(c, COLLECTION[c].items.length > 3 ? 3 : 0); }); });
    addBtn.addEventListener('click', function(){
      var key = COLLECTION[cat].items[idx].key;
      var target = $$('.cart-add').filter(function(b){ return (b.getAttribute('data-id') || '').indexOf(key) === 0; })[0];
      if(target) target.click();
      if(!reduce) gsap.fromTo(holder, {y: 0}, {y: -14, duration: .18, yoyo: true, repeat: 1, ease: 'power2.out'});
    });
    allBtn.addEventListener('click', function(e){ e.preventDefault(); scrollToEl('#lvPrices'); });
    $$('.lang-switch button').forEach(function(b){ b.addEventListener('click', function(){ setTimeout(function(){ renderText(false); holder.innerHTML = bottleSVG(cat, COLLECTION[cat].items[idx]); }, 30); }); });
    select(cat, idx, false);

    if(reduce) return;
    // rotație 3D după mouse + reflexie
    gsap.to(holder, {y: -10, duration: 2.6, ease: 'sine.inOut', yoyo: true, repeat: -1});
    if(finePointer){
      stage.addEventListener('pointermove', function(e){
        var r = stage.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
        gsap.to(holder, {rotationY: x * 40, rotationX: -y * 10, duration: .9, ease: 'power3.out', overwrite: 'auto'});
        var sh = holder.querySelector('.cb-sheen'); if(sh) sh.setAttribute('x', (20 - x * 120).toFixed(1));
      });
      stage.addEventListener('pointerleave', function(){ gsap.to(holder, {rotationY: 0, rotationX: 0, duration: 1.2, ease: 'elastic.out(1,.5)'}); });
    }
    // scântei aurii în jurul sticlei
    var cv = $('.lv-col-sparks', box), S = [], dim = null, running = false;
    function tick(){
      if(!dim){ dim = fitCanvas(cv); if(!dim) return; }
      var ctx = dim.ctx, w = dim.w, h = dim.h;
      if(S.length < 46 && Math.random() < .5) S.push({a: rnd(0, 6.28), rr: rnd(.18, .42), y: rnd(.25, .95), vy: rnd(-.0016, -.0006), s: rnd(.6, 2), life: 1, sp: rnd(.004, .012)});
      ctx.clearRect(0, 0, w, h); ctx.globalCompositeOperation = 'lighter';
      for(var i = S.length - 1; i >= 0; i--){
        var p = S[i]; p.a += p.sp; p.y += p.vy; p.life -= .004;
        if(p.life <= 0 || p.y < .05){ S.splice(i, 1); continue; }
        var x = w / 2 + Math.cos(p.a) * w * p.rr, y = h * p.y + Math.sin(p.a) * 14, front = Math.sin(p.a) > 0;
        var al = p.life * (front ? .9 : .35);
        var g = ctx.createRadialGradient(x, y, 0, x, y, p.s * 5);
        g.addColorStop(0, 'rgba(255,240,200,' + al + ')'); g.addColorStop(1, 'rgba(228,201,131,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, p.s * 5, 0, 6.283); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    ST.create({trigger: box, start: 'top bottom', end: 'bottom top', onToggle: function(s){
      if(s.isActive && !running){ running = true; gsap.ticker.add(tick); } else if(!s.isActive && running){ running = false; gsap.ticker.remove(tick); }
    }});
    window.addEventListener('resize', function(){ dim = null; });
    gsap.from(box, {opacity: 0, y: 60, scale: .97, duration: 1.2, ease: 'expo.out', scrollTrigger: {trigger: box, start: 'top 90%', once: true}});
  }

  /* ==================================================================
     PORNIRE
     ================================================================== */
  onPanel('acasa', function(){ heroScroll(); heroMouse(); growVineScene(); pourScene(); grapeLogoScene(); journeyScene(); harvestScene(); });
  onPanel('vinuri', collection);
  onPanel('*', reveals);

  cursor();
  magnetic();

  runIntro(function(fromIntro){ heroIn(fromIntro); });
  activatePanel(currentPanel());

  window.addEventListener('load', function(){ ST.refresh(); });
  if(doc.fonts && doc.fonts.ready) doc.fonts.ready.then(function(){ ST.refresh(); });
})();
