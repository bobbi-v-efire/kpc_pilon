/* ============================================================
   Обратный отсчёт до Нового года (МСК, UTC+3)
   Совместимо со старым Android WebView (A100): только ES5,
   без стрелочных функций, шаблонов и URLSearchParams.

   Параметры:
     ?video=1                         — включить фоновое видео
                                        (по умолчанию только постер)
     ?novideo=1                       — принудительно без видео
     ?overlay=1                       — прозрачный фон (слой поверх видео-окна)
     ?at=2026-12-31T23:59:50%2B03:00  — стартовая точка для проверки,
                                        время идёт дальше как обычно
   ============================================================ */
(function () {
  "use strict";

  var MSK = 3 * 60 * 60 * 1000; // UTC+3
  var DAY = 24 * 60 * 60 * 1000;
  var MAX_SYNC_OFFSET = 7 * DAY; // защита от мусорного ответа

  var RELOAD_WINDOW = 10 * 60 * 1000; // окно защиты от циклов перезагрузки
  var RELOAD_LIMIT = 3;

  var body = document.body;
  var docEl = document.documentElement;
  var variant = body.getAttribute("data-variant") || "1";

  var elDays = document.getElementById("days");
  var elUnit = document.getElementById("daysUnit");
  var elHH = document.getElementById("hh");
  var elMM = document.getElementById("mm");
  var elSS = document.getElementById("ss");
  var elGreetYear = document.getElementById("greetYear");
  var clockInner = document.querySelector(".clock-inner");

  var unitForms = ["день", "дня", "дней"];

  /* ---------- классы (без classList: старый WebView) ---------- */

  function hasClass(name) {
    return (" " + body.className + " ").indexOf(" " + name + " ") !== -1;
  }
  function addClass(name) {
    if (!hasClass(name)) body.className += (body.className ? " " : "") + name;
  }
  function removeClass(name) {
    var s = (" " + body.className + " ").split(" " + name + " ").join(" ");
    body.className = s.replace(/^\s+|\s+$/g, "").replace(/\s+/g, " ");
  }

  /* ---------- параметры в адресе ---------- */

  function param(name) {
    var m = new RegExp("[?&]" + name + "=([^&]*)").exec(location.search);
    return m ? decodeURIComponent(m[1].replace(/\+/g, " ")) : null;
  }

  /* ---------- утилиты ---------- */

  function plural(n, forms) {
    var a = Math.abs(n) % 100;
    var b = a % 10;
    if (a > 10 && a < 20) return forms[2];
    if (b > 1 && b < 5) return forms[1];
    if (b === 1) return forms[0];
    return forms[2];
  }

  function pad2(n) {
    return (n < 10 ? "0" : "") + n;
  }

  /* ---------- время ---------- */

  function newYearMs(year) {
    return Date.UTC(year, 0, 1) - MSK;
  }

  var forcedNow = null;   // начальная точка из ?at=
  var forcedAt = null;    // момент загрузки страницы
  var clockOffset = 0;    // поправка по времени сервера

  function nowMs() {
    if (forcedNow !== null) return forcedNow + (Date.now() - forcedAt);
    return Date.now() + clockOffset;
  }

  function resolveState(now) {
    var mskYear = new Date(now + MSK).getUTCFullYear();
    var thisNewYear = newYearMs(mskYear);
    var nextNewYear = newYearMs(mskYear + 1);

    if (now >= thisNewYear && now - thisNewYear < DAY) {
      return { greet: true, year: mskYear, target: nextNewYear };
    }
    return { greet: false, target: nextNewYear };
  }

  /* ---------- сверка часов с сервером ----------
     Плеер может «уехать» по времени на минуты. Берём дату из заголовка
     Date того же сервера, откуда загружена страница (GitHub или Linux с NTP).
     Если страница открыта как файл — молча остаёмся на своих часах. */

  function syncClock() {
    try {
      var xhr = new XMLHttpRequest();
      xhr.open("HEAD", location.href, true);
      xhr.timeout = 8000;
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) return;
        try {
          if (xhr.status < 200 || xhr.status >= 400) return;
          var hdr = xhr.getResponseHeader("Date");
          if (!hdr) return;
          var t = Date.parse(hdr);
          if (isNaN(t)) return;
          var off = t - Date.now();
          if (Math.abs(off) < MAX_SYNC_OFFSET) {
            clockOffset = off;
            render();
            fitAll(true);
          }
        } catch (e) { /* игнорируем */ }
      };
      xhr.send(null);
    } catch (e) { /* игнорируем */ }
  }

  /* ---------- самовосстановление ----------
     Если страница «зависла» (таймеры стоят, видео встало, WebView спал),
     перезагружаемся. Защита от циклов: не больше RELOAD_LIMIT раз
     за RELOAD_WINDOW. Раз в сутки в 04:00 МСК — плановая перезагрузка. */

  function safeReload(reason) {
    try {
      var raw = localStorage.getItem("cdReload");
      var stamp = raw ? JSON.parse(raw) : [];
      var now = Date.now();
      var kept = [];
      for (var i = 0; i < stamp.length; i++) {
        if (now - stamp[i] < RELOAD_WINDOW) kept.push(stamp[i]);
      }
      if (kept.length >= RELOAD_LIMIT) return false;
      kept.push(now);
      localStorage.setItem("cdReload", JSON.stringify(kept));
    } catch (e) { /* localStorage может быть недоступен — просто грузимся */ }

    try { location.reload(); } catch (e) {}
    return true;
  }

  var lastTick = Date.now();

  function watchdog() {
    if (document.hidden) return;
    if (Date.now() - lastTick > 60000) safeReload("stall");
  }

  function scheduleDailyReload() {
    var now = Date.now();
    var msk = new Date(now + MSK);
    var next = Date.UTC(
      msk.getUTCFullYear(), msk.getUTCMonth(), msk.getUTCDate(), 4, 0, 0
    ) - MSK;
    if (next <= now) next += DAY;
    setTimeout(function () { safeReload("daily"); }, next - now);
  }

  /* ---------- подгонка размера текста под ширину ---------- */

  function fit(el, maxPx) {
    if (!el || !el.offsetParent) return;
    var prev = el.style.fontSize;
    el.style.fontSize = "100px";
    var w = el.getBoundingClientRect().width;
    var avail = (el.parentElement || el).getBoundingClientRect().width;
    if (!w || !avail) {
      el.style.fontSize = prev;
      return;
    }
    var px = Math.min(maxPx, (avail * 100) / w);
    el.style.fontSize = px.toFixed(2) + "px";
  }

  var lastFitKey = "";

  function fitAll(force) {
    var key = [
      variant,
      body.className,
      elDays ? elDays.innerHTML : "",
      window.innerWidth,
      window.innerHeight
    ].join("|");
    if (!force && key === lastFitKey) return;
    lastFitKey = key;

    var vh = window.innerHeight / 100;
    var final = hasClass("is-final");

    if (variant === "2") {
      fit(elDays, final ? 34 * vh : 26 * vh);
    } else {
      fit(elDays, 21 * vh);
    }

    var clockMax = variant === "2" ? (final ? 22 * vh : 6.8 * vh) : 7.4 * vh;
    fit(clockInner, clockMax);
  }

  /* ---------- отрисовка ---------- */

  var lastDaysLen = -1;

  function render() {
    lastTick = Date.now();

    var now = nowMs();
    var st = resolveState(now);

    if (st.greet) {
      addClass("is-greet");
      if (elGreetYear) elGreetYear.innerHTML = st.year;
      return;
    }

    removeClass("is-greet");

    var left = Math.max(0, st.target - now);
    var totalSec = Math.floor(left / 1000);

    var d = Math.floor(totalSec / 86400);
    var h = Math.floor((totalSec % 86400) / 3600);
    var m = Math.floor((totalSec % 3600) / 60);
    var s = totalSec % 60;

    if (variant === "2") {
      if (d === 0) addClass("is-final");
      else removeClass("is-final");
    }

    elDays.innerHTML = d;
    elUnit.innerHTML = plural(d, unitForms);
    elHH.innerHTML = pad2(h);
    elMM.innerHTML = pad2(m);
    elSS.innerHTML = pad2(s);

    var len = String(d).length;
    if (len !== lastDaysLen) {
      lastDaysLen = len;
      fitAll(true);
    }
  }

  /* ---------- фон-видео (по умолчанию выключено) ---------- */

  function initVideo() {
    var video = document.getElementById("bgv");
    if (!video) return;

    var wanted = param("video") === "1" && param("novideo") !== "1";
    if (!wanted) {
      if (video.parentNode) video.parentNode.removeChild(video);
      return;
    }

    video.src = "media/bg-web.mp4";
    try { video.load(); } catch (e) {}

    function ready() { addClass("video-ready"); }
    if (video.readyState >= 2) ready();

    video.oncanplay = ready;
    video.onplaying = ready;
    video.onloadeddata = ready;

    function tryPlay() {
      try {
        var p = video.play();
        if (p && p.catch) p.catch(function () {});
      } catch (e) {}
    }

    tryPlay();

    var lastTime = -1;
    var stalled = 0;

    setInterval(function () {
      if (video.paused) tryPlay();

      // видео «крутится», но время не двигается — поток сломался
      if (video.currentTime !== lastTime) {
        lastTime = video.currentTime;
        stalled = 0;
      } else {
        stalled++;
        if (stalled >= 18) safeReload("video"); // ~90 секунд
      }
    }, 5000);
  }

  /* ---------- старт ---------- */

  function boot() {
    var at = param("at");
    if (at) {
      var t = Date.parse(at);
      if (!isNaN(t)) {
        forcedNow = t;
        forcedAt = Date.now();
      }
    }

    if (param("overlay") === "1") {
      docEl.className += (docEl.className ? " " : "") + "overlay";
      addClass("overlay");
    }

    initVideo();
    render();
    fitAll(true);
    syncClock();

    setInterval(render, 250);
    setInterval(watchdog, 15000);

    if (forcedNow === null) {
      setInterval(syncClock, 10 * 60 * 1000);
      scheduleDailyReload();
    }

    window.onresize = function () {
      lastFitKey = "";
      fitAll(true);
    };

    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) {
        render();
        fitAll(true);
        syncClock();
      }
    });

    if (document.fonts && document.fonts.ready && document.fonts.ready.then) {
      document.fonts.ready.then(function () {
        fitAll(true);
        render();
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
