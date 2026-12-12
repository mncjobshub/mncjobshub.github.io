/* ==========================================================
   MNC JobsHub - app.js (Vanilla JS, no dependencies)
   >>> Edit only the CONFIG below: the whole site updates <<<
   ========================================================== */
(function () {
  "use strict";

  var CONFIG = {
    // Optional email job alerts. Leave action empty to keep the feature off.
    // Fill it with the form URL from your email service (Brevo / MailerLite / Mailchimp ...).
    emailAlerts: { action: "", emailField: "EMAIL", extra: {} },
    siteName: "MNC JobsHub",
    siteUrl: "https://mncjobshub.github.io",              // set this after connecting your custom domain (no trailing slash)
    telegramUrl: "https://t.me/datajobsArbaz",
    instagramUrl: "https://www.instagram.com/mnc_jobs_update_",
    youtubeUrl: "https://www.youtube.com/channel/UCoLkZOFxtKFdpJcBpXyAyhg",
    email: "mncjobshub.official@gmail.com",
    jobsFile: "jobs.json",                              // relative path (GitHub Pages friendly)
    jobsPerPage: 12,
    // Links for the "Recommended Resources" box on job pages. To add an affiliate link, add an entry with sponsored: true
    resources: [
      { title: "Free ATS Resume Score Checker", desc: "Check your resume score before you apply", url: "https://roastcv.in", sponsored: false },
      { title: "YouTube: SQL & Data Analytics", desc: "Free tutorials and interview preparation", url: "https://www.youtube.com/channel/UCoLkZOFxtKFdpJcBpXyAyhg", sponsored: false }
      // , { title: "Course name", desc: "Short line", url: "https://affiliate-link", sponsored: true }
    ],
    newBadgeDays: 3                                     // number of days the "New" badge is shown
  };

  /* ---------- Helpers ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function safeUrl(u) {
    try {
      var x = new URL(u, location.href);
      return (x.protocol === "http:" || x.protocol === "https:") ? x.href : "#";
    } catch (e) { return "#"; }
  }
  function parseDate(s) {
    var p = String(s || "").split("-");
    if (p.length !== 3) return null;
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    return isNaN(d) ? null : d;
  }
  function fmtDate(s) {
    var d = parseDate(s);
    return d ? d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";
  }
  function isExpired(job) {
    var d = parseDate(job.lastDate);
    if (!d) return false;
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59) < new Date();
  }
  function isNew(job) {
    var d = parseDate(job.postedOn);
    if (!d) return false;
    return (Date.now() - d.getTime()) / 86400000 <= CONFIG.newBadgeDays;
  }
  function jobLink(job) { return "jobs/" + encodeURIComponent(job.id) + ".html"; }
  function absUrl(path) { return CONFIG.siteUrl.replace(/\/$/, "") + "/" + path.replace(/^\//, ""); }


  /* ---------- Company logo (automatic) ---------- */
  // Hosts of job boards, application systems and link shorteners. Their favicon is NOT the
  // company logo, so the logo is not guessed from these links (add a "website" field instead).
  var LOGO_BLOCKED_HOSTS = [
    "myworkdayjobs.com", "workday.com", "greenhouse.io", "lever.co", "smartrecruiters.com", "icims.com",
    "taleo.net", "oraclecloud.com", "successfactors.com", "successfactors.eu", "ashbyhq.com", "bamboohr.com",
    "jobvite.com", "breezy.hr", "recruitee.com", "workable.com", "linkedin.com", "naukri.com", "indeed.com",
    "glassdoor.com", "instahyre.com", "wellfound.com", "unstop.com", "internshala.com", "foundit.in",
    "shine.com", "t.me", "bit.ly", "tinyurl.com", "linktr.ee", "forms.gle", "docs.google.com", "airtable.com", "typeform.com"
  ];
  var SECOND_LEVEL = ["co", "com", "org", "net", "gov", "edu", "ac"];

  function rootDomain(host) {
    var parts = host.replace(/^www\./, "").toLowerCase().split(".");
    if (parts.length <= 2) return parts.join(".");
    var last = parts[parts.length - 1], prev = parts[parts.length - 2];
    if (last.length === 2 && SECOND_LEVEL.indexOf(prev) !== -1) return parts.slice(-3).join("."); // e.g. company.co.in
    return parts.slice(-2).join(".");                                                              // careers.company.com -> company.com
  }
  function companyDomain(job) {
    var explicit = job.website || job.domain;
    var src = explicit || job.applyLink;
    if (!src) return "";
    try {
      var u = new URL(/^https?:\/\//i.test(src) ? src : "https://" + src);
      var host = u.hostname.toLowerCase();
      if (!explicit && LOGO_BLOCKED_HOSTS.some(function (b) { return host === b || host.slice(-b.length - 1) === "." + b; })) return "";
      return rootDomain(host);
    } catch (e) { return ""; }
  }
  function logoSources(domain) {
    return [
      "https://www.google.com/s2/favicons?sz=128&domain=" + encodeURIComponent(domain),
      "https://icons.duckduckgo.com/ip3/" + encodeURIComponent(domain) + ".ico"
    ];
  }
  function logoHTML(job) {
    var initial = esc(String(job.company).charAt(0).toUpperCase());
    var custom = job.logo ? safeUrl(job.logo) : "";
    var domain = custom && custom !== "#" ? "" : companyDomain(job);
    var src = custom && custom !== "#" ? custom : (domain ? logoSources(domain)[0] : "");
    var img = src
      ? '<img class="logo-img" src="' + esc(src) + '" alt="" width="46" height="46" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-domain="' + esc(domain) + '" data-step="0">'
      : initial;
    return '<span class="logo-chip" data-initial="' + initial + '" aria-hidden="true">' + img + "</span>";
  }
  // If a logo fails to load (or is only a tiny default icon), try the next source, then show the company's first letter.
  function logoFail(img) {
    var domain = img.getAttribute("data-domain"), step = +img.getAttribute("data-step") || 0, chip = img.parentNode;
    if (domain) {
      var list = logoSources(domain);
      if (step + 1 < list.length) { img.setAttribute("data-step", String(step + 1)); img.src = list[step + 1]; return; }
    }
    if (chip) chip.textContent = chip.getAttribute("data-initial");
  }
  document.addEventListener("error", function (e) {
    var t = e.target;
    if (t && t.classList && t.classList.contains("logo-img")) logoFail(t);
  }, true);
  document.addEventListener("load", function (e) {
    var t = e.target;
    if (t && t.classList && t.classList.contains("logo-img") && t.naturalWidth && t.naturalWidth < 24) logoFail(t);
  }, true);

  function loadJobs() {
    return fetch(CONFIG.jobsFile, { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (data) {
        var list = Array.isArray(data) ? data : (data.jobs || []);
        return list
          .filter(function (j) { return j && j.id && j.role && j.company; });
        // Keep the order of jobs.json: the first job in the file is shown first.
      });
  }
  function loadError(el) {
    el.innerHTML = '<div class="notice">Jobs could not be loaded. If you opened this file directly (file://), please use a local server (see the README). It will work normally once the site is online.</div>';
  }

  /* ---------- Common: nav, config links, year ---------- */
  function initCommon() {
    var toggle = $(".nav-toggle"), nav = $("#site-nav");
    if (toggle && nav) {
      toggle.addEventListener("click", function () {
        var open = nav.classList.toggle("open");
        toggle.setAttribute("aria-expanded", open ? "true" : "false");
      });
    }
    var page = (location.pathname.split("/").pop() || "index.html") || "index.html";
    $all(".site-nav a:not(.btn)").forEach(function (a) {
      if (a.getAttribute("href") === page) a.classList.add("active");
    });
    $all("[data-telegram]").forEach(function (a) { a.href = CONFIG.telegramUrl; });
    $all("[data-instagram]").forEach(function (a) { a.href = CONFIG.instagramUrl; });
    $all("[data-youtube]").forEach(function (a) { a.href = CONFIG.youtubeUrl; });
    $all("[data-email]").forEach(function (a) { a.href = "mailto:" + CONFIG.email; a.textContent = CONFIG.email; });
    $all("[data-year]").forEach(function (n) { n.textContent = new Date().getFullYear(); });
    $all("[data-site]").forEach(function (n) { n.textContent = CONFIG.siteName; });

    // Static pages: logos that already failed before this script ran
    $all(".logo-img").forEach(function (img) { if (img.complete && img.naturalWidth < 24) logoFail(img); });

    // Static job pages: "Copy link" button (the dynamic page binds its own)
    var copy = $("#copy-link");
    if (copy && !$("#job-root")) {
      copy.addEventListener("click", function () {
        var done = function () { copy.textContent = "Copied!"; setTimeout(function () { copy.textContent = "Copy link"; }, 1800); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(location.href).then(done);
        else { var t = document.createElement("textarea"); t.value = location.href; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); done(); } catch (e) {} document.body.removeChild(t); }
      });
    }
  }

  /* ---------- Home page ---------- */
  function cardHTML(job) {
    var tags = (job.tags || []).map(function (t) { return '<span class="tag">' + esc(t) + "</span>"; }).join("");
    var badge = isExpired(job) ? '<span class="tag expired">Expired</span>' : (isNew(job) ? '<span class="tag new">New</span>' : "");
    return '<article class="job-card">' +
      '<div class="job-card-top">' + logoHTML(job) +
      '<div><h3><a href="' + jobLink(job) + '">' + esc(job.role) + "</a></h3>" +
      '<p class="company">' + esc(job.company) + "</p></div></div>" +
      '<ul class="meta">' +
      (job.batch ? '<li data-icon="🎓">Batch: ' + esc(job.batch) + "</li>" : "") +
      (job.location ? '<li data-icon="📍">' + esc(job.location) + "</li>" : "") +
      (job.salary ? '<li data-icon="💰">' + esc(job.salary) + "</li>" : "") +
      "</ul>" +
      '<div class="tags">' + badge + tags + "</div>" +
      '<div class="job-card-foot"><span class="posted">Posted ' + esc(fmtDate(job.postedOn)) + "</span>" +
      '<a class="btn btn-primary btn-sm" href="' + jobLink(job) + '">View Details</a></div>' +
      "</article>";
  }

  /* ---------- Job level (Fresher / Entry-level / Experienced) ---------- */
  var LEVELS = [["fresher", "Fresher (0-1 yr)"], ["entry", "Entry-level (up to 2 yrs)"], ["experienced", "Experienced (2+ yrs)"]];
  function jobLevel(job) {
    if ((job.tags || []).indexOf("Fresher") !== -1) return "fresher";
    var txt = String(job.experience || "");
    var m = txt.match(/(\d+)/);
    if (m) return parseInt(m[1], 10) <= 2 ? "entry" : "experienced";
    if (/entry|graduate/i.test(txt + " " + (job.batch || ""))) return "entry";
    return "experienced";
  }
  function cityOf(job) { return String(job.location || "").split(/[,(\/]/)[0].trim(); }

  /* ---------- Saved jobs (stored only in this browser) ---------- */
  var SAVE_KEY = "mnc_saved_jobs";
  function getSaved() {
    try { var a = JSON.parse(localStorage.getItem(SAVE_KEY) || "[]"); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  function setSaved(a) { try { localStorage.setItem(SAVE_KEY, JSON.stringify(a)); } catch (e) {} }
  function isSaved(id) { return getSaved().indexOf(id) !== -1; }
  function toggleSaved(id) {
    var a = getSaved(), i = a.indexOf(id);
    if (i === -1) a.push(id); else a.splice(i, 1);
    setSaved(a);
    return i === -1;
  }
  function idFromHref(href) {
    var m = String(href || "").match(/jobs\/([^\/?#]+)\.html/);
    return m ? decodeURIComponent(m[1]) : "";
  }
  function paintSave(btn) {
    var on = isSaved(btn.getAttribute("data-save-id"));
    btn.classList.toggle("on", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    var lbl = btn.getAttribute("data-long") ? (on ? "Saved \u2665" : "Save job \u2661") : (on ? "\u2665" : "\u2661");
    btn.textContent = lbl;
    btn.title = on ? "Remove from saved jobs" : "Save this job";
  }
  function initSave(root) {
    $all(".job-card", root).forEach(function (card) {
      if (card.querySelector(".save-btn")) return;
      var a = card.querySelector("h3 a"), foot = card.querySelector(".job-card-foot");
      var id = a ? idFromHref(a.getAttribute("href")) : "";
      if (!id || !foot) return;
      var b = document.createElement("button");
      b.type = "button"; b.className = "save-btn"; b.setAttribute("data-save-id", id);
      b.setAttribute("aria-label", "Save job");
      paintSave(b);
      foot.insertBefore(b, foot.lastElementChild);
    });
    $all(".save-btn", root).forEach(paintSave);
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest(".save-btn") : null;
    if (!b) return;
    toggleSaved(b.getAttribute("data-save-id"));
    $all(".save-btn").forEach(paintSave);
    document.dispatchEvent(new CustomEvent("mnc-saved-changed"));
  });

  function initHome() {
    var grid = $("#jobs-grid");
    if (!grid) return;
    var chipsEl = $("#filters"), countEl = $("#job-count"), moreWrap = $("#load-more"), moreBtn = $("#load-more-btn");
    var input = $("#search-input"), form = $("#search-form");
    var selLevel = $("#f-level"), selCity = $("#f-city"), selCompany = $("#f-company"), chkHide = $("#f-hide"), btnSaved = $("#f-saved"), btnClear = $("#f-clear");
    var params = new URLSearchParams(location.search);
    var state = { q: params.get("q") || "", tag: params.get("cat") || "All", level: params.get("level") || "", city: params.get("city") || "",
      company: params.get("company") || "", hide: false, saved: false, limit: CONFIG.jobsPerPage, jobs: [] };
    input.value = state.q;

    function matches(job) {
      if (state.tag !== "All" && (job.tags || []).indexOf(state.tag) === -1) return false;
      if (state.level && jobLevel(job) !== state.level) return false;
      if (state.city && cityOf(job) !== state.city) return false;
      if (state.company && job.company !== state.company) return false;
      if (state.hide && isExpired(job)) return false;
      if (state.saved && !isSaved(job.id)) return false;
      if (!state.q) return true;
      var hay = [job.company, job.role, job.location, job.batch, job.experience, job.salary, (job.tags || []).join(" "), (job.skills || []).join(" ")].join(" ").toLowerCase();
      return state.q.toLowerCase().split(/\s+/).every(function (w) { return hay.indexOf(w) !== -1; });
    }
    function filtersOn() {
      return !!(state.q || state.tag !== "All" || state.level || state.city || state.company || state.hide || state.saved);
    }
    function groupOf(job) { return isExpired(job) ? "closed" : jobLevel(job); }
    var GROUP_TITLES = { fresher: "Fresher jobs (0-1 year)", entry: "Entry-level jobs (up to 2 years)", experienced: "Experienced jobs (2+ years)", closed: "Closed applications" };

    function syncUrl() {
      var p = new URLSearchParams();
      if (state.q) p.set("q", state.q);
      if (state.tag !== "All") p.set("cat", state.tag);
      if (state.level) p.set("level", state.level);
      if (state.city) p.set("city", state.city);
      if (state.company) p.set("company", state.company);
      var qs = p.toString();
      try { history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash); } catch (e) {}
    }

    function render() {
      var list = state.jobs.filter(matches);
      var grouped = !filtersOn();
      var order = { fresher: 0, entry: 1, experienced: 2, closed: 3 };
      if (grouped) {
        list = list.map(function (j, i) { return { j: j, i: i, g: order[groupOf(j)] }; })
          .sort(function (a, b) { return a.g - b.g || a.i - b.i; }).map(function (x) { return x.j; });
      } else {
        list = list.map(function (j, i) { return { j: j, i: i, g: isExpired(j) ? 1 : 0 }; })
          .sort(function (a, b) { return a.g - b.g || a.i - b.i; }).map(function (x) { return x.j; });
      }
      var shown = list.slice(0, state.limit);
      countEl.textContent = list.length + (list.length === 1 ? " job found" : " jobs found");
      if (btnClear) btnClear.hidden = !filtersOn();
      if (btnSaved) btnSaved.textContent = (state.saved ? "Showing saved" : "Saved jobs") + " (" + getSaved().length + ")";
      if (btnSaved) btnSaved.classList.toggle("active", state.saved);
      if (!list.length) {
        grid.innerHTML = '<div class="empty" style="grid-column:1/-1"><h3>' + (state.saved ? "No saved jobs yet" : "No jobs found") + "</h3><p>" +
          (state.saved ? "Tap the heart on any job to save it. Saved jobs stay in this browser only." : "Try a different keyword or filter, or join our Telegram channel to get alerts for new jobs.") + "</p></div>";
      } else {
        var lastG = "";
        grid.innerHTML = shown.map(function (j, i) {
          var html = "";
          if (grouped) {
            var g = groupOf(j);
            if (g !== lastG) { html += '<h3 class="group-head">' + GROUP_TITLES[g] + "</h3>"; lastG = g; }
          }
          html += cardHTML(j);
          // One in-feed ad placeholder after the 6th card
          if (i === 5 && shown.length > 6) {
            html += '<!-- AD SLOT: in-feed (paste your AdSense code here) --><div class="ad-slot ad-infeed" aria-label="Advertisement"><span>Advertisement</span></div>';
          }
          return html;
        }).join("");
      }
      initSave(grid);
      moreWrap.hidden = shown.length >= list.length;
      syncUrl();
    }

    function opts(sel, values, current, label) {
      if (!sel) return;
      sel.innerHTML = '<option value="">' + label + "</option>" + values.map(function (v) {
        var val = Array.isArray(v) ? v[0] : v, txt = Array.isArray(v) ? v[1] : v;
        return '<option value="' + esc(val) + '"' + (val === current ? " selected" : "") + ">" + esc(txt) + "</option>";
      }).join("");
    }
    function uniq(fn) {
      var c = {};
      state.jobs.forEach(function (j) { var v = fn(j); if (v) c[v] = (c[v] || 0) + 1; });
      return Object.keys(c).sort(function (a, b) { return c[b] - c[a] || a.localeCompare(b); });
    }
    function buildFilters() {
      var counts = {};
      state.jobs.forEach(function (j) { (j.tags || []).forEach(function (t) { counts[t] = (counts[t] || 0) + 1; }); });
      var tags = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; });
      if (state.tag !== "All" && tags.indexOf(state.tag) === -1) state.tag = "All";
      chipsEl.innerHTML = ["All"].concat(tags).map(function (t) {
        return '<button type="button" class="chip' + (t === state.tag ? " active" : "") + '" data-tag="' + esc(t) + '">' + esc(t) + "</button>";
      }).join("");
      var lv = {}; state.jobs.forEach(function (j) { var k = jobLevel(j); lv[k] = (lv[k] || 0) + 1; });
      opts(selLevel, LEVELS.map(function (l) { return [l[0], l[1] + " (" + (lv[l[0]] || 0) + ")"]; }), state.level, "All experience levels");
      opts(selCity, uniq(cityOf), state.city, "All cities");
      opts(selCompany, uniq(function (j) { return j.company; }), state.company, "All companies");
    }

    function reset() { state.limit = CONFIG.jobsPerPage; render(); }
    chipsEl.addEventListener("click", function (e) {
      var b = e.target.closest(".chip");
      if (!b) return;
      state.tag = b.getAttribute("data-tag");
      $all(".chip", chipsEl).forEach(function (c) { c.classList.toggle("active", c === b); });
      reset();
    });
    if (selLevel) selLevel.addEventListener("change", function () { state.level = selLevel.value; reset(); });
    if (selCity) selCity.addEventListener("change", function () { state.city = selCity.value; reset(); });
    if (selCompany) selCompany.addEventListener("change", function () { state.company = selCompany.value; reset(); });
    if (chkHide) chkHide.addEventListener("change", function () { state.hide = chkHide.checked; reset(); });
    if (btnSaved) btnSaved.addEventListener("click", function () { state.saved = !state.saved; reset(); });
    if (btnClear) btnClear.addEventListener("click", function () {
      state.q = ""; state.tag = "All"; state.level = ""; state.city = ""; state.company = ""; state.hide = false; state.saved = false;
      input.value = ""; if (chkHide) chkHide.checked = false;
      buildFilters(); reset();
    });
    form.addEventListener("submit", function (e) { e.preventDefault(); state.q = input.value.trim(); reset(); });
    input.addEventListener("input", function () { state.q = input.value.trim(); reset(); });
    moreBtn.addEventListener("click", function () { state.limit += CONFIG.jobsPerPage; render(); });
    document.addEventListener("mnc-saved-changed", function () { if (state.saved) render(); else if (btnSaved) btnSaved.textContent = "Saved jobs (" + getSaved().length + ")"; });

    loadJobs().then(function (jobs) { state.jobs = jobs; buildFilters(); render(); }).catch(function () { loadError(grid); });
  }

  /* ---------- Job details page ---------- */
  function setMeta(sel, attr, val) {
    var el = $(sel);
    if (el) el.setAttribute(attr, val);
  }
  function listHTML(items, cls) {
    if (!items || !items.length) return "";
    return '<ul' + (cls ? ' class="' + cls + '"' : "") + ">" + items.map(function (i) { return "<li>" + esc(i) + "</li>"; }).join("") + "</ul>";
  }

  function updateSEO(job) {
    var city = String(job.location || "India").split(",")[0];
    var title = job.company + " " + job.role + " Job in " + city;
    if ((title + " | " + CONFIG.siteName).length <= 65) title += " | " + CONFIG.siteName; // keep titles short enough for search results
    var desc = job.summary || (job.role + " job at " + job.company + " in " + (job.location || "India") + ". Check eligibility, salary and apply link.");
    var url = absUrl("job-details.html?id=" + encodeURIComponent(job.id));
    document.title = title;
    setMeta('meta[name="description"]', "content", desc);
    setMeta('link[rel="canonical"]', "href", url);
    setMeta('meta[property="og:title"]', "content", title);
    setMeta('meta[property="og:description"]', "content", desc);
    setMeta('meta[property="og:url"]', "content", url);
    setMeta('meta[name="twitter:title"]', "content", title);
    setMeta('meta[name="twitter:description"]', "content", desc);

    // Structured data for Google for Jobs
    var ld = {
      "@context": "https://schema.org",
      "@type": "JobPosting",
      "title": job.role,
      "description": (job.description || []).join(" ") || desc,
      "datePosted": job.postedOn,
      "validThrough": job.lastDate ? job.lastDate + "T23:59:59+05:30" : undefined,
      "employmentType": job.employmentType || "FULL_TIME",
      "hiringOrganization": { "@type": "Organization", "name": job.company, "sameAs": companyDomain(job) ? "https://" + companyDomain(job) : undefined, "logo": job.logo ? safeUrl(job.logo) : undefined },
      "jobLocation": { "@type": "Place", "address": { "@type": "PostalAddress", "addressLocality": job.location || "India", "addressCountry": "IN" } },
      "directApply": false,
      "identifier": job.jobId ? { "@type": "PropertyValue", "name": job.company, "value": job.jobId } : undefined
    };
    var s = document.createElement("script");
    s.type = "application/ld+json";
    s.textContent = JSON.stringify(ld);
    document.head.appendChild(s);

    var crumbs = document.createElement("script");
    crumbs.type = "application/ld+json";
    crumbs.textContent = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": absUrl("") },
        { "@type": "ListItem", "position": 2, "name": job.company + " " + job.role, "item": url }
      ]
    });
    document.head.appendChild(crumbs);
  }

  function resourcesHTML() {
    var hasAff = CONFIG.resources.some(function (r) { return r.sponsored; });
    return '<div class="panel"><h3>Recommended Resources</h3><div class="resource-list">' +
      CONFIG.resources.map(function (r) {
        return '<a class="resource" href="' + esc(safeUrl(r.url)) + '" target="_blank" rel="' + (r.sponsored ? "sponsored " : "") + 'noopener"><strong>' + esc(r.title) + "</strong><small>" + esc(r.desc) + "</small></a>";
      }).join("") + "</div>" +
      (hasAff ? '<p class="disclosure">Disclosure: Some links are affiliate links. We may earn a commission at no extra cost to you.</p>' : "") + "</div>";
  }

  function initDetails() {
    var root = $("#job-root");
    if (!root) return;
    var id = new URLSearchParams(location.search).get("id");

    loadJobs().then(function (jobs) {
      var job = jobs.filter(function (j) { return j.id === id; })[0];
      if (!job) {
        document.title = "Job not found | " + CONFIG.siteName;
        root.innerHTML = '<div class="panel empty"><h1>Job not found</h1><p>This job has been removed or the link is incorrect.</p><a class="btn btn-primary" href="index.html">View all jobs</a></div>';
        return;
      }
      // If the static page for this job exists, send visitors (and old shared links) there.
      var staticUrl = "jobs/" + encodeURIComponent(job.id) + ".html";
      fetch(staticUrl, { method: "HEAD" }).then(function (r) { if (r.ok) location.replace(staticUrl); }).catch(function () {});
      updateSEO(job);
      var expired = isExpired(job);
      var link = safeUrl(job.applyLink);
      var pageUrl = absUrl("job-details.html?id=" + encodeURIComponent(job.id));
      var shareText = job.role + " at " + job.company + " - " + (job.batch ? job.batch + " batch. " : "") + "Apply here: ";

      var info = [
        ["Company", job.company], ["Role", job.role], ["Batch / Eligibility", job.batch],
        ["Location", job.location], ["Work Mode", job.workMode], ["Salary / CTC", job.salary],
        ["Experience", job.experience], ["Last Date", job.lastDate ? fmtDate(job.lastDate) : ""], ["Job ID", job.jobId]
      ].filter(function (r) { return r[1]; }).map(function (r) {
        return '<div class="info"><span>' + esc(r[0]) + "</span><strong>" + esc(r[1]) + "</strong></div>";
      }).join("");

      var html =
        '<div class="breadcrumb"><a href="index.html">Home</a> &rsaquo; Jobs &rsaquo; ' + esc(job.company) + "</div>" +
        '<div class="job-layout"><article class="panel job-body">' +
        '<div class="job-head">' + logoHTML(job) +
        "<div><h1>" + esc(job.role) + '</h1><p class="company">' + esc(job.company) + "</p></div></div>" +
        '<div class="tags">' + (expired ? '<span class="tag expired">Application closed</span>' : "") +
        (job.tags || []).map(function (t) { return '<span class="tag">' + esc(t) + "</span>"; }).join("") + "</div>" +
        '<div class="info-grid">' + info + "</div>" +
        '<!-- AD SLOT: job-details TOP --><div class="ad-slot" aria-label="Advertisement"><span>Advertisement</span></div>' +
        "<h2>Job Description</h2>" +
        (job.description || []).map(function (p) { return "<p>" + esc(p) + "</p>"; }).join("") +
        (job.responsibilities && job.responsibilities.length ? "<h2>Key Responsibilities</h2>" + listHTML(job.responsibilities) : "") +
        (job.requirements && job.requirements.length ? "<h2>Eligibility &amp; Requirements</h2>" + (job.eligibility ? "<p><strong>Eligibility:</strong> " + esc(job.eligibility) + "</p>" : "") + listHTML(job.requirements) : "") +
        (job.skills && job.skills.length ? '<h2>Skills Required</h2><div class="skill-list">' + job.skills.map(function (s) { return "<span>" + esc(s) + "</span>"; }).join("") + "</div>" : "") +
        (job.selectionProcess && job.selectionProcess.length ? "<h2>Selection Process</h2>" + listHTML(job.selectionProcess, "steps") : "") +
        (job.aboutCompany ? "<h2>About " + esc(job.company) + "</h2><p>" + esc(job.aboutCompany) + "</p>" : "") +
        '<!-- AD SLOT: job-details MIDDLE --><div class="ad-slot" aria-label="Advertisement"><span>Advertisement</span></div>' +
        '<div class="apply-box"><h2>' + (expired ? "Applications are closed" : "Ready to apply?") + "</h2>" +
        "<p>" + (expired ? "The last date for this job has passed. Join our Telegram channel for new jobs." : "Always apply on the company's official website. We never charge any fee.") + "</p>" +
        (expired ? "" : '<a class="btn btn-primary btn-lg" href="' + esc(link) + '" target="_blank" rel="noopener noreferrer nofollow">Apply Now &rarr;</a>') +
        '<div class="social-cta"><a class="btn btn-tg" data-telegram href="' + esc(CONFIG.telegramUrl) + '" target="_blank" rel="noopener">Join Telegram</a>' +
        '<a class="btn btn-ig" data-instagram href="' + esc(CONFIG.instagramUrl) + '" target="_blank" rel="noopener">Follow on Instagram</a>' +
        '<a class="btn btn-yt" data-youtube href="' + esc(CONFIG.youtubeUrl) + '" target="_blank" rel="noopener">Subscribe on YouTube</a></div></div>' +
        '<div class="warn"><strong>Safety tip:</strong> Genuine companies never ask for money during recruitment. Do not make any payment, and always verify the official careers page before applying.</div>' +
        '</article><aside class="side">' +
        '<div class="panel"><h3>Share this job</h3><div class="share">' +
        '<a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(shareText + pageUrl) + '">WhatsApp</a>' +
        '<a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="https://t.me/share/url?url=' + encodeURIComponent(pageUrl) + "&text=" + encodeURIComponent(shareText) + '">Telegram</a>' +
        '<button class="btn btn-outline btn-sm" type="button" id="copy-link">Copy link</button></div></div>' +
        resourcesHTML() +
        '<!-- AD SLOT: job-details SIDEBAR --><div class="ad-slot" aria-label="Advertisement" style="min-height:250px"><span>Advertisement</span></div>' +
        "</aside></div>" +
        '<section class="related" id="related"></section>';

      root.innerHTML = html;
      initCommon(); // apply the config to the newly injected social links

      var copy = $("#copy-link");
      if (copy) copy.addEventListener("click", function () {
        var done = function () { copy.textContent = "Copied!"; setTimeout(function () { copy.textContent = "Copy link"; }, 1800); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(location.href).then(done);
        else { var t = document.createElement("textarea"); t.value = location.href; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); done(); } catch (e) {} document.body.removeChild(t); }
      });

      // Related jobs (internal linking)
      var rel = jobs.filter(function (j) {
        return j.id !== job.id && (j.tags || []).some(function (t) { return (job.tags || []).indexOf(t) !== -1; });
      });
      if (rel.length < 3) rel = rel.concat(jobs.filter(function (j) { return j.id !== job.id && rel.indexOf(j) === -1; }));
      rel = rel.slice(0, 3);
      if (rel.length) $("#related").innerHTML = '<div class="section-head"><h2>More jobs you may like</h2></div><div class="jobs-grid">' + rel.map(cardHTML).join("") + "</div>";
    }).catch(function () { loadError(root); });
  }

  /* ---------- Contact form (Formspree / mailto fallback) ---------- */
  function initContact() {
    var form = $("#contact-form");
    if (!form) return;
    form.addEventListener("submit", function (e) {
      var action = form.getAttribute("action") || "";
      if (action.indexOf("YOUR_FORM_ID") !== -1) {
        // Formspree is not set up -> open the mail app instead
        e.preventDefault();
        var n = form.elements["name"].value, em = form.elements["email"].value, sub = form.elements["subject"].value, msg = form.elements["message"].value;
        location.href = "mailto:" + CONFIG.email + "?subject=" + encodeURIComponent(sub || "Website enquiry") +
          "&body=" + encodeURIComponent("Name: " + n + "\nEmail: " + em + "\n\n" + msg);
      }
    });
  }



  /* ---------- Analytics events: apply, social, buy and subscribe clicks ---------- */
  function track(name, params) {
    try { if (typeof window.gtag === "function") window.gtag("event", name, params || {}); } catch (e) {}
  }
  function initTracking() {
    document.addEventListener("click", function (ev) {
      var a = ev.target && ev.target.closest ? ev.target.closest("a") : null;
      if (!a) return;
      try {
        if (a.closest(".apply-box") && a.classList.contains("btn-primary")) {
          var c = document.querySelector(".job-head .company");
          var h = document.querySelector("h1");
          var jid = document.querySelector(".info-grid .info:last-child strong");
          track("apply_click", { company: c ? c.textContent.trim() : "", role: h ? h.textContent.trim() : "", job_id: jid ? jid.textContent.trim() : "", page_path: location.pathname });
        } else if (a.hasAttribute("data-telegram") || a.hasAttribute("data-instagram") || a.hasAttribute("data-youtube")) {
          track("social_click", { network: a.hasAttribute("data-telegram") ? "telegram" : a.hasAttribute("data-instagram") ? "instagram" : "youtube", page_path: location.pathname });
        } else if (a.classList.contains("buy-btn") || a.closest(".hero-shop") || a.closest(".promo-box") || a.closest(".promo-pop")) {
          track("buy_click", { place: a.closest(".hero-shop") ? "home_card" : a.closest(".promo-pop") ? "popup" : a.closest(".promo-box") ? "promo_box" : "product_page", page_path: location.pathname });
        }
      } catch (e) {}
    });
  }

  /* ---------- Optional email job alerts (form, slots and slide-in) ---------- */
  function subOn() { return !!(CONFIG.emailAlerts && CONFIG.emailAlerts.action); }
  function isSubscribed() { try { return localStorage.getItem("mnc_subscribed") === "1"; } catch (e) { return false; } }
  function subFormHtml(compact) {
    return '<form class="sub-form" novalidate>' +
      '<input class="sub-email" type="email" required autocomplete="email" placeholder="Your email address" aria-label="Email address">' +
      '<input class="sub-hp" type="text" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px">' +
      '<label class="sub-consent"><input type="checkbox" required> I agree to get job alert emails from ' + CONFIG.siteName + '. I can unsubscribe any time.</label>' +
      '<button class="btn btn-primary" type="submit">Get job alerts</button>' +
      '<p class="sub-msg" role="status" aria-live="polite"></p></form>';
  }
  function bindSubForm(form) {
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var msg = form.querySelector(".sub-msg");
      var email = form.querySelector(".sub-email").value.trim();
      var ok = form.querySelector(".sub-consent input").checked;
      if (form.querySelector(".sub-hp").value) return;
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { msg.textContent = "Please enter a valid email address."; return; }
      if (!ok) { msg.textContent = "Please tick the box to agree."; return; }
      var c = CONFIG.emailAlerts, fd = new FormData();
      fd.append(c.emailField || "EMAIL", email);
      Object.keys(c.extra || {}).forEach(function (k) { fd.append(k, c.extra[k]); });
      msg.textContent = "Please wait...";
      fetch(c.action, { method: "POST", mode: "no-cors", body: fd }).then(function () {
        msg.textContent = "Thank you! Please check your email and confirm your subscription (also check the spam folder).";
        form.querySelector(".sub-email").value = "";
        try { localStorage.setItem("mnc_subscribed", "1"); } catch (e) {}
        track("generate_lead", { method: "email_alerts", page_path: location.pathname });
        var pop = document.querySelector(".sub-pop"); if (pop) setTimeout(function () { if (pop.parentNode) pop.parentNode.removeChild(pop); }, 6000);
      }).catch(function () { msg.textContent = "Sorry, something went wrong. Please try again later."; });
    });
  }
  function initSubscribe() {
    if (!subOn()) return;
    var slots = document.querySelectorAll(".sub-slot");
    for (var i = 0; i < slots.length; i++) {
      if (isSubscribed()) { slots[i].style.display = "none"; continue; }
      slots[i].innerHTML = '<div class="sub-box"><strong>Get new MNC job alerts on email</strong><p>Free. No spam. One email when new jobs are posted.</p>' + subFormHtml() + '</div>';
      bindSubForm(slots[i].querySelector("form"));
    }
  }
  /* returns true if the email slide-in was scheduled (so the PDF popup is skipped) */
  function initSubPopup() {
    if (!subOn() || isSubscribed()) return false;
    var path = location.pathname;
    if (/sql-interview-questions-pdf|refund-policy|resume-builder|tools|sql-practice-quiz|resume-keyword-matcher|salary-hike-calculator|contact|privacy/.test(path)) return false;
    var KEY = "mnc_subpop_seen";
    try { var t = parseInt(localStorage.getItem(KEY) || "0", 10); if (t && Date.now() - t < 7 * 86400000) return false; } catch (e) {}
    setTimeout(function () {
      if (isSubscribed()) return;
      var box = document.createElement("div");
      box.className = "promo-pop sub-pop";
      box.setAttribute("role", "complementary");
      box.innerHTML = '<button class="x" type="button" aria-label="Close">&times;</button><strong>Get free job alerts on email</strong><p>New MNC fresher jobs in your inbox. Optional, unsubscribe any time.</p>' + subFormHtml();
      function close() { try { localStorage.setItem(KEY, String(Date.now())); } catch (e) {} if (box.parentNode) box.parentNode.removeChild(box); }
      document.body.appendChild(box);
      box.querySelector(".x").addEventListener("click", close);
      bindSubForm(box.querySelector("form"));
    }, 15000);
    return true;
  }

  /* Small dismissible slide-in promo for the PDF (not on job pages, product or refund pages). Shown once per 7 days. */
  function initPromo() {
    if (initSubPopup()) return;
    var path = location.pathname;
    if (/\/jobs\//.test(path) || /sql-interview-questions-pdf|refund-policy|resume-builder|tools|sql-practice-quiz|resume-keyword-matcher|salary-hike-calculator|contact|privacy/.test(path)) return;
    var KEY = "mnc_promo_seen";
    try { var t = parseInt(localStorage.getItem(KEY) || "0", 10); if (t && Date.now() - t < 7 * 86400000) return; } catch (e) {}
    var inGuides = /\/guides\//.test(path);
    var url = (inGuides ? "../" : "") + "sql-interview-questions-pdf.html";
    setTimeout(function () {
      var box = document.createElement("div");
      box.className = "promo-pop";
      box.setAttribute("role", "complementary");
      box.innerHTML = '<button class="x" type="button" aria-label="Close">&times;</button><strong>332 SQL Interview Questions (PDF)</strong><p>Tested answers with explanations. 10 free samples inside. Only \u20B999.</p><a class="btn btn-primary" href="' + url + '">See what is inside</a>';
      function close() { try { localStorage.setItem(KEY, String(Date.now())); } catch (e) {} if (box.parentNode) box.parentNode.removeChild(box); }
      box.querySelector(".x").addEventListener("click", close);
      box.querySelector("a").addEventListener("click", close);
      document.body.appendChild(box);
    }, 12000);
  }

  document.addEventListener("DOMContentLoaded", function () {
    initCommon();
    initHome();
    initDetails();
    initContact();
    initTracking();
    initSubscribe();
    initPromo();
    initSave(document);
  });
})();
