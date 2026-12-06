/* MNC JobsHub - free ATS resume builder (vanilla JS, no dependencies). All data stays in the browser. */
(function () {
  "use strict";
  var F = {
    A: "Arial, Helvetica, sans-serif", T: "'Times New Roman', Times, serif", G: "Georgia, 'Times New Roman', serif",
    V: "Verdana, Geneva, sans-serif", H: "Tahoma, Verdana, sans-serif", C: "Calibri, Carlito, 'Segoe UI', Arial, sans-serif",
    P: "'Palatino Linotype', Palatino, 'Book Antiqua', serif", B: "'Trebuchet MS', Arial, sans-serif", R: "Garamond, 'EB Garamond', Georgia, serif",
    M: "Cambria, Georgia, serif"
  };
  // id, name, level, font, accent, headStyle, headCase, fontSize(pt), nameSize(px), align, contact, order(exp|edu), spacing(px)
  var T = [
    ["classic", "Classic Professional", "Any", "T", "#111111", "rule", "upper", 10.5, 28, "center", "line", "exp", 10],
    ["clean", "Clean Modern", "Any", "A", "#1d4ed8", "plain", "upper", 10, 26, "left", "line", "exp", 11],
    ["fresher-starter", "Fresher Starter", "Fresher", "C", "#0f766e", "rule", "upper", 11, 28, "left", "line", "edu", 11],
    ["compact", "Compact One-Page", "Experienced", "A", "#111111", "rule", "upper", 9.5, 24, "left", "line", "exp", 7],
    ["executive", "Executive", "Experienced", "G", "#1e293b", "top", "upper", 10.5, 30, "left", "lines", "exp", 12],
    ["tech", "Tech Focus", "Any", "V", "#0369a1", "bar", "title", 9.5, 24, "left", "line", "exp", 9],
    ["data-analyst", "Data Analyst", "Fresher", "C", "#1d4ed8", "rule", "title", 10.5, 27, "left", "line", "edu", 10],
    ["minimal", "Minimal", "Any", "A", "#374151", "plain", "title", 10, 25, "left", "line", "exp", 10],
    ["centered-serif", "Centered Serif", "Any", "G", "#7c2d12", "centerrule", "upper", 10.5, 28, "center", "line", "exp", 11],
    ["navy-rule", "Navy Rule", "Experienced", "C", "#0a2463", "under2", "upper", 10.5, 28, "left", "line", "exp", 10],
    ["fresh-green", "Fresh Green", "Fresher", "B", "#166534", "bar", "upper", 10, 26, "left", "line", "edu", 10],
    ["slate-box", "Slate Highlight", "Any", "A", "#334155", "box", "upper", 10, 26, "left", "line", "exp", 10],
    ["finance", "Finance Classic", "Experienced", "T", "#1e3a8a", "rule", "upper", 11, 27, "center", "line", "exp", 9],
    ["campus", "Campus Graduate", "Fresher", "V", "#6d28d9", "rule", "upper", 9.5, 25, "left", "line", "edu", 10],
    ["simple-bold", "Simple Bold", "Any", "A", "#000000", "under2", "upper", 10, 30, "left", "line", "exp", 10],
    ["garamond", "Elegant Garamond", "Experienced", "R", "#4b5563", "dotted", "title", 11.5, 30, "center", "line", "exp", 10],
    ["intern", "Intern Ready", "Fresher", "T", "#0f172a", "plain", "upper", 10.5, 27, "left", "line", "edu", 11],
    ["sales", "Sales & Marketing", "Experienced", "C", "#b45309", "rule", "upper", 10.5, 28, "left", "line", "exp", 10],
    ["hr", "HR Professional", "Experienced", "P", "#0f766e", "top", "title", 10.5, 28, "left", "line", "exp", 10],
    ["engineer", "Engineer Pro", "Experienced", "A", "#1f2937", "bar", "upper", 9.5, 25, "left", "line", "exp", 8],
    ["spacious", "Spacious & Clear", "Any", "C", "#2563eb", "rule", "title", 11, 30, "left", "lines", "exp", 14],
    ["detailed", "Detailed Experience", "Experienced", "M", "#111111", "dotted", "upper", 10, 26, "left", "line", "exp", 8],
    ["highlight", "Modern Highlight", "Any", "H", "#0e7490", "box", "title", 10, 26, "left", "line", "exp", 10],
    ["career-switch", "Career Switch", "Any", "G", "#9a3412", "under2", "title", 10.5, 28, "left", "line", "exp", 10],
    ["black-white", "Black & White Print", "Any", "A", "#000000", "rule", "upper", 10, 26, "center", "line", "exp", 10]
  ].map(function (r) {
    return { id: r[0], name: r[1], level: r[2], font: F[r[3]], acc: r[4], head: r[5], hcase: r[6], fs: r[7], ns: r[8], align: r[9], contact: r[10], order: r[11], sp: r[12] };
  });

  var SAMPLE = {
    name: "Ananya Sharma", title: "Data Analyst", email: "ananya.sharma@example.com", phone: "+91 98765 43210",
    location: "Hyderabad, India", linkedin: "linkedin.com/in/ananya-sharma", website: "github.com/ananya-sharma",
    summary: "Data analyst with hands-on experience in SQL, Excel and Power BI. Built dashboards that cut weekly reporting time by 40 percent. Looking for a data analyst role where I can turn business data into clear decisions.",
    skills: "Languages: SQL, Python\nTools: Power BI, Excel, Tableau, Git\nConcepts: Data cleaning, KPI reporting, Statistics, A/B testing",
    experience: [
      { role: "Data Analyst Intern", company: "Brightwave Analytics", location: "Hyderabad", start: "Jan 2026", end: "Jun 2026", bullets: "Built 6 Power BI dashboards used by the sales team every week.\nWrote SQL queries to clean and join 5 data sources, reducing report errors by 30 percent.\nPresented monthly KPI findings to the operations manager." }
    ],
    education: [
      { degree: "B.Tech in Computer Science", school: "JNTU Hyderabad", year: "2022 - 2026", score: "CGPA: 8.4 / 10" }
    ],
    projects: [
      { name: "Sales Performance Dashboard", link: "github.com/ananya-sharma/sales-dashboard", bullets: "Analysed 50,000 sales records in SQL and Power BI.\nFound the top 3 products driving 60 percent of revenue." }
    ],
    certs: "Google Data Analytics Certificate\nMicrosoft Power BI Data Analyst (PL-300)"
  };
  var KEY = "mnc_resume_v1";
  var state = { tpl: "classic", level: "All", data: clone(SAMPLE) };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function lines(s) { return String(s || "").split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean); }
  function bullets(s) { var l = lines(s); return l.length ? "<ul>" + l.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" : ""; }
  function row(l, r) { return '<div class="rs-row"><span class="rs-l">' + l + "</span>" + (r ? '<span class="rs-r">' + esc(r) + "</span>" : "") + "</div>"; }
  function sec(title, inner) { return inner ? '<section class="rs-sec"><h2 class="rs-h">' + title + "</h2>" + inner + "</section>" : ""; }
  function tplById(id) { for (var i = 0; i < T.length; i++) if (T[i].id === id) return T[i]; return T[0]; }

  function resumeHtml(d, t) {
    var contact = [d.location, d.phone, d.email, d.linkedin, d.website].filter(function (x) { return x && String(x).trim(); })
      .map(function (x) { return "<span>" + esc(x) + "</span>"; });
    var sep = t.contact === "lines" ? "" : " | ";
    var head = '<h1 class="rs-name">' + esc(d.name) + "</h1>" + (d.title ? '<p class="rs-title">' + esc(d.title) + "</p>" : "") +
      (contact.length ? '<p class="rs-contact">' + contact.join(sep) + "</p>" : "");
    var S = {};
    S.summary = sec("Summary", d.summary && d.summary.trim() ? "<p>" + esc(d.summary) + "</p>" : "");
    S.skills = sec("Skills", lines(d.skills).map(function (l) {
      var i = l.indexOf(":");
      return '<p class="rs-skill">' + (i > 0 ? "<b>" + esc(l.slice(0, i)) + ":</b> " + esc(l.slice(i + 1).trim()) : esc(l)) + "</p>";
    }).join(""));
    S.exp = sec("Work Experience", (d.experience || []).filter(function (e) { return e.role || e.company; }).map(function (e) {
      var dates = [e.start, e.end].filter(Boolean).join(" - ");
      return '<div class="rs-item">' + row("<b>" + esc(e.role) + "</b>" + (e.company ? ", " + esc(e.company) : ""), dates) +
        (e.location ? '<div class="rs-sub">' + esc(e.location) + "</div>" : "") + bullets(e.bullets) + "</div>";
    }).join(""));
    S.proj = sec("Projects", (d.projects || []).filter(function (p) { return p.name; }).map(function (p) {
      return '<div class="rs-item">' + row("<b>" + esc(p.name) + "</b>", p.link) + bullets(p.bullets) + "</div>";
    }).join(""));
    S.edu = sec("Education", (d.education || []).filter(function (e) { return e.degree || e.school; }).map(function (e) {
      return '<div class="rs-item">' + row("<b>" + esc(e.degree) + "</b>" + (e.school ? ", " + esc(e.school) : ""), e.year) +
        (e.score ? '<div class="rs-sub">' + esc(e.score) + "</div>" : "") + "</div>";
    }).join(""));
    S.cert = sec("Certifications", bullets(d.certs));
    var order = t.order === "edu" ? ["summary", "edu", "skills", "proj", "exp", "cert"] : ["summary", "skills", "exp", "proj", "edu", "cert"];
    return '<div class="rs" data-head="' + t.head + '" data-case="' + t.hcase + '" data-contact="' + t.contact + '" style="--f:' + t.font + ";--acc:" + t.acc +
      ";--nc:" + (t.acc === "#000000" || t.acc === "#111111" ? "#000" : t.acc) + ";--fs:" + t.fs + "pt;--lh:1.38;--ns:" + t.ns + "px;--na:" + t.align + ";--sp:" + t.sp + 'px">' +
      head + order.map(function (k) { return S[k]; }).join("") + "</div>";
  }

  /* ---------- save / load ---------- */
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ tpl: state.tpl, data: state.data })); } catch (e) {} }
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || "null");
      if (s && s.data) { state.data = s.data; state.tpl = s.tpl || "classic"; }
    } catch (e) {}
  }

  /* ---------- form ---------- */
  var $ = function (id) { return document.getElementById(id); };
  function inp(label, path, val, ph) {
    return "<label>" + label + '<input type="text" data-k="' + path + '" value="' + esc(val) + '" placeholder="' + esc(ph || "") + '"></label>';
  }
  function ta(label, path, val, ph, rows) {
    return "<label>" + label + '<textarea data-k="' + path + '" rows="' + (rows || 3) + '" placeholder="' + esc(ph || "") + '">' + esc(val) + "</textarea></label>";
  }
  function formHtml() {
    var d = state.data, h = "";
    h += "<h3>Personal details</h3>" + inp("Full name", "name", d.name) + inp("Job title you want", "title", d.title, "e.g. Data Analyst");
    h += '<div class="rb-row2">' + inp("Email", "email", d.email) + inp("Phone", "phone", d.phone) + "</div>";
    h += '<div class="rb-row2">' + inp("City, country", "location", d.location) + inp("LinkedIn", "linkedin", d.linkedin) + "</div>";
    h += inp("GitHub or portfolio (optional)", "website", d.website);
    h += "<h3>Summary</h3>" + ta("2 to 3 lines about you", "summary", d.summary, "", 4);
    h += "<h3>Skills</h3>" + ta("One group per line, like Tools: Excel, SQL", "skills", d.skills, "", 4);
    h += "<h3>Work experience</h3>";
    (d.experience || []).forEach(function (e, i) {
      var p = "experience." + i + ".";
      h += '<div class="rb-item"><button class="rb-rm" type="button" data-rm="experience.' + i + '">Remove</button>' + inp("Job title", p + "role", e.role) + inp("Company", p + "company", e.company) +
        '<div class="rb-row2">' + inp("Start", p + "start", e.start, "Jan 2024") + inp("End", p + "end", e.end, "Present") + "</div>" + inp("Location", p + "location", e.location) +
        ta("What you did (one point per line)", p + "bullets", e.bullets, "", 4) + "</div>";
    });
    h += '<button class="rb-add" type="button" data-add="experience">+ Add experience</button>';
    h += "<h3>Projects</h3>";
    (d.projects || []).forEach(function (e, i) {
      var p = "projects." + i + ".";
      h += '<div class="rb-item"><button class="rb-rm" type="button" data-rm="projects.' + i + '">Remove</button>' + inp("Project name", p + "name", e.name) + inp("Link (optional)", p + "link", e.link) +
        ta("Points (one per line)", p + "bullets", e.bullets, "", 3) + "</div>";
    });
    h += '<button class="rb-add" type="button" data-add="projects">+ Add project</button>';
    h += "<h3>Education</h3>";
    (d.education || []).forEach(function (e, i) {
      var p = "education." + i + ".";
      h += '<div class="rb-item"><button class="rb-rm" type="button" data-rm="education.' + i + '">Remove</button>' + inp("Degree", p + "degree", e.degree) + inp("College / university", p + "school", e.school) +
        '<div class="rb-row2">' + inp("Years", p + "year", e.year, "2022 - 2026") + inp("Score", p + "score", e.score, "CGPA 8.4 / 10") + "</div></div>";
    });
    h += '<button class="rb-add" type="button" data-add="education">+ Add education</button>';
    h += "<h3>Certifications</h3>" + ta("One per line", "certs", d.certs, "", 3);
    return h;
  }
  function setPath(path, val) {
    var p = path.split("."), o = state.data;
    for (var i = 0; i < p.length - 1; i++) o = o[p[i]];
    o[p[p.length - 1]] = val;
  }
  var EMPTY = { experience: { role: "", company: "", location: "", start: "", end: "", bullets: "" }, projects: { name: "", link: "", bullets: "" }, education: { degree: "", school: "", year: "", score: "" } };

  /* ---------- preview / gallery ---------- */
  var timer;
  function fit() {
    var stage = $("rb-stage"), paper = $("rb-paper");
    if (!stage || !paper) return;
    var w = stage.clientWidth - 24, s = Math.min(1, w / 794);
    paper.style.transform = "scale(" + s + ")";
    stage.style.height = Math.ceil(paper.offsetHeight * s + 24) + "px";
  }
  function renderPreview() {
    var t = tplById(state.tpl), html = resumeHtml(state.data, t);
    $("rb-paper").innerHTML = html;
    var pr = $("rs-print"); if (pr) pr.innerHTML = html;
    fit();
  }
  function renderGallery() {
    var bar = ["All", "Fresher", "Experienced", "Any"].map(function (l) {
      return '<button type="button" class="chip' + (state.level === l ? " active" : "") + '" data-level="' + l + '">' + (l === "Any" ? "All-rounder" : l) + "</button>";
    }).join("");
    $("tpl-bar").innerHTML = bar;
    var html = T.filter(function (t) { return state.level === "All" || t.level === state.level; }).map(function (t) {
      return '<button type="button" class="tpl-card' + (t.id === state.tpl ? " on" : "") + '" data-tpl="' + t.id + '"><div class="tpl-thumb"><div class="rb-paper">' +
        resumeHtml(SAMPLE, t) + "</div></div><b>" + esc(t.name) + "</b><small>" + (t.level === "Any" ? "All-rounder" : t.level) + "</small></button>";
    }).join("");
    $("tpl-grid").innerHTML = html;
    fitThumbs();
  }
  function fitThumbs() {
    var th = document.querySelectorAll(".tpl-thumb");
    for (var i = 0; i < th.length; i++) {
      var s = th[i].clientWidth / 794, p = th[i].firstChild;
      if (!s) continue;
      p.style.transform = "scale(" + s + ")";
      th[i].style.height = Math.round(1123 * s * 0.62) + "px";
    }
  }
  function renderForm() { $("rb-form").innerHTML = formHtml(); }

  function init() {
    if (!$("rb-form")) return;
    load();
    var pr = document.createElement("div"); pr.id = "rs-print"; document.body.appendChild(pr);
    renderGallery(); renderForm(); renderPreview();
    $("rb-form").addEventListener("input", function (ev) {
      var k = ev.target.getAttribute && ev.target.getAttribute("data-k");
      if (!k) return;
      setPath(k, ev.target.value);
      clearTimeout(timer); timer = setTimeout(function () { renderPreview(); save(); }, 120);
    });
    $("rb-form").addEventListener("click", function (ev) {
      var add = ev.target.getAttribute("data-add"), rm = ev.target.getAttribute("data-rm");
      if (add) { state.data[add].push(clone(EMPTY[add])); renderForm(); renderPreview(); save(); }
      if (rm) { var p = rm.split("."); state.data[p[0]].splice(parseInt(p[1], 10), 1); renderForm(); renderPreview(); save(); }
    });
    $("tpl-bar").addEventListener("click", function (ev) {
      var l = ev.target.getAttribute("data-level"); if (!l) return; state.level = l; renderGallery();
    });
    $("tpl-grid").addEventListener("click", function (ev) {
      var c = ev.target.closest ? ev.target.closest("[data-tpl]") : null; if (!c) return;
      state.tpl = c.getAttribute("data-tpl"); renderGallery(); renderPreview(); save();
      var st = $("rb-stage"); if (st && st.scrollIntoView && window.innerWidth < 900) st.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    $("rb-pdf").addEventListener("click", function () {
      var old = document.title; document.title = (state.data.name || "Resume").replace(/[^\w\s-]/g, "").trim() + " - Resume";
      window.print(); setTimeout(function () { document.title = old; }, 800);
      if (typeof window.gtag === "function") { try { window.gtag("event", "resume_download", { template: state.tpl }); } catch (e) {} }
    });
    $("rb-copy").addEventListener("click", function () {
      var txt = ($("rs-print").innerText || "").trim(), b = $("rb-copy");
      function done() { b.textContent = "Copied"; setTimeout(function () { b.textContent = "Copy as plain text"; }, 1500); }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, function () {}); else done();
    });
    $("rb-sample").addEventListener("click", function () { state.data = clone(SAMPLE); renderForm(); renderPreview(); save(); });
    $("rb-clear").addEventListener("click", function () {
      state.data = { name: "", title: "", email: "", phone: "", location: "", linkedin: "", website: "", summary: "", skills: "",
        experience: [clone(EMPTY.experience)], education: [clone(EMPTY.education)], projects: [], certs: "" };
      renderForm(); renderPreview(); save();
    });
    window.addEventListener("resize", function () { fit(); fitThumbs(); });
  }
  document.addEventListener("DOMContentLoaded", init);
  window.__RB_TEMPLATE_COUNT = T.length;
})();
