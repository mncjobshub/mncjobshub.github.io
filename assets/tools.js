/* MNC JobsHub - free career tools (vanilla JS). Nothing you type is sent anywhere. */
(function () {
  "use strict";
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function ev(name) { if (typeof window.gtag === "function") { try { window.gtag("event", name); } catch (e) {} } }
  function inr(n) { return "₹" + Math.round(n).toLocaleString("en-IN"); }

  /* ---------- Resume keyword matcher ---------- */
  var SKILLS = ["sql", "python", "r", "java", "javascript", "typescript", "c++", "c#", "scala", "go", "ruby", "php", "html", "css", "react", "angular", "node.js", "django", "flask", "spring boot",
    "excel", "advanced excel", "vlookup", "xlookup", "pivot tables", "power bi", "dax", "power query", "tableau", "looker", "qlik", "google analytics", "data visualization", "dashboards", "reporting", "mis",
    "pandas", "numpy", "scikit-learn", "tensorflow", "pytorch", "machine learning", "deep learning", "nlp", "statistics", "a/b testing", "regression", "forecasting", "data analysis", "data modelling", "data modeling", "data cleaning",
    "etl", "data warehouse", "data lake", "spark", "pyspark", "hadoop", "kafka", "airflow", "dbt", "databricks", "snowflake", "big data",
    "aws", "azure", "gcp", "docker", "kubernetes", "git", "github", "ci/cd", "linux", "rest api", "api", "microservices",
    "mysql", "postgresql", "oracle", "sql server", "mongodb", "nosql", "stored procedures", "joins", "window functions",
    "agile", "scrum", "jira", "sap", "salesforce", "servicenow", "jenkins", "selenium", "testing", "automation",
    "communication", "stakeholder management", "problem solving", "leadership", "teamwork", "presentation", "documentation", "project management", "business analysis", "requirement gathering", "risk analysis", "fraud analytics", "compliance", "kyc", "aml"];
  var STOP = "a an the and or of to in on for with is are be as at by from that this it its you your we our will can should must have has had not but if their they them who which what when where how all any more most other such than then there these those into out up about over under also etc per via using use used work working role team experience years year ability strong good excellent knowledge understanding required preferred plus responsible responsibilities job company candidate candidates skills skill including include includes across within while both well new able need needs like".split(" ");

  function has(text, term) {
    var t = term.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&");
    return new RegExp("(^|[^a-z0-9+#])" + t + "($|[^a-z0-9+#])", "i").test(text);
  }
  function initMatcher() {
    var btn = $("km-run");
    if (!btn) return;
    btn.addEventListener("click", function () {
      var jd = $("km-jd").value.toLowerCase(), cv = $("km-cv").value.toLowerCase(), out = $("km-out");
      if (jd.trim().length < 30 || cv.trim().length < 30) { out.innerHTML = '<p class="notice">Please paste both the job description and your resume text.</p>'; return; }
      var inJd = SKILLS.filter(function (s) { return has(jd, s); });
      var matched = inJd.filter(function (s) { return has(cv, s); });
      var missing = inJd.filter(function (s) { return !has(cv, s); });
      var freq = {};
      (jd.match(/[a-z][a-z+#.\-]{2,}/g) || []).forEach(function (w) { if (STOP.indexOf(w) === -1) freq[w] = (freq[w] || 0) + 1; });
      var extra = Object.keys(freq).filter(function (w) { return freq[w] >= 3 && inJd.indexOf(w) === -1 && !has(cv, w); })
        .sort(function (a, b) { return freq[b] - freq[a]; }).slice(0, 12);
      var pct = inJd.length ? Math.round((matched.length / inJd.length) * 100) : null;
      var h = "";
      if (pct === null) {
        h += '<p class="notice">No common skill keywords were found in this job description, so no score is shown. Check the lists below.</p>';
      } else {
        h += '<div class="km-score"><strong>' + pct + '%</strong><span>of the ' + inJd.length + " skills found in the job description also appear in your resume</span></div>";
      }
      function chips(list, cls) { return list.length ? list.map(function (s) { return '<span class="kw ' + cls + '">' + esc(s) + "</span>"; }).join("") : '<span class="muted">None</span>'; }
      h += "<h3>Skills found in your resume</h3><div class=\"kw-list\">" + chips(matched, "ok") + "</div>";
      h += "<h3>Skills in the job description but not in your resume</h3><div class=\"kw-list\">" + chips(missing, "miss") + "</div>";
      if (extra.length) h += "<h3>Other words repeated in the job description</h3><div class=\"kw-list\">" + chips(extra, "info") + "</div>";
      h += '<p class="muted small">Add a keyword only if it is true for you. This is a simple text match to guide your edits. It is not the score of any real ATS.</p>';
      out.innerHTML = h;
      ev("keyword_match");
    });
  }

  /* ---------- Salary hike and notice period ---------- */
  function initSalary() {
    var b1 = $("sh-new"), b2 = $("sh-pct"), b3 = $("sh-notice");
    if (!b1) return;
    function num(id) { var v = parseFloat($(id).value); return isFinite(v) ? v : NaN; }
    b1.addEventListener("click", function () {
      var c = num("sh-cur") * 1, p = num("sh-hike");
      var o = $("sh-out1");
      if (!(c > 0) || !(p >= 0)) { o.innerHTML = '<p class="notice">Enter your current CTC (in lakhs per year) and the hike percentage.</p>'; return; }
      var n = c * (1 + p / 100);
      o.innerHTML = "<p>New CTC: <strong>" + inr(n * 100000) + " per year</strong> (" + n.toFixed(2) + " LPA)</p><p>Increase: " + inr((n - c) * 100000) +
        " per year, about " + inr(((n - c) * 100000) / 12) + " more per month in CTC.</p>";
      ev("salary_calc");
    });
    b2.addEventListener("click", function () {
      var c = num("sh-old"), n = num("sh-offer"), o = $("sh-out2");
      if (!(c > 0) || !(n > 0)) { o.innerHTML = '<p class="notice">Enter both CTC values (in lakhs per year).</p>'; return; }
      var p = ((n - c) / c) * 100;
      o.innerHTML = "<p>Hike: <strong>" + p.toFixed(1) + "%</strong></p><p>Difference: " + inr((n - c) * 100000) + " per year.</p>" +
        (p < 0 ? '<p class="muted small">The new CTC is lower than the current CTC.</p>' : "");
      ev("salary_calc");
    });
    b3.addEventListener("click", function () {
      var d = $("sh-date").value, days = parseInt($("sh-days").value, 10), o = $("sh-out3");
      if (!d || !(days >= 0)) { o.innerHTML = '<p class="notice">Choose your resignation date and the notice period in days.</p>'; return; }
      var s = new Date(d + "T00:00:00"); var e = new Date(s.getTime()); e.setDate(e.getDate() + days);
      var fmt = { weekday: "long", day: "numeric", month: "long", year: "numeric" };
      o.innerHTML = "<p>Last working day: <strong>" + e.toLocaleDateString("en-IN", fmt) + "</strong></p><p class=\"muted small\">Counted as calendar days from the resignation date. Your company policy and offer letter decide the exact rules, including early release.</p>";
      ev("salary_calc");
    });
  }
  document.addEventListener("DOMContentLoaded", function () { initMatcher(); initSalary(); });
})();
