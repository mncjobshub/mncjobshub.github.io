/* MNC JobsHub - SQL practice quiz (vanilla JS). Scores are stored only in this browser. */
(function () {
  "use strict";
  var root = document.getElementById("quiz-app");
  var dataEl = document.getElementById("quiz-data");
  if (!root || !dataEl) return;
  var ALL = [];
  try { ALL = JSON.parse(dataEl.textContent); } catch (e) { root.textContent = "Could not load the quiz."; return; }
  var HKEY = "mnc_quiz_history", TKEY = "mnc_quiz_topics";
  var topics = [];
  ALL.forEach(function (q) { if (topics.indexOf(q.topic) === -1) topics.push(q.topic); });

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function rng(seed) { var a = seed >>> 0; return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function shuffle(arr, r) { var a = arr.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function ev(name, p) { if (typeof window.gtag === "function") { try { window.gtag("event", name, p || {}); } catch (e) {} } }

  var S = null; // running quiz

  function start(mode, topic) {
    var r = Math.random, list;
    if (mode === "daily") {
      var d = new Date(); var seed = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
      list = shuffle(ALL, rng(seed)).slice(0, 10);
    } else if (mode === "full") {
      list = shuffle(ALL, r);
    } else {
      var pool = topic && topic !== "All" ? ALL.filter(function (q) { return q.topic === topic; }) : ALL;
      list = shuffle(pool, r).slice(0, 10);
    }
    // shuffle the options of every question, keeping track of the correct one
    list = list.map(function (q) {
      var idx = shuffle(q.options.map(function (_, i) { return i; }), r);
      return { id: q.id, topic: q.topic, q: q.q, explain: q.explain, options: idx.map(function (i) { return q.options[i]; }), answer: idx.indexOf(q.answer) };
    });
    S = { mode: mode, topic: topic || "All", list: list, i: 0, score: 0, answered: false, byTopic: {} };
    ev("quiz_start", { mode: mode });
    question();
  }

  function home() {
    S = null;
    var hist = load(HKEY, []), tp = load(TKEY, {});
    var weak = Object.keys(tp).map(function (t) { return { t: t, p: tp[t].t ? tp[t].c / tp[t].t : 1, n: tp[t].t }; })
      .filter(function (x) { return x.n >= 3 && x.p < 0.7; }).sort(function (a, b) { return a.p - b.p; });
    var h = '<div class="quiz-card"><h2>Choose how you want to practise</h2><div class="quiz-modes">' +
      '<button class="btn btn-primary" data-mode="daily" type="button">Daily challenge (10 questions)</button>' +
      '<button class="btn btn-outline" data-mode="full" type="button">Full test (' + ALL.length + " questions)</button></div>" +
      '<p class="muted small" style="margin:14px 0 6px">Or practise one topic (10 random questions):</p><div class="filters">' +
      topics.map(function (t) { return '<button class="chip" type="button" data-mode="topic" data-topic="' + esc(t) + '">' + esc(t) + "</button>"; }).join("") + "</div></div>";
    if (weak.length) {
      h += '<div class="quiz-card"><h3>Your weak topics</h3><p class="muted small">Based on your past answers in this browser. Practise these next:</p><div class="filters">' +
        weak.map(function (w) { return '<button class="chip" type="button" data-mode="topic" data-topic="' + esc(w.t) + '">' + esc(w.t) + " (" + Math.round(w.p * 100) + "%)</button>"; }).join("") + "</div></div>";
    }
    if (hist.length) {
      h += '<div class="quiz-card"><h3>Your recent scores</h3><ul class="quiz-hist">' + hist.slice(-6).reverse().map(function (x) {
        return "<li><span>" + esc(x.date) + " &middot; " + esc(x.label) + "</span><strong>" + x.score + " / " + x.total + "</strong></li>";
      }).join("") + '</ul><button class="btn btn-outline btn-sm" type="button" id="quiz-reset">Clear my history</button></div>';
    }
    root.innerHTML = h;
  }

  function question() {
    var q = S.list[S.i], n = S.list.length;
    S.answered = false;
    root.innerHTML = '<div class="quiz-card"><div class="quiz-top"><span>Question ' + (S.i + 1) + " of " + n + '</span><span class="tag">' + esc(q.topic) + "</span></div>" +
      '<div class="quiz-bar"><span style="width:' + Math.round((S.i / n) * 100) + '%"></span></div>' +
      "<h2 class=\"quiz-q\">" + esc(q.q) + '</h2><div class="quiz-opts">' +
      q.options.map(function (o, i) { return '<button type="button" class="quiz-opt" data-i="' + i + '">' + esc(o) + "</button>"; }).join("") +
      '</div><div id="quiz-fb" aria-live="polite"></div></div>';
  }

  function answer(i) {
    if (S.answered) return;
    S.answered = true;
    var q = S.list[S.i], ok = i === q.answer;
    if (ok) S.score++;
    var b = S.byTopic[q.topic] || (S.byTopic[q.topic] = { c: 0, t: 0 });
    b.t++; if (ok) b.c++;
    var opts = root.querySelectorAll(".quiz-opt");
    for (var k = 0; k < opts.length; k++) {
      opts[k].disabled = true;
      if (k === q.answer) opts[k].classList.add("right");
      else if (k === i) opts[k].classList.add("wrong");
    }
    var last = S.i === S.list.length - 1;
    document.getElementById("quiz-fb").innerHTML = '<p class="quiz-fb ' + (ok ? "ok" : "bad") + '"><strong>' + (ok ? "Correct." : "Not quite.") + "</strong> " + esc(q.explain) +
      '</p><button type="button" class="btn btn-primary" id="quiz-next">' + (last ? "See my result" : "Next question") + "</button>";
  }

  function finish() {
    var n = S.list.length, pct = Math.round((S.score / n) * 100);
    var label = S.mode === "daily" ? "Daily challenge" : S.mode === "full" ? "Full test" : S.topic;
    var hist = load(HKEY, []);
    hist.push({ date: new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short" }), label: label, score: S.score, total: n });
    save(HKEY, hist.slice(-20));
    var tp = load(TKEY, {});
    Object.keys(S.byTopic).forEach(function (t) {
      var x = tp[t] || { c: 0, t: 0 }; x.c += S.byTopic[t].c; x.t += S.byTopic[t].t; tp[t] = x;
    });
    save(TKEY, tp);
    ev("quiz_complete", { mode: S.mode, score: S.score, total: n });
    var msg = pct >= 80 ? "Great work. You are ready for most fresher SQL rounds." : pct >= 50 ? "Good start. Review the explanations and try again." : "Keep practising. Start with the basics and joins.";
    var rows = Object.keys(S.byTopic).map(function (t) {
      var b = S.byTopic[t]; return "<li><span>" + esc(t) + "</span><strong>" + b.c + " / " + b.t + "</strong></li>";
    }).join("");
    var weak = Object.keys(S.byTopic).filter(function (t) { return S.byTopic[t].c / S.byTopic[t].t < 0.7; });
    root.innerHTML = '<div class="quiz-card"><h2>Your score: ' + S.score + " / " + n + " (" + pct + "%)</h2><p>" + msg + '</p><ul class="quiz-hist">' + rows + "</ul>" +
      (weak.length ? "<p><strong>Practise next:</strong> " + weak.map(esc).join(", ") + ".</p>" : "") +
      '<div class="quiz-modes"><button class="btn btn-primary" type="button" data-mode="' + S.mode + '" data-topic="' + esc(S.topic) + '">Try again</button>' +
      '<button class="btn btn-outline" type="button" id="quiz-home">Choose another quiz</button></div></div>' +
      '<div class="quiz-card"><h3>What next?</h3><div class="resource-list">' +
      '<a class="resource" href="sql-jobs.html"><strong>SQL jobs</strong><small>See openings that ask for SQL</small></a>' +
      '<a class="resource" href="data-analyst-jobs.html"><strong>Data analyst jobs</strong><small>Apply with your new skills</small></a>' +
      '<a class="resource" href="resume-builder.html"><strong>Free resume builder</strong><small>Add SQL to your ATS resume</small></a>' +
      (window.__QUIZ_PDF ? '<a class="resource" href="' + window.__QUIZ_PDF.url + '"><strong>' + esc(window.__QUIZ_PDF.name) + '</strong><small>More questions with answers</small></a>' : "") +
      "</div></div>";
  }

  root.addEventListener("click", function (e) {
    var t = e.target;
    if (!t.closest) return;
    var m = t.closest("[data-mode]"); if (m) { start(m.getAttribute("data-mode"), m.getAttribute("data-topic")); return; }
    var o = t.closest(".quiz-opt"); if (o) { answer(parseInt(o.getAttribute("data-i"), 10)); return; }
    if (t.closest("#quiz-next")) { if (S.i === S.list.length - 1) finish(); else { S.i++; question(); } return; }
    if (t.closest("#quiz-home")) { home(); return; }
    if (t.closest("#quiz-reset")) { save(HKEY, []); save(TKEY, {}); home(); }
  });
  home();
})();
