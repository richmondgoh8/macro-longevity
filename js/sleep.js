(function () {
  "use strict";

  var $ = function (selector, root) {
    return (root || document).querySelector(selector);
  };
  var $$ = function (selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  };
  var motionQuery =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  var wideQuery = window.matchMedia && window.matchMedia("(min-width: 48rem)");

  var state = {
    station: 1,
    room: null,
    roomTrigger: null,
    first: "caffeine",
    supp: "mg"
  };
  var activeAnims = [];

  function systemReduced() {
    return !!(motionQuery && motionQuery.matches);
  }

  function isWide() {
    return !!(wideQuery && wideQuery.matches);
  }

  function easeOut(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function easeInOut(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function removeAnim(entry) {
    var index = activeAnims.indexOf(entry);
    if (index !== -1) activeAnims.splice(index, 1);
  }

  function anim(ms, ease, step) {
    if (systemReduced() || !ms) {
      step(1);
      return;
    }
    var entry = { done: false, raf: 0, finish: null };
    var start = performance.now();
    var frame = function (now) {
      if (entry.done) return;
      var t = Math.min(1, Math.max(0, (now - start) / ms));
      step(ease(t));
      if (t < 1) {
        entry.raf = requestAnimationFrame(frame);
      } else {
        entry.done = true;
        removeAnim(entry);
      }
    };
    entry.finish = function () {
      if (entry.done) return;
      entry.done = true;
      if (entry.raf) cancelAnimationFrame(entry.raf);
      removeAnim(entry);
      step(1);
    };
    activeAnims.push(entry);
    entry.raf = requestAnimationFrame(frame);
  }

  function finishActiveAnims() {
    activeAnims.slice().forEach(function (entry) {
      entry.finish();
    });
  }

  function reveal(el, opts) {
    if (!el) return;
    var o = opts || {};
    if (el.getAnimations) {
      el.getAnimations().forEach(function (item) {
        item.cancel();
      });
    }
    if (systemReduced() || !el.animate) {
      el.style.opacity = "";
      el.style.transform = "";
      return;
    }
    var from = { opacity: o.fromOpacity === undefined ? 0 : o.fromOpacity };
    var to = { opacity: 1 };
    if (o.x || o.y) {
      from.transform = "translate(" + (o.x || 0) + "px," + (o.y || 0) + "px)";
      to.transform = "translate(0,0)";
    }
    el.animate([from, to], {
      duration: o.duration || 260,
      easing: "cubic-bezier(0.2, 0, 0, 1)"
    });
  }

  function revealInline(el) {
    if (!el) return;
    if (el.getAnimations) {
      el.getAnimations().forEach(function (item) {
        item.cancel();
      });
    }
    el.style.overflow = "";
    if (systemReduced() || !el.animate) return;
    var height = el.offsetHeight;
    var computed = window.getComputedStyle(el);
    el.style.overflow = "hidden";
    var run = el.animate(
      [
        {
          height: "0px",
          paddingTop: "0px",
          paddingBottom: "0px",
          borderTopWidth: "0px",
          borderBottomWidth: "0px",
          opacity: 0
        },
        {
          height: height + "px",
          paddingTop: computed.paddingTop,
          paddingBottom: computed.paddingBottom,
          borderTopWidth: computed.borderTopWidth,
          borderBottomWidth: computed.borderBottomWidth,
          opacity: 1
        }
      ],
      { duration: 280, easing: "cubic-bezier(0.2, 0, 0, 1)" }
    );
    run.onfinish = function () {
      el.style.overflow = "";
    };
  }

  function snapStaticMotion() {
    $$("[data-reveal]").forEach(function (el) {
      el.classList.add("is-revealed");
    });
    drawDurationChart(true);
    drawCbtPath(true);
    if (document.getAnimations) {
      document.getAnimations().forEach(function (item) {
        try {
          var timing = item.effect && item.effect.getComputedTiming();
          if (!timing || timing.iterations !== Infinity) item.finish();
        } catch (error) {
          /* Infinite ambient animations stay under CSS reduced-motion control. */
        }
      });
    }
  }

  function bindReducedMotion() {
    if (!motionQuery) return;
    var onPreferenceChange = function () {
      if (systemReduced()) {
        finishActiveAnims();
        snapStaticMotion();
      }
    };
    if (motionQuery.addEventListener) motionQuery.addEventListener("change", onPreferenceChange);
    else if (motionQuery.addListener) motionQuery.addListener(onPreferenceChange);
  }

  var built = { night: false, room: false, helpers: false };

  /* ---------- night arc (D3) ---------- */
  var ND = [
    { t: 0.16, css: "--night-indigo", n: "1" },
    { t: 0.5, css: "--night-signal", n: "2" },
    { t: 0.84, css: "--night-ochre", n: "3" }
  ];
  var SEGMENTS = [
    [0.02, 0.3],
    [0.36, 0.64],
    [0.7, 0.98]
  ];
  var MOMENTS = [
    "Example window: 21:00 dim lights and screens (2 h before sleep); 21:30 start wind-down (90 min before).",
    "Example window: 23:00–07:00 sleep block (7–8 h). Dark, quiet, 24–26 °C and RH under 60%.",
    "Example window: 07:00 wake + bright light (within 30 min); keep the same wake time on weekends."
  ];
  var arc = null;
  var orbRun = 0;
  var bandRun = 0;

  function buildNight() {
    if (built.night) return;
    built.night = true;

    var svg = d3.select("#arcSvg");
    var cx = 320;
    var cy = 262;
    var R = 208;
    var aScale = d3.scaleLinear().domain([0, 1]).range([-1.49, 1.49]);
    var pos = function (t, r) {
      var rad = aScale(t);
      var radius = r === undefined ? R : r;
      return [cx + radius * Math.sin(rad), cy - radius * Math.cos(rad)];
    };
    var arcLine = d3.line().x(function (d) { return d[0]; }).y(function (d) { return d[1]; });
    var pathAt = function (t0, t1, r, steps) {
      var count = steps || 40;
      var points = [];
      for (var i = 0; i <= count; i += 1) {
        points.push(pos(t0 + (t1 - t0) * (i / count), r));
      }
      return arcLine(points);
    };

    var duskStart = state.station === 0 ? 0.85 : state.station === 1 ? 0.38 : 0.12;
    var dusk = svg.append("circle").attr("cx", 120).attr("cy", 262).attr("r", 120).attr("class", "arc-dusk").attr("opacity", duskStart);
    var sun = svg.append("g").attr("opacity", state.station === 2 ? 1 : 0);
    sun.append("circle").attr("cx", 556).attr("cy", 250).attr("r", 84).attr("class", "arc-sun-halo");
    sun.append("circle").attr("cx", 556).attr("cy", 250).attr("r", 12).attr("class", "arc-sun");

    svg.append("rect").attr("x", 0).attr("y", 262).attr("width", 640).attr("height", 38).attr("class", "arc-horizon");
    svg.append("line").attr("x1", 34).attr("x2", 606).attr("y1", 262).attr("y2", 262).attr("class", "arc-baseline");
    svg.append("path").attr("d", "M0 262 L0 247 Q42 236 84 250 Q112 256 142 252 Q176 243 206 254 L206 262 Z").attr("class", "arc-silhouette");
    svg.append("path").attr("d", "M434 262 L434 254 Q480 240 522 251 Q566 240 608 250 L640 247 L640 262 Z").attr("class", "arc-silhouette");

    var seed = 20261219;
    var rnd = function () {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    var stars = d3.range(0, 62).map(function () {
      return {
        x: 24 + rnd() * 592,
        y: 8 + rnd() * 220,
        r: 0.5 + rnd() * 1.15,
        o: 0.2 + rnd() * 0.55,
        dl: (rnd() * 3.2).toFixed(2)
      };
    });
    svg.append("g").selectAll("circle").data(stars).join("circle")
      .attr("class", "star")
      .attr("cx", function (d) { return d.x; })
      .attr("cy", function (d) { return d.y; })
      .attr("r", function (d) { return d.r; })
      .attr("opacity", function (d) { return d.o; })
      .style("animation-delay", function (d) { return d.dl + "s"; });

    var moon = svg.append("g");
    moon.append("circle").attr("cx", 104).attr("cy", 72).attr("r", 60).attr("class", "arc-moon-halo");
    moon.append("circle").attr("cx", 104).attr("cy", 72).attr("r", 24).attr("class", "arc-moon").attr("mask", "url(#skyMoonMask)");

    svg.append("path").attr("d", pathAt(0, 1, R, 80)).attr("class", "arc-track");
    var bandPaths = SEGMENTS.map(function (seg) {
      return pathAt(seg[0], seg[1], R, 32);
    });
    var band = svg.append("path").attr("d", bandPaths[state.station]).attr("class", "arc-band")
      .style("stroke", "var(" + ND[state.station].css + ")");
    var tickData = [];
    for (var i = 0; i <= 12; i += 1) tickData.push(i / 12);
    svg.append("g").selectAll("circle").data(tickData).join("circle")
      .attr("class", "arc-tick")
      .attr("cx", function (t) { return pos(t, R - 19)[0]; })
      .attr("cy", function (t) { return pos(t, R - 19)[1]; })
      .attr("r", function (t) { return t === 0 || t === 1 ? 2.3 : 1.3; })
      .attr("opacity", function (t) { return t === 0 || t === 1 ? 0.6 : 0.3; });

    var gradArc = svg.append("path").attr("d", pathAt(0, 1, R, 80)).attr("class", "arc-grad");
    var len = gradArc.node().getTotalLength();
    gradArc.attr("stroke-dasharray", len).attr("stroke-dashoffset", len);
    anim(1100, easeOut, function (p) {
      gradArc.attr("stroke-dashoffset", len * (1 - p));
    });

    var nodes = svg.append("g").selectAll("g").data(ND).join("g")
      .attr("class", "arc-node")
      .attr("transform", function (d) {
        var p = pos(d.t);
        return "translate(" + p[0] + "," + p[1] + ")";
      })
      .style("cursor", "pointer")
      .on("click", function (event, d) {
        setStation(ND.indexOf(d));
      });
    nodes.append("circle").attr("r", 28).attr("class", "arc-node-hit");
    nodes.append("circle").attr("r", 10.5).attr("class", "node-back");
    nodes.append("circle").attr("r", 17).attr("class", "node-halo").style("stroke", function (d) { return "var(" + d.css + ")"; });
    nodes.append("circle").attr("r", 10.5).attr("class", "node-core").style("fill", function (d) { return "var(" + d.css + ")"; });
    nodes.append("text").attr("class", "node-text").text(function (d) { return d.n; }).attr("text-anchor", "middle").attr("dy", ".36em");

    var orb = svg.append("g");
    orb.append("circle").attr("r", 18).attr("class", "orb-halo");
    orb.append("circle").attr("r", 5).attr("class", "orb-core");

    var duskNow = state.station === 0 ? 0.85 : state.station === 1 ? 0.38 : 0.12;
    arc = {
      svg: svg,
      pos: pos,
      nodes: nodes,
      orb: orb,
      band: band,
      pathAt: pathAt,
      bandPaths: bandPaths,
      bandT0: SEGMENTS[state.station][0],
      bandT1: SEGMENTS[state.station][1],
      sun: sun,
      dusk: dusk,
      orbCur: ND[state.station].t,
      sunO: state.station === 2 ? 1 : 0,
      duskO: duskNow,
      envRun: 0
    };
    placeOrb(ND[state.station].t);
    paintNodes(state.station);
  }

  function paintNodes(active) {
    arc.nodes.each(function (d, i) {
      d3.select(this).classed("is-active", i === active);
    });
  }

  function placeOrb(t) {
    arc.orbCur = t;
    var p = arc.pos(t);
    arc.orb.attr("transform", "translate(" + p[0] + "," + p[1] + ")");
  }

  function moveOrb(t) {
    var from = arc.orbCur;
    if (Math.abs(from - t) < 0.0001) {
      placeOrb(t);
      return;
    }
    orbRun += 1;
    var id = orbRun;
    anim(620, easeInOut, function (p) {
      if (id === orbRun) placeOrb(lerp(from, t, p));
    });
  }

  function morphBand(index) {
    if (!arc) return;
    var from0 = arc.bandT0;
    var from1 = arc.bandT1;
    var target = SEGMENTS[index];
    if (Math.abs(from0 - target[0]) < 0.0001 && Math.abs(from1 - target[1]) < 0.0001) {
      arc.band.attr("d", arc.bandPaths[index]);
      return;
    }
    bandRun += 1;
    var id = bandRun;
    anim(460, easeInOut, function (p) {
      if (id !== bandRun) return;
      arc.bandT0 = lerp(from0, target[0], p);
      arc.bandT1 = lerp(from1, target[1], p);
      arc.band.attr("d", arc.pathAt(arc.bandT0, arc.bandT1, 208, 32));
    });
  }

  function setStation(index, initial) {
    state.station = index;
    $$(".station").forEach(function (button) {
      var on = Number(button.dataset.station) === index;
      button.classList.toggle("is-active", on);
      button.setAttribute("aria-pressed", on ? "true" : "false");
    });
    var caption = $("#momentText");
    caption.textContent = MOMENTS[index];
    var dot = $(".moment-dot");
    if (dot) dot.style.backgroundColor = "var(" + ND[index].css + ")";
    if (!initial) reveal(caption, { fromOpacity: 0.15, y: 4, duration: 300 });
    if (!arc) return;

    paintNodes(index);
    arc.band.style("stroke", "var(" + ND[index].css + ")");
    if (initial) {
      arc.band.attr("d", arc.bandPaths[index]);
      arc.bandT0 = SEGMENTS[index][0];
      arc.bandT1 = SEGMENTS[index][1];
    } else {
      morphBand(index);
    }
    arc.orb.select(".orb-core").style("stroke", "var(" + ND[index].css + ")");
    moveOrb(ND[index].t);

    var sunTo = index === 2 ? 1 : 0;
    var duskTo = index === 0 ? 0.85 : index === 1 ? 0.38 : 0.12;
    var s0 = arc.sunO;
    var d0 = arc.duskO;
    arc.envRun += 1;
    var envId = arc.envRun;
    anim(480, easeOut, function (p) {
      if (envId !== arc.envRun) return;
      var so = lerp(s0, sunTo, p);
      var dd = lerp(d0, duskTo, p);
      arc.sun.attr("opacity", so);
      arc.dusk.attr("opacity", dd);
      arc.sunO = so;
      arc.duskO = dd;
    });
  }

  $$(".station").forEach(function (button) {
    button.addEventListener("click", function () {
      setStation(Number(button.dataset.station));
    });
  });

  /* ---------- Sleep duration chart (D3 horizontal bars) ---------- */
  var DURATION_DATA = [
    { id: "short", label: "Under 7 h", text: "+14%", value: 14, tone: "is-short" },
    { id: "baseline", label: "7–8 h", text: "0% baseline", value: 0, tone: "is-baseline" },
    { id: "long", label: "9+ h", text: "+34%", value: 34, tone: "is-long" }
  ];
  var durationChart = null;

  function buildDurationChart() {
    var band = $(".duration-band");
    var compare = $(".duration-compare");
    if (!band || !compare || durationChart) return;
    var x = d3.scaleLinear().domain([0, 40]).range([0, 300]);
    var chart = document.createElement("div");
    chart.className = "duration-chart";
    chart.id = "durationChart";
    chart.setAttribute("aria-hidden", "true");

    var scale = document.createElement("div");
    scale.className = "dc-scale";
    scale.innerHTML =
      '<span></span><div class="dc-scale-track"><span>0%</span><span>+20%</span><span>+40%</span></div><span></span>';
    chart.appendChild(scale);

    var rows = document.createElement("div");
    rows.className = "dc-rows";
    var bars = [];
    DURATION_DATA.forEach(function (d) {
      var row = document.createElement("div");
      row.className = "dc-row " + d.tone;
      row.dataset.duration = d.id;
      row.innerHTML = '<span class="dc-label">' + d.label + '</span><span class="dc-value">' + d.text + '</span>';
      var track = document.createElement("div");
      track.className = "dc-track";
      row.insertBefore(track, row.children[1]);
      var svg = d3
        .select(track)
        .append("svg")
        .attr("class", "dc-svg")
        .attr("viewBox", "0 0 300 24")
        .attr("preserveAspectRatio", "none")
        .attr("aria-hidden", "true")
        .attr("focusable", "false");
      svg
        .append("line")
        .attr("class", "dc-rail")
        .attr("x1", 0)
        .attr("x2", 300)
        .attr("y1", 12)
        .attr("y2", 12)
        .attr("vector-effect", "non-scaling-stroke");
      var bar = null;
      if (d.value > 0) {
        bar = svg
          .append("rect")
          .attr("class", "dc-bar")
          .attr("x", 0)
          .attr("y", 5)
          .attr("height", 14)
          .attr("rx", 1)
          .attr("width", 0);
      }
      rows.appendChild(row);
      bars.push({ item: d, bar: bar, width: x(d.value) });
    });
    chart.appendChild(rows);
    compare.insertAdjacentElement("afterend", chart);
    band.classList.add("has-chart");
    durationChart = { chart: chart, bars: bars, drawn: false, revealed: false };
  }

  function drawDurationChart(instant) {
    if (!durationChart) return;
    if (instant || systemReduced()) {
      durationChart.bars.forEach(function (entry) {
        if (entry.bar) entry.bar.attr("width", entry.width);
      });
      durationChart.drawn = true;
      return;
    }
    durationChart.bars.forEach(function (entry) {
      if (entry.bar) entry.bar.attr("width", 0);
    });
    anim(900, easeOut, function (p) {
      durationChart.bars.forEach(function (entry) {
        if (entry.bar) entry.bar.attr("width", entry.width * p);
      });
    });
    durationChart.drawn = true;
  }

  /* ---------- room (scene + anchored popup) ---------- */
  var ROOMS = {
    temp: {
      k: "Temperature",
      val: "24–26 °C",
      tag: "Comfort default",
      tone: "tone-sig",
      body: "AC plus a fan for airflow. NEA's energy tip is <span class=\"nowrap\">25 °C</span>.",
      ev: "Not a proven sleep optimum: the 2026 SG field study (33 adults, 1,460 nights) found small, imprecise effects and no single warm-night threshold."
    },
    hum: {
      k: "Humidity",
      val: "RH under 60%",
      tag: "Indirect evidence",
      tone: "tone-och",
      body: "AC dry mode or a dehumidifier, with the room closed while drying.",
      ev: "SG pilot (7 rooms, 176 nights, preprint): median 77% RH. Comfort and mould are why to dry the air; the sleep benefit is indirect."
    },
    air: {
      k: "Fresh air",
      val: "CO<sub>2</sub> under 800 ppm",
      tag: "Ventilation target",
      tone: "tone-sig",
      body: "Crack a window or door when the noise allows — sealed AC rooms trap CO<sub>2</sub>.",
      ev: "Pilot: median 727 ppm; above 800 on 88 of 176 nights. Opening up lowers CO<sub>2</sub> but can raise noise."
    },
    quiet: {
      k: "Light & sound",
      val: "Dark · under 35 dB",
      tag: "Comfort guidance",
      tone: "tone-och",
      body: "Blackout the room; use a steady fan or masking sound against sharp noises.",
      ev: "Caddick 2018: keep noise under ~35 dB. Steady sound can mask intermittent noise, but loud continuous noise still disrupts sleep."
    }
  };

  function buildRoom() {
    if (built.room) return;
    built.room = true;
    var seed = 77;
    var rnd = function () {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    var wins = d3.range(0, 16).map(function () {
      return {
        x: 458 + rnd() * 130,
        y: 54 + rnd() * 84,
        r: 0.55 + rnd() * 0.8,
        o: 0.3 + rnd() * 0.55
      };
    });
    d3.select("#windowStars").selectAll("circle").data(wins).join("circle")
      .attr("class", "r-star")
      .attr("cx", function (d) { return d.x; })
      .attr("cy", function (d) { return d.y; })
      .attr("r", function (d) { return d.r; })
      .attr("opacity", function (d) { return d.o; })
      .style("animation-delay", function (d, i) { return (i * -0.8).toFixed(2) + "s"; });
    $$(".hot").forEach(function (button) {
      button.addEventListener("click", function () {
        toggleRoom(button.dataset.room, button);
      });
    });
    var pop = $("#roomPop");
    pop.addEventListener("click", function (event) {
      if (!event.target.closest("[data-room-close]")) return;
      var trigger = state.roomTrigger;
      renderRoom(null);
      if (trigger && document.body.contains(trigger)) trigger.focus();
    });
    document.addEventListener("click", function (event) {
      if (!state.room) return;
      if (event.target.closest("[data-room]") || event.target.closest("#roomPop")) return;
      renderRoom(null);
    });
    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape" || !state.room) return;
      var trigger = state.roomTrigger;
      renderRoom(null);
      if (trigger && document.body.contains(trigger)) trigger.focus();
    });
    var resizeFrame = 0;
    window.addEventListener("resize", function () {
      if (!state.room || resizeFrame) return;
      resizeFrame = requestAnimationFrame(function () {
        resizeFrame = 0;
        if (state.room) placeRoom($("#roomPop"), state.room);
      });
    });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        if (state.room) placeRoom($("#roomPop"), state.room);
      });
    }
  }

  var ROOM_SIDE = {
    temp: "below",
    hum: "left",
    air: "below",
    quiet: "left"
  };

  function syncRoomButtons(id) {
    $$(".hot").forEach(function (button) {
      var on = button.dataset.room === id;
      button.classList.toggle("is-active", on);
      button.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  function clampValue(value, lo, hi) {
    return Math.max(lo, Math.min(hi, value));
  }

  function placeRoom(pop, id) {
    var view = $(".room-view");
    var scene = $("#scene");
    if (!view || !scene) return "below";
    var vr = view.getBoundingClientRect();
    var sr = scene.getBoundingClientRect();
    var pw = pop.offsetWidth;
    var ph = pop.offsetHeight;
    var pad = 12;
    var minX = sr.left - vr.left + pad;
    var maxX = sr.right - vr.left - pad - pw;
    var minY = sr.top - vr.top + pad;
    var maxY = sr.bottom - vr.top - pad - ph;
    if (maxX < minX) {
      minX = maxX = sr.left - vr.left + Math.max(0, (sr.width - pw) / 2);
    }
    if (maxY < minY) {
      minY = maxY = sr.top - vr.top + Math.max(0, (sr.height - ph) / 2);
    }
    var hotRects = $$(".hot").map(function (button) {
      var r = button.getBoundingClientRect();
      return {
        room: button.dataset.room,
        left: r.left - vr.left,
        top: r.top - vr.top,
        right: r.right - vr.left,
        bottom: r.bottom - vr.top
      };
    });
    var active = null;
    for (var i = 0; i < hotRects.length; i += 1) {
      if (hotRects[i].room === id) active = hotRects[i];
    }
    if (!active) return "below";
    var ax = (active.left + active.right) / 2;
    var ay = (active.top + active.bottom) / 2;
    var preferred = ROOM_SIDE[id] || "below";
    var best = null;

    function consider(x, y) {
      var rect = { left: x, top: y, right: x + pw, bottom: y + ph };
      var side;
      if (y >= active.bottom + 1) side = "below";
      else if (rect.bottom <= active.top - 1) side = "above";
      else if (rect.right <= active.left - 1) side = "left";
      else if (x >= active.right + 1) side = "right";
      else side = preferred;
      var overlap = 0;
      for (var k = 0; k < hotRects.length; k += 1) {
        var h = hotRects[k];
        var ox = Math.min(rect.right, h.right) - Math.max(rect.left, h.left);
        var oy = Math.min(rect.bottom, h.bottom) - Math.max(rect.top, h.top);
        if (ox > 0 && oy > 0) overlap += ox * oy;
      }
      var gap = side === "below" ? y - active.bottom
        : side === "above" ? active.top - rect.bottom
        : side === "left" ? active.left - rect.right
        : x - active.right;
      var axisOk = side === "below" || side === "above"
        ? ax >= x + 14 && ax <= x + pw - 14
        : ay >= y + 14 && ay <= y + ph - 14;
      var align = side === "below" || side === "above"
        ? Math.abs(ax - (x + pw / 2))
        : Math.abs(ay - (y + ph / 2));
      var score = overlap * 10000
        + (side === preferred ? 0 : 140)
        + (axisOk ? 0 : 420)
        + Math.abs(gap - 4) * 4
        + align * 0.35;
      if (!best || score < best.score) {
        best = { x: x, y: y, side: side, score: score, overlap: overlap };
      }
    }

    consider(clampValue(ax - pw / 2, minX, maxX), clampValue(active.bottom + 4, minY, maxY));
    consider(clampValue(ax - pw / 2, minX, maxX), clampValue(active.top - ph - 4, minY, maxY));
    consider(clampValue(active.left - pw - 4, minX, maxX), clampValue(ay - ph / 2, minY, maxY));
    consider(clampValue(active.right + 4, minX, maxX), clampValue(ay - ph / 2, minY, maxY));

    if (!best || best.overlap > 0) {
      var step = 16;
      var xs = [];
      var ys = [];
      for (var xv = minX; xv <= maxX; xv += step) xs.push(xv);
      if (!xs.length || xs[xs.length - 1] < maxX) xs.push(maxX);
      for (var yv = minY; yv <= maxY; yv += step) ys.push(yv);
      if (!ys.length || ys[ys.length - 1] < maxY) ys.push(maxY);
      for (var yi = 0; yi < ys.length; yi += 1) {
        for (var xi = 0; xi < xs.length; xi += 1) consider(xs[xi], ys[yi]);
      }
    }

    if (!best) best = { x: minX, y: minY, side: preferred };
    pop.style.left = best.x + "px";
    pop.style.top = best.y + "px";
    pop.setAttribute("data-side", best.side);
    if (best.side === "below" || best.side === "above") {
      pop.style.setProperty("--arrow-x", clampValue(ax - best.x, 14, pw - 14) + "px");
      pop.style.removeProperty("--arrow-y");
    } else {
      pop.style.setProperty("--arrow-y", clampValue(ay - best.y, 14, ph - 14) + "px");
      pop.style.removeProperty("--arrow-x");
    }
    return best.side;
  }

  function renderRoom(id) {
    state.room = id;
    syncRoomButtons(id);
    var pop = $("#roomPop");
    var scene = $("#scene");
    if (scene) scene.classList.toggle("has-pop", !!id);
    if (!id) {
      pop.classList.remove("is-open");
      pop.setAttribute("aria-hidden", "true");
      pop.inert = true;
      var closing = $(".rp-close", pop);
      if (closing) closing.tabIndex = -1;
      var closedLive = $("#roomLive", pop);
      if (closedLive) closedLive.textContent = "";
      return;
    }
    var R = ROOMS[id];
    pop.className = "room-pop " + R.tone;
    pop.inert = false;
    pop.setAttribute("data-room", id);
    pop.setAttribute("aria-hidden", "false");
    var close = $(".rp-close", pop);
    if (close) close.removeAttribute("tabindex");
    $("#rpKicker", pop).textContent = R.k;
    $("#rpVal", pop).innerHTML = R.val;
    $("#rpTag", pop).textContent = R.tag;
    $("#rpBody", pop).innerHTML = R.body;
    $("#rpEv", pop).textContent = R.ev;
    placeRoom(pop, id);
    if (!systemReduced()) void pop.offsetWidth;
    pop.classList.add("is-open");
    requestAnimationFrame(function () {
      if (state.room !== id) return;
      var live = $("#roomLive", pop);
      if (!live) return;
      live.textContent = [
        R.k,
        $("#rpVal", pop).textContent,
        R.tag,
        $("#rpBody", pop).textContent,
        R.ev
      ].join(". ");
    });
  }

  function toggleRoom(id, trigger) {
    if (state.room === id) {
      renderRoom(null);
      if (trigger && document.body.contains(trigger)) trigger.focus();
      return;
    }
    state.roomTrigger = trigger;
    renderRoom(id);
  }

  /* ---------- helpers ---------- */
  var FIRST = {
    caffeine: {
      name: "Caffeine timing",
      val: "Cut-off ~9 h before bed",
      tone: "tone-och",
      body: "Caffeine cut total sleep by 45 min and sleep efficiency by 7%, and added 9 min to falling asleep. Coffee needs about 8.8 h before bed; a pre-workout serve about 13.2 h.",
      note: "24 studies, meta-analysis. In Singapore, afternoon kopi or teh is the first thing to move."
    },
    alcohol: {
      name: "Alcohol",
      val: "No nightcap",
      tone: "tone-ox",
      body: "A low dose reduces REM sleep. Higher doses may shorten sleep onset, then suppress REM and fragment later sleep. It also worsens snoring and sleep apnoea.",
      note: "Meta-analysis in healthy adults + sleep-lab review. Not a sleep aid."
    },
    exercise: {
      name: "Exercise",
      val: "Aerobic first",
      tone: "tone-sig",
      body: "In adults 40+, aerobic exercise ranked best for overall sleep quality; yoga ranked best for sleep efficiency and duration.",
      note: "28 RCTs, 3,460 people, network meta-analysis."
    },
    warm: {
      name: "Warm shower or bath",
      val: "10 min, 1–2 h before bed",
      tone: "tone-ind",
      body: "40–42.5 °C water for 10 minutes, 1–2 hours before bed: modestly shorter sleep onset and better self-rated sleep.",
      note: "13 studies, meta-analysis. Comfort lever, not a cure."
    }
  };

  var SUPPLEMENTS = [
    {
      id: "mg",
      name: "Magnesium glycinate",
      verdict: "Modest",
      tone: "tone-sig",
      label: "MAGNESIUM GLYCINATE",
      title: "Modest, uncertain",
      body: "−3.9 vs −2.3 on insomnia severity at 4 weeks — a 1.6-point edge vs placebo (n=155; p=0.049, d=0.2).",
      note: "250 mg elemental Mg + 1,523 mg glycine daily. 2026 review of 12 RCTs: low–very low certainty; not routine insomnia care. No form proven superior.",
      flags: []
    },
    {
      id: "cham",
      name: "Chamomile",
      verdict: "Mild",
      tone: "tone-och",
      label: "CHAMOMILE",
      title: "Mild — ritual",
      body: "PSQI −1.88 vs control in 5 pooled studies of 10 (772 people).",
      note: "I² 88% and 9/10 studies at high bias risk. No gain in sleep duration or efficiency; a 2011 chronic-insomnia RCT (n=34) was null. Fine as a calming tea ritual.",
      flags: []
    },
    {
      id: "kiwi",
      name: "Kiwifruit",
      verdict: "Mild",
      tone: "tone-sig",
      label: "KIWIFRUIT",
      title: "Mild — food-first",
      body: "2 kiwifruit, 1 h before bed for 4 weeks improved sleep onset, duration and efficiency in one small trial of adults with sleep problems.",
      note: "Later trials were mixed. A low-cost food experiment; no supplement needed.",
      flags: []
    },
    {
      id: "tartcherry",
      name: "Tart cherry",
      verdict: "Mild",
      tone: "tone-och",
      label: "TART CHERRY",
      title: "Mild — food, not treatment",
      body: "Small, heterogeneous trials report some sleep-quality signal; juice adds sugar.",
      note: "A 2025 systematic review found the evidence limited and heterogeneous. Enjoy it as a drink, not a prescribed sleep aid.",
      flags: []
    },
    {
      id: "ltheanine",
      name: "L-theanine",
      verdict: "Optional",
      tone: "tone-ind",
      label: "L-THEANINE",
      title: "Optional — thin evidence",
      body: "19 trials, 897 people: small subjective gains in sleep quality (SMD 0.43, CI 0.04–0.83) and onset (SMD 0.15).",
      note: "Most trials were not pure L-theanine and dose and duration varied. Low-risk signal, not proof of benefit; not a sleeping pill.",
      flags: []
    },
    {
      id: "weighted",
      name: "Weighted blanket",
      verdict: "Optional",
      tone: "tone-ind",
      label: "WEIGHTED BLANKET",
      title: "Optional comfort",
      body: "Mixed evidence: a 2020 review found it may help anxiety but is not proven for insomnia; later trials in insomnia and psychiatric groups showed some benefit.",
      note: "A 2024 pilot RCT (n=102) improved PSQI by 4.1 vs 2.0. Low risk, optional comfort — not a treatment for chronic insomnia.",
      flags: []
    },
    {
      id: "gly",
      name: "Glycine",
      verdict: "Weak",
      tone: "tone-ind",
      label: "GLYCINE",
      title: "Weak — optional",
      body: "3 g before bed improved sleep quality in 3 tiny trials (n=19–22; 2–4 nights).",
      note: "High risk of bias and no large independent trial. Treat it as an optional experiment, not a recommendation.",
      flags: []
    },
    {
      id: "valerian",
      name: "Valerian",
      verdict: "Skip",
      tone: "tone-mut",
      label: "VALERIAN",
      title: "Skip — unclear",
      body: "60 studies (n=6,894) but inconsistent extracts and outcomes; possible benefit for sleep quality, with signs of publication bias.",
      note: "A 2006 meta-analysis found relative risk 1.8 (1.2–2.9) for improved sleep quality across 6 studies, but most studies had methodological problems. Products vary.",
      flags: []
    },
    {
      id: "taur",
      name: "Taurine",
      verdict: "Skip",
      tone: "tone-mut",
      label: "TAURINE",
      title: "Skip",
      body: "No human sleep trial of taurine alone.",
      note: "8 acute RCTs cover cognition and mood only, mostly with caffeine. 2025 Science analysis: circulating taurine does not reliably decline with age.",
      flags: []
    },
    {
      id: "ashwagandha",
      name: "Ashwagandha",
      verdict: "Skip",
      tone: "tone-ox",
      label: "ASHWAGANDHA",
      title: "Skip — safety flag",
      body: "5 RCTs, 400 people: small effect (SMD −0.59). Safety data are thin.",
      note: "A Nov 2026 US recall cited ashwagandha as an unsafe food additive. 55 completed trials had no posted results in our search. Not a first-line sleep aid; check with a clinician before using any product containing it.",
      flags: ["Safety flag"]
    },
    {
      id: "cbd",
      name: "CBD",
      verdict: "No",
      tone: "tone-ox",
      label: "CBD",
      title: "No — Singapore legal stop",
      body: "A 2025 meta-analysis found CBD-only products had no significant effect on sleep quality (SMD 0.13, CI −0.38 to 0.65).",
      note: "Non-CBD cannabinoids showed a signal with high heterogeneity, but THC carries real risks. In Singapore, hemp and CBD products are Class A controlled substances: importing, selling, possessing or consuming them — even in trace amounts — is prohibited.",
      flags: ["SG prohibited", "No clear benefit"]
    },
    {
      id: "mela",
      name: "Melatonin",
      verdict: "Clock tool",
      tone: "tone-ind",
      label: "MELATONIN · SPECIAL CASE",
      title: "A clock tool, not a sleeping pill.",
      body: "Jet lag: 0.5–1 mg. Insomnia: 2 mg modified-release. In Singapore, melatonin may be bought over the counter or prescribed (Circadin 2 mg prolonged-release); take it 1–2 hours before bed.",
      note: "Not first-line; product content varies.",
      flags: ["Clock tool"]
    }
  ];

  function selectFirst(id, initial) {
    state.first = id;
    $$(".cfchip").forEach(function (button) {
      button.setAttribute("aria-pressed", button.dataset.first === id ? "true" : "false");
    });
    var spot = $("#firstSpot");
    var panel = $("#suppPanel");
    if (id === "supplements") {
      spot.hidden = true;
      panel.hidden = false;
      buildHelpers();
      setSupp(state.supp, true);
      if (!initial) reveal(panel, { fromOpacity: 0.2, y: 6, duration: 260 });
      return;
    }
    panel.hidden = true;
    spot.hidden = false;
    var item = FIRST[id];
    if (!item) return;
    spot.className = "cf-detail " + item.tone;
    spot.innerHTML =
      '<div class="cf-main"><p class="cf-name">' + item.name + '</p><p class="cf-val">' + item.val + '</p></div>' +
      '<div class="cf-copy"><p class="cf-body">' + item.body + '</p><p class="cf-note">' + item.note + '</p></div>';
    if (!initial) reveal(spot, { fromOpacity: 0.25, y: 6, duration: 260 });
  }

  $$(".cfchip").forEach(function (button) {
    button.addEventListener("click", function () {
      selectFirst(button.dataset.first);
    });
  });

  var cbtDraw = null;

  function drawCbtPath(instant) {
    if (!cbtDraw) return;
    if (instant || systemReduced()) {
      cbtDraw.path.attr("stroke-dashoffset", 0);
      cbtDraw.drawn = true;
      return;
    }
    cbtDraw.path.attr("stroke-dashoffset", cbtDraw.len);
    anim(1100, easeOut, function (p) {
      cbtDraw.path.attr("stroke-dashoffset", cbtDraw.len * (1 - p));
    });
    cbtDraw.drawn = true;
  }

  function buildHelpers() {
    if (built.helpers) return;
    built.helpers = true;
    var cbt = d3.select("#cbtPath");
    if (!cbt.empty()) {
      var pts = [[8, 22], [52, 15], [100, 12], [150, 18], [200, 14], [250, 19], [292, 15]];
      var cbtLine = d3.line().x(function (d) { return d[0]; }).y(function (d) { return d[1]; }).curve(d3.curveBasis);
      var cbtD = cbtLine(pts);
      cbt.append("path").attr("class", "cbt-path").attr("d", cbtD);
      var drawPath = cbt.append("path").attr("class", "cbt-path-draw").attr("d", cbtD);
      var cbtLen = drawPath.node().getTotalLength();
      drawPath.attr("stroke-dasharray", cbtLen).attr("stroke-dashoffset", cbtLen);
      cbtDraw = { path: drawPath, len: cbtLen, drawn: false, revealed: false };
    }
    var list = $("#suppList");
    SUPPLEMENTS.forEach(function (item) {
      var row = document.createElement("button");
      row.type = "button";
      row.className = "supp-row " + item.tone;
      row.dataset.supp = item.id;
      row.setAttribute("aria-expanded", "false");
      row.setAttribute("aria-controls", "suppDetail");
      row.innerHTML =
        '<span class="supp-name">' + item.name + '</span>' +
        '<span class="pill supp-pill">' + item.verdict + '</span>';
      row.addEventListener("click", function () {
        if (state.supp === item.id) {
          if (!isWide()) setSupp(null);
          return;
        }
        setSupp(item.id);
      });
      list.appendChild(row);
    });
    var detail = $("#suppDetail");
    if (detail) {
      detail.addEventListener("click", function (event) {
        if (!event.target.closest("[data-supp-close]")) return;
        var active = state.supp ? $('.supp-row[data-supp="' + state.supp + '"]', list) : null;
        setSupp(null);
        if (active && document.body.contains(active)) active.focus();
      });
    }
    if (wideQuery) {
      var onViewportChange = function () {
        if (isWide() && !state.supp) {
          setSupp("mg", true);
        } else {
          placeSuppDetail();
        }
      };
      if (wideQuery.addEventListener) wideQuery.addEventListener("change", onViewportChange);
      else if (wideQuery.addListener) wideQuery.addListener(onViewportChange);
    }
  }

  function placeSuppDetail() {
    var split = $("#suppGrid");
    var list = $("#suppList");
    var detail = $("#suppDetail");
    if (!split || !list || !detail) return;
    if (isWide()) {
      if (detail.parentNode !== split) split.appendChild(detail);
      detail.classList.remove("is-inline");
      if (detail.getAnimations) {
        detail.getAnimations().forEach(function (item) {
          item.cancel();
        });
      }
      detail.style.overflow = "";
      return;
    }
    detail.classList.add("is-inline");
    var active = state.supp ? $('.supp-row[data-supp="' + state.supp + '"]', list) : null;
    if (!active) return;
    if (detail.parentNode !== list || detail.previousElementSibling !== active) {
      active.insertAdjacentElement("afterend", detail);
    }
  }

  function setSupp(id, initial) {
    if (isWide() && !id) id = "mg";
    state.supp = id;
    var list = $("#suppList");
    var detail = $("#suppDetail");
    var item = null;
    SUPPLEMENTS.forEach(function (entry) {
      if (entry.id === id) item = entry;
    });
    if (list) {
      $$(".supp-row", list).forEach(function (row) {
        var on = row.dataset.supp === id;
        row.classList.toggle("is-active", on);
        row.setAttribute("aria-expanded", on ? "true" : "false");
      });
    }
    if (!detail) return;
    if (!item) {
      detail.hidden = true;
      detail.className = "supp-detail";
      if (detail.getAnimations) {
        detail.getAnimations().forEach(function (anim) {
          anim.cancel();
        });
      }
      detail.style.overflow = "";
      detail.removeAttribute("data-supp");
      detail.innerHTML = "";
      placeSuppDetail();
      return;
    }
    var flags = item.flags.length
      ? '<div class="sp-flags">' + item.flags.map(function (flag) { return '<span class="flag">' + flag + '</span>'; }).join("") + '</div>'
      : "";
    detail.hidden = false;
    detail.className = "supp-detail " + item.tone;
    detail.setAttribute("data-supp", item.id);
    detail.innerHTML =
      '<div class="sp-head">' +
        '<p class="sp-label">' + item.label + '</p>' +
        '<button class="supp-close" type="button" data-supp-close aria-label="Close supplement evidence">' +
          '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path></svg>' +
        '</button>' +
      '</div>' +
      '<p class="sp-title">' + item.title + '</p>' +
      flags +
      '<p class="sp-body">' + item.body + '</p>' +
      '<p class="sp-note">' + item.note + '</p>';
    placeSuppDetail();
    if (initial) return;
    if (isWide()) {
      reveal(detail, { fromOpacity: 0.15, y: 6, duration: 240 });
    } else {
      revealInline(detail);
    }
  }

  function buildAmbientObserver() {
    if (!("IntersectionObserver" in window) || systemReduced()) return;
    var chapters = $$(".chapter--night, .chapter--room");
    if (!chapters.length) return;
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        entry.target.classList.toggle("is-ambient-paused", !entry.isIntersecting);
      });
    }, { threshold: 0.01 });
    chapters.forEach(function (chapter) {
      observer.observe(chapter);
    });
  }

  /* ---------- Reveals and scroll helpers ---------- */
  function scrollTopAndFocus() {
    window.scrollTo({ top: 0, left: 0, behavior: systemReduced() ? "auto" : "smooth" });
    var title = $("#sleep-title");
    if (title) title.focus({ preventScroll: true });
  }

  function buildReveals() {
    var nodes = $$("[data-reveal]");
    var band = $(".duration-band");
    var cbtCard = $(".care-cbt");
    if (!("IntersectionObserver" in window) || systemReduced()) {
      nodes.forEach(function (el) {
        el.classList.add("is-revealed");
      });
      drawDurationChart(true);
      drawCbtPath(true);
      return;
    }
    document.documentElement.classList.add("has-sleep-motion");
    function inView(el) {
      var rect = el.getBoundingClientRect();
      return rect.top < window.innerHeight * 0.94 && rect.bottom > 0;
    }
    function show(el) {
      if (!el) return;
      if (el.hasAttribute("data-reveal")) el.classList.add("is-revealed");
      if (el === band && durationChart) {
        if (!durationChart.revealed) {
          durationChart.revealed = true;
          drawDurationChart(false);
        }
      }
      if (el === cbtCard && cbtDraw) {
        if (!cbtDraw.revealed) {
          cbtDraw.revealed = true;
          drawCbtPath(false);
        }
      }
    }
    var observed = nodes.slice();
    if (band && observed.indexOf(band) === -1) observed.push(band);
    if (cbtCard && observed.indexOf(cbtCard) === -1) observed.push(cbtCard);
    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          show(entry.target);
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.01, rootMargin: "0px 0px -6% 0px" }
    );
    observed.forEach(function (el) {
      observer.observe(el);
    });
    requestAnimationFrame(function () {
      observed.forEach(function (el) {
        if (!inView(el)) return;
        show(el);
        observer.unobserve(el);
      });
    });
  }

  /* ---------- Back to top ---------- */
  function buildTopButton() {
    var button = $("#toTop");
    if (!button) return;
    var pending = false;
    function sync() {
      pending = false;
      var show = window.scrollY > window.innerHeight;
      button.classList.toggle("is-visible", show);
      button.setAttribute("aria-hidden", show ? "false" : "true");
      button.tabIndex = show ? 0 : -1;
    }
    window.addEventListener("scroll", function () {
      if (pending) return;
      pending = true;
      requestAnimationFrame(sync);
    }, { passive: true });
    window.addEventListener("resize", sync);
    button.addEventListener("click", scrollTopAndFocus);
    sync();
  }

  /* ---------- boot ---------- */
  bindReducedMotion();
  buildDurationChart();
  buildNight();
  setStation(state.station, true);
  buildRoom();
  renderRoom(state.room);
  buildAmbientObserver();
  buildHelpers();
  selectFirst(state.first, true);
  setSupp(state.supp, true);
  buildReveals();
  buildTopButton();
})();
