#!/usr/bin/env python3
"""
MNC JobsHub - static site generator (no dependencies, Python 3.8+).

Run:  python3 build.py

Reads:   jobs.json, src/site.json, src/categories.json, src/guides/*.html
Writes:  jobs/<id>.html          one static page per job
         <category>.html         landing pages (only when at least one job matches)
         guides/*.html           guide articles and guides/index.html
         sitemap.xml             always in sync with the pages above
         index.html (marker blocks) and the footer "Popular searches" list on hand-written pages
"""
import glob
import html
import json
import os
import re
from datetime import date, datetime
from urllib.parse import quote, urlparse

ROOT = os.path.dirname(os.path.abspath(__file__))
TODAY = date.today()


def P(*parts):
    return os.path.join(ROOT, *parts)


def read_json(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


def esc(s):
    return html.escape("" if s is None else str(s), quote=True)


SITE = read_json(P("src", "site.json"))
BASE = SITE["siteUrl"].rstrip("/")
NAME = SITE["name"]
NEW_DAYS = int(SITE.get("newBadgeDays", 3))

# ------------------------------------------------------------------ dates
def pdate(s):
    try:
        return datetime.strptime(str(s), "%Y-%m-%d").date()
    except Exception:
        return None


def fmt(s):
    d = pdate(s)
    return "%d %s" % (d.day, d.strftime("%b %Y")) if d else ""


def is_expired(j):
    d = pdate(j.get("lastDate"))
    return bool(d and d < TODAY)


def is_new(j):
    d = pdate(j.get("postedOn"))
    return bool(d and 0 <= (TODAY - d).days <= NEW_DAYS)


# ------------------------------------------------------------------ company logo (same rules as assets/app.js)
LOGO_BLOCKED = [
    "myworkdayjobs.com", "workday.com", "greenhouse.io", "lever.co", "smartrecruiters.com", "icims.com",
    "taleo.net", "oraclecloud.com", "successfactors.com", "successfactors.eu", "ashbyhq.com", "bamboohr.com",
    "jobvite.com", "breezy.hr", "recruitee.com", "workable.com", "linkedin.com", "naukri.com", "indeed.com",
    "glassdoor.com", "instahyre.com", "wellfound.com", "unstop.com", "internshala.com", "foundit.in",
    "shine.com", "t.me", "bit.ly", "tinyurl.com", "linktr.ee", "forms.gle", "docs.google.com", "airtable.com",
    "typeform.com",
]
SECOND_LEVEL = {"co", "com", "org", "net", "gov", "edu", "ac"}


def root_domain(host):
    parts = host.lower().replace("www.", "", 1).split(".")
    if len(parts) <= 2:
        return ".".join(parts)
    if len(parts[-1]) == 2 and parts[-2] in SECOND_LEVEL:
        return ".".join(parts[-3:])
    return ".".join(parts[-2:])


def company_domain(j):
    explicit = j.get("website") or j.get("domain")
    src = explicit or j.get("applyLink")
    if not src:
        return ""
    if not re.match(r"^https?://", src, re.I):
        src = "https://" + src
    try:
        host = (urlparse(src).hostname or "").lower()
    except Exception:
        return ""
    if not host:
        return ""
    if not explicit and any(host == b or host.endswith("." + b) for b in LOGO_BLOCKED):
        return ""
    return root_domain(host)


def logo_html(j, prefix):
    initial = esc(str(j["company"])[:1].upper())
    custom = j.get("logo") or ""
    src, domain = "", ""
    if custom:
        src = custom if re.match(r"^https?://", custom) else prefix + custom.lstrip("/")
    else:
        domain = company_domain(j)
        if domain:
            src = "https://www.google.com/s2/favicons?sz=128&domain=" + quote(domain)
    if src:
        inner = ('<img class="logo-img" src="%s" alt="" width="46" height="46" loading="lazy" decoding="async" '
                 'referrerpolicy="no-referrer" data-domain="%s" data-step="0">' % (esc(src), esc(domain)))
    else:
        inner = initial
    return '<span class="logo-chip" data-initial="%s" aria-hidden="true">%s</span>' % (initial, inner)


# ------------------------------------------------------------------ data
def load_jobs():
    raw = read_json(P("jobs.json"))
    jobs = raw if isinstance(raw, list) else raw.get("jobs", [])
    jobs = [j for j in jobs if j.get("id") and j.get("role") and j.get("company")]
    ids = [j["id"] for j in jobs]
    dup = {i for i in ids if ids.count(i) > 1}
    if dup:
        raise SystemExit("Duplicate job ids in jobs.json: %s" % ", ".join(sorted(dup)))
    for j in jobs:
        if not re.match(r"^[a-z0-9][a-z0-9\-]*$", j["id"]):
            raise SystemExit("Job id must be lowercase letters, numbers and hyphens only: %s" % j["id"])
    # Keep the order of jobs.json: the first job in the file is shown first everywhere.
    return jobs


JOBS = load_jobs()
CATS = read_json(P("src", "categories.json"))


def cat_matches(cat, j):
    # Category and city pages are India-focused: jobs outside India (optional "country" field) are left out.
    if str(j.get("country", "IN")).upper() != "IN":
        return False
    m = cat.get("match", {})
    if any(t in j.get("tags", []) for t in m.get("tags", [])):
        return True
    skills = [s.lower() for s in j.get("skills", [])]
    if any(s.lower() in skills for s in m.get("skills", [])):
        return True
    if m.get("location_regex") and re.search(m["location_regex"], j.get("location", ""), re.I):
        return True
    if m.get("role_regex") and re.search(m["role_regex"], j.get("role", ""), re.I):
        return True
    return False


for c in CATS:
    c["jobs"] = [j for j in JOBS if cat_matches(c, j)]
LIVE_CATS = [c for c in CATS if c["jobs"]]


def cats_for(j):
    return [c for c in LIVE_CATS if j in c["jobs"]]


# ------------------------------------------------------------------ company pages
def slugify(text):
    t = text.lower().replace("&", " and ")
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")


def build_companies():
    """Group India jobs by company, in the order of jobs.json (newest company first)."""
    groups, order = {}, []
    for j in JOBS:
        if str(j.get("country", "IN")).upper() != "IN":
            continue
        key = j["company"].strip().lower()
        if key not in groups:
            groups[key] = {"name": j["company"].strip(), "jobs": []}
            order.append(key)
        groups[key]["jobs"].append(j)
    cat_slugs = {c["slug"] for c in CATS}
    out = []
    for k in order:
        g = groups[k]
        g["slug"] = slugify(g["name"]) + "-jobs"
        if g["slug"] in cat_slugs or not slugify(g["name"]):
            continue
        out.append(g)
    return out


COMPANIES = build_companies()
COMPANY_BY_NAME = {g["name"].lower(): g for g in COMPANIES}


def company_of(j):
    return COMPANY_BY_NAME.get(j["company"].strip().lower())


def build_company_page(g):
    prefix = ""
    name = g["name"]
    jobs = g["jobs"]
    n = len(jobs)
    fresh = [j for j in jobs if "Fresher" in j.get("tags", []) or "Internship" in j.get("tags", [])]
    path = g["slug"] + ".html"
    base_title = "%s Jobs in India for Freshers & Experienced" % name if fresh else "%s Jobs in India - Openings & Apply Links" % name
    title = short_title(base_title)
    if len(title) > 65:
        title = short_title("%s Jobs in India - Apply Links" % name)
    roles = []
    for j in jobs:
        if j["role"] not in roles:
            roles.append(j["role"])
    cities = []
    for j in jobs:
        for c in str(j.get("location", "")).split(","):
            c = c.strip()
            if c and c not in cities and len(c) < 40:
                cities.append(c)
    desc = "%s jobs in India: %d current opening%s including %s. Check eligibility, location and official apply links on %s." % (
        name, n, "" if n == 1 else "s", ", ".join(roles[:2]), NAME)
    desc = desc if len(desc) <= 158 else desc[:155].rstrip() + "..."
    about = next((j["aboutCompany"] for j in jobs if j.get("aboutCompany")), "")
    p1 = "%s currently has %d job opening%s listed on %s. Roles include %s." % (
        name, n, "" if n == 1 else "s", NAME, ", ".join(roles[:6]))
    if cities:
        p1 += " Locations: %s." % ", ".join(cities[:8])
    p2 = about
    p3 = ("%d of these openings are open to freshers or interns; the others ask for work experience. " % len(fresh) if fresh
          else "These openings ask for work experience. ") + "Every job page links to the official application page, and we never charge any fee."
    intro = "".join("<p>%s</p>" % esc(p) for p in (p1, p2, p3) if p)
    if fresh:
        fa = "Yes. Current fresher or intern openings: %s. Check the batch and eligibility on each job page before applying." % "; ".join(
            "%s (%s)" % (j["role"], str(j.get("location", "India"))) for j in fresh[:4])
    else:
        fa = "We do not list a fresher-specific %s opening right now. The roles above ask for experience. Join our Telegram channel to get new %s fresher openings as soon as they are posted." % (name, name)
    faq_items = [
        ("Is %s hiring freshers?" % name, fa),
        ("Where are the %s jobs located?" % name, ("Current openings are in %s." % ", ".join(cities[:8])) if cities else "Locations are shown on each job page."),
        ("How do I apply for %s jobs?" % name, "Open the job page, read the eligibility, and use the Apply button, which goes to the official application page. Never pay money to anyone for a job."),
    ]
    faq = "".join('<details class="faq"><summary>%s</summary><p>%s</p></details>' % (esc(q), esc(a)) for q, a in faq_items)
    others = [o for o in COMPANIES if o is not g][:12]
    chips = "".join('<a class="chip" href="%s.html">%s Jobs</a>' % (o["slug"], esc(o["name"])) for o in others)
    cards = "".join(card(j, prefix) for j in jobs)
    h1 = "%s Jobs in India" % name
    crumbs_ld = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Home", "item": BASE + "/"},
        {"@type": "ListItem", "position": 2, "name": h1, "item": BASE + "/" + path}]}
    hero = "%d open role%s%s. Official apply links, eligibility and location." % (
        n, "" if n == 1 else "s", (", %d for freshers/interns" % len(fresh)) if fresh else "")
    main = """  <main id="main">
    <section class="page-hero"><div class="container"><h1>{h1}</h1><p>{hero}</p></div></section>
    <div class="container section">
      <div class="breadcrumb" style="margin-top:0"><a href="index.html">Home</a> &rsaquo; {h1}</div>
      <div class="section-head"><h2>Latest {name} openings</h2><span class="count">{n} {word}</span></div>
      <div class="jobs-grid">{cards}</div>
      {ad}
      <div class="panel prose" style="max-width:none">
        {intro}
        <h2>Frequently asked questions</h2>
        {faq}
        <h2>Jobs at other companies</h2>
        <div class="filters">{chips}</div>
      </div>
    </div>
  </main>
""".format(h1=esc(h1), hero=esc(hero), name=esc(name), n=n, word="job found" if n == 1 else "jobs found",
           cards=cards, ad=AD % "company middle", intro=intro, faq=faq, chips=chips)
    page = head(prefix, title, desc, path, "website", ld(crumbs_ld)) + "<body>\n" + header(prefix) + main + footer(prefix)
    write(P(path), page)


# ------------------------------------------------------------------ paid PDF product (optional: "product" in src/site.json)
PRODUCT = SITE.get("product")
SAMPLES = read_json(P("src", "sql-sample.json")) if (PRODUCT and os.path.exists(P("src", "sql-sample.json"))) else []


def product_url(prefix):
    return "%s%s.html" % (prefix, PRODUCT["slug"])


def promo_box(prefix):
    if not PRODUCT:
        return ""
    return ('<div class="promo-box"><div><strong>%s</strong><p>%d questions, %d pages, tested answers with explanations. Instant download for '
            '&#8377;%s.</p></div><a class="btn btn-primary" href="%s">See what is inside</a></div>') % (
        esc(PRODUCT["name"]), PRODUCT["questions"], PRODUCT["pages"], esc(PRODUCT["price"]), product_url(prefix))


HERO_CSS = '.hero-grid{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:28px;align-items:start}.hero-shop{background:#fff;color:var(--ink);border-radius:var(--radius);padding:18px 20px;box-shadow:0 12px 32px rgba(0,0,0,.25);border-top:5px solid var(--orange)}.hero-shop h2{font-size:1.15rem;margin:10px 0 4px;color:var(--blue-900)}.hero-shop p{color:var(--muted);font-size:.9rem;margin:0}.hero-shop .shop-badge{display:inline-block;background:#dcfce7;color:#166534;border-radius:999px;padding:3px 10px;font-size:.78rem;font-weight:700}.hero-shop .shop-price{font-size:2rem;font-weight:800;color:var(--blue-900);margin:10px 0}.hero-shop .shop-price small{font-size:.8rem;font-weight:500;color:var(--muted)}.hero-shop .btn{display:block;text-align:center}.hero-shop .shop-note{font-size:.78rem;margin-top:10px}@media(max-width:820px){.hero-grid{grid-template-columns:minmax(0,1fr)}.hero-cta{flex-wrap:wrap}}'


def hero_shop(prefix):
    if not PRODUCT:
        return ""
    return ('<style>%s</style>' % HERO_CSS) + ('<aside class="hero-shop" aria-label="Secure PDF shop"><span class="shop-badge">&#128274; Secure checkout</span>'
            '<h2>%s</h2><p>%d questions &middot; %d pages &middot; tested answers</p>'
            '<div class="shop-price">&#8377;%s <small>one-time</small></div>'
            '<a class="btn btn-primary btn-lg" href="%s">See inside &amp; buy</a>'
            '<p class="shop-note">10 free samples &middot; Instant download &middot; Payment by Instamojo</p></aside>') % (
        esc(PRODUCT["short"]), PRODUCT["questions"], PRODUCT["pages"], esc(PRODUCT["price"]), product_url(prefix))


def build_product_page():
    if not PRODUCT:
        return
    prefix = ""
    pr = PRODUCT
    path = pr["slug"] + ".html"
    title = "SQL Interview Questions PDF - %d Questions with Answers" % pr["questions"]
    title = short_title(title)
    desc = ("Download %d SQL interview questions with tested answers and explanations (%d-page PDF) for data analyst and data engineer "
            "interviews. Beginner to advanced. Instant download, Rs %s.") % (pr["questions"], pr["pages"], pr["price"])
    topics = "".join("<tr><td>%s</td><td>%d questions</td></tr>" % (esc(t), n) for t, n in pr["topics"])
    samples = "".join(
        '<details class="faq"><summary>Free sample %d: %s</summary><p><span class="tag">%s</span> <span class="tag">%s</span></p>'
        '<pre><code>%s</code></pre><p><strong>Why it works.</strong> %s</p></details>' % (
            i, esc(s_["q"]), esc(s_["topic"]), esc(s_["level"]), esc(s_["sql"]), esc(s_["why"]))
        for i, s_ in enumerate(SAMPLES, 1))
    faq_items = [
        ("How do I get the PDF after paying?", "Payment is handled by Instamojo. After a successful payment you can download the PDF right away from the confirmation page."),
        ("Which SQL database do the answers use?", "The answers are written in PostgreSQL-style SQL. Many of them also work on MySQL 8, SQL Server and Oracle, but some functions (dates and strings, for example) need small changes on other databases."),
        ("Were the answers tested?", "Yes. Every answer was run on a sample database and the results were checked. The book lists the sample tables so you can practise on your own system."),
        ("Is this for freshers?", "Yes. The book goes from beginner to advanced, so it suits freshers as well as people preparing for experienced roles."),
        ("Can I get a refund?", "Please read the Refund and Terms page. In short, a refund is given only if the file cannot be downloaded or is damaged."),
        ("Can I share the PDF with friends?", "No. The PDF is for your personal use only. Please do not share, resell or upload it."),
    ]
    faq = "".join('<details class="faq"><summary>%s</summary><p>%s</p></details>' % (esc(q), esc(a)) for q, a in faq_items)
    faq_ld = {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
        {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faq_items]}
    prod_ld = {"@context": "https://schema.org", "@type": "Product", "name": pr["name"], "description": desc,
               "image": BASE + "/assets/og-image.png", "brand": {"@type": "Brand", "name": NAME},
               "offers": {"@type": "Offer", "url": BASE + "/" + path, "priceCurrency": "INR", "price": pr["price"],
                          "availability": "https://schema.org/InStock"}}
    crumbs_ld = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Home", "item": BASE + "/"},
        {"@type": "ListItem", "position": 2, "name": pr["short"], "item": BASE + "/" + path}]}
    buy = ('<a class="btn btn-primary btn-lg buy-btn" href="%s" target="_blank" rel="noopener nofollow">Buy now for &#8377;%s</a>' % (
        esc(pr["buyUrl"]), esc(pr["price"])))
    main = """  <main id="main">
    <section class="page-hero"><div class="container"><h1>{name}</h1><p>Practice-ready SQL for data analyst and data engineer interviews. Instant download after payment.</p></div></section>
    <div class="container section">
      <div class="breadcrumb" style="margin-top:0"><a href="index.html">Home</a> &rsaquo; {short}</div>
      <div class="pdf-layout">
        <div class="pdf-main">
          <div class="panel prose" style="max-width:none">
            <h2>What you get</h2>
            <ul>
              <li><strong>{q} questions</strong> with working answers, from beginner to advanced, in a {pages}-page PDF.</li>
              <li>A short <strong>"Why it works"</strong> explanation for every answer, so you can explain your thinking in an interview.</li>
              <li>Answers <strong>tested on a sample database</strong>. The sample tables are listed in the book so you can practise.</li>
              <li>Tips where MySQL or SQL Server syntax is different.</li>
            </ul>
            <h2>What is inside</h2>
            <table class="tbl-simple"><tbody>{topics}</tbody></table>
            <h2>Try before you buy: 10 free questions</h2>
            <p>Open any question below to see the full answer and explanation. The paid PDF has {q} questions like these.</p>
            {samples}
            <h2>Who is this for?</h2>
            <p>Freshers and job seekers preparing for data analyst, business analyst and data engineer interviews, and anyone who wants to practise SQL with real interview-style questions. The PDF is a study aid and does not guarantee any interview call or job.</p>
            <h2>Frequently asked questions</h2>
            {faq}
          </div>
        </div>
        <aside class="pdf-side">
          <div class="panel buy-card">
            <div class="price">&#8377;{price}</div>
            <p class="muted">One-time payment. Instant PDF download.</p>
            <ul class="tick">
              <li>{q} questions with answers</li>
              <li>{pages} pages, beginner to advanced</li>
              <li>Every answer explained and tested</li>
            </ul>
            {buy}
            <p class="muted small">Secure checkout by Instamojo. Please read the <a href="refund-policy.html">Refund and Terms</a> before buying.</p>
            <p class="muted small">Questions? <a data-email href="mailto:{email}">{email}</a></p>
          </div>
        </aside>
      </div>
    </div>
  </main>
""".format(name=esc(pr["name"]), short=esc(pr["short"]), q=pr["questions"], pages=pr["pages"], price=esc(pr["price"]),
           topics=topics, samples=samples, faq=faq, buy=buy, email=esc(SITE["email"]))
    page = head(prefix, title, desc, path, "website", ld(prod_ld) + "\n  " + ld(faq_ld) + "\n  " + ld(crumbs_ld)) + "<body>\n" + header(prefix) + main + footer(prefix)
    write(P(path), page)


def build_policy_page():
    if not PRODUCT:
        return
    prefix = ""
    pr = PRODUCT
    path = "refund-policy.html"
    title = short_title("Refund Policy and Terms of Sale")
    desc = "Refund policy, delivery details and terms of sale for the %s sold on %s." % (pr["short"], NAME)
    crumbs_ld = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Home", "item": BASE + "/"},
        {"@type": "ListItem", "position": 2, "name": "Refund and Terms", "item": BASE + "/" + path}]}
    main = """  <main id="main">
    <section class="page-hero"><div class="container"><h1>Refund Policy &amp; Terms of Sale</h1><p>Please read this before you buy a digital product from {n}.</p></div></section>
    <div class="container section">
      <article class="prose panel">
        <p class="updated">Last updated: December 1, 2026</p>
        <h2>1. What we sell</h2>
        <p>We sell the digital product <a href="{purl}">{pname}</a>. It is a PDF file for personal study. It is not a physical product, and nothing is shipped.</p>
        <h2>2. Price and payment</h2>
        <p>The price shown on the product page ({rs}{price}) is the price of the product. Payment is processed securely by Instamojo. We do not see or store your card, UPI or bank details.</p>
        <h2>3. Delivery</h2>
        <p>After a successful payment, you can download the PDF from the payment confirmation page. Please save the file on your device. If you cannot download it, write to us at <a data-email href="mailto:{em}">{em}</a> with your payment details and we will help you.</p>
        <h2>4. Refund policy</h2>
        <p>Because this is a digital product that you can download immediately, <strong>we do not give refunds after the file has been downloaded successfully</strong>, or if you simply change your mind. We give a refund in these cases:</p>
        <ul>
          <li>The file could not be downloaded and we were not able to fix the problem.</li>
          <li>The file is damaged or does not open, and we were not able to send you a working copy.</li>
          <li>You were charged more than once for the same product.</li>
        </ul>
        <p>To ask for a refund, email <a data-email href="mailto:{em}">{em}</a> within <strong>7 days</strong> of your payment with your name, the email or phone used for payment, and a short description of the problem. We reply within 2 working days. Approved refunds are sent to the original payment method, and the time taken depends on your bank or payment provider.</p>
        <h2>5. Personal use only</h2>
        <p>The PDF is for your personal learning. Please do not share, resell, copy or upload it to any website, group or channel. Copyright of the PDF belongs to {n}.</p>
        <h2>6. No guarantee</h2>
        <p>The PDF is a study aid. We do not guarantee any interview call, selection or job. The company names mentioned describe the kind of interviews this practice is meant for, and {n} is not affiliated with any company named.</p>
        <h2>7. Support and changes</h2>
        <p>For any question, <a href="contact.html">contact us</a>. We may update this page from time to time, and the date above will change.</p>
        <p>See also our <a href="privacy-policy.html">Privacy Policy &amp; Disclaimer</a>.</p>
      </article>
    </div>
  </main>
""".format(n=esc(NAME), purl=product_url(prefix), pname=esc(pr["name"]), rs="&#8377;", price=esc(pr["price"]), em=esc(SITE["email"]))
    page = head(prefix, title, desc, path, "website", ld(crumbs_ld)) + "<body>\n" + header(prefix) + main + footer(prefix)
    write(P(path), page)


# ------------------------------------------------------------------ resume builder
def build_resume_page():
    prefix = ""
    path = "resume-builder.html"
    title = "Free ATS Resume Builder: 25 Templates, PDF Download"
    desc = "Build an ATS-friendly resume free with 25 single-column templates for freshers and experienced candidates. No signup. Your data stays in your browser. Download as PDF."
    faqs = [
        ("What makes a resume ATS-friendly?", "A single column, standard headings (Summary, Skills, Work Experience, Education), real selectable text, common fonts and no tables, images or icons. All templates here follow these rules."),
        ("Is this resume builder free?", "Yes. It is free, with no signup and no watermark."),
        ("Is my data safe?", "Your details are processed in your browser only. We do not upload or store your resume on any server. It is saved on your own device so you can come back later."),
        ("How do I download the PDF?", "Click Download PDF, then choose Save as PDF as the printer in the print window. Turn off headers and footers for a clean file. The text in the PDF stays selectable, so applicant tracking systems can read it."),
        ("Which template should a fresher use?", "Choose a Fresher template. They put Education before Experience and keep projects and skills prominent. Keep it to one page."),
        ("Can I use this resume for jobs listed on this site?", "Yes. Use the same keywords that appear in the job description, such as tools and skills, in your Skills and Experience sections."),
    ]
    ld_obj = [{"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Home", "item": BASE + "/"},
        {"@type": "ListItem", "position": 2, "name": "Resume Builder", "item": BASE + "/" + path}]},
        {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faqs]},
        {"@context": "https://schema.org", "@type": "WebApplication", "name": "Free ATS Resume Builder", "url": BASE + "/" + path,
         "applicationCategory": "BusinessApplication", "operatingSystem": "Any", "offers": {"@type": "Offer", "price": "0", "priceCurrency": "INR"}}]
    extra = '<link rel="stylesheet" href="assets/resume.css">\n  <script src="assets/resume.js" defer></script>\n  ' + "\n  ".join(ld(o) for o in ld_obj)
    faq_html = "".join("<details><summary>%s</summary><p>%s</p></details>" % (esc(q), esc(a)) for q, a in faqs)
    main = """  <main id="main">
    <section class="page-hero"><div class="container"><h1>Free ATS Resume Builder</h1><p>Pick one of 25 ATS-friendly templates, fill in your details and download a clean PDF. No signup. Your data stays in your browser.</p></div></section>
    <div class="container section">
      <h2>1. Choose a template</h2>
      <div id="tpl-bar" class="tpl-bar"></div>
      <div id="tpl-grid" class="tpl-grid"></div>
      <h2 style="margin-top:28px">2. Fill in your details</h2>
      <div class="rb-wrap">
        <div id="rb-form" class="rb-form"></div>
        <aside class="rb-side">
          <div class="rb-bar">
            <button type="button" id="rb-pdf" class="btn btn-primary">Download PDF</button>
            <button type="button" id="rb-copy" class="btn">Copy as plain text</button>
            <button type="button" id="rb-sample" class="btn">Reset sample</button>
            <button type="button" id="rb-clear" class="btn">Clear all</button>
          </div>
          <div id="rb-stage" class="rb-stage"><div id="rb-paper" class="rb-paper"></div></div>
          <p class="muted small">Tip: in the print window choose &quot;Save as PDF&quot; and switch off &quot;Headers and footers&quot;.</p>
        </aside>
      </div>
      <article class="prose panel" style="margin-top:28px">
        <h2>ATS resume checklist</h2>
        <ul>
          <li>Use one column and standard headings. Applicant tracking systems read top to bottom.</li>
          <li>Copy keywords from the job description into your Skills and Experience.</li>
          <li>Write results with numbers, for example &quot;cut report time by 40 percent&quot;.</li>
          <li>Keep a fresher resume to one page. Put Education first if you have little experience.</li>
          <li>Save as PDF with a simple file name like <em>Your-Name-Resume.pdf</em>.</li>
          <li>Skip photos, icons, tables and text boxes. They can scramble the text when parsed.</li>
        </ul>
        <p>Read our guide: <a href="guides/how-to-improve-resume-ats-score.html">How to improve your resume ATS score</a>. Then find a role on the <a href="index.html">latest jobs</a> page.</p>
        <h2>Frequently asked questions</h2>
        <div class="faq">{faq}</div>
      </article>
    </div>
  </main>
""".replace("{faq}", faq_html)
    page = head(prefix, title, desc, path, "website", extra) + "<body>\n" + header(prefix) + main + footer(prefix)
    write(P(path), page)


# ------------------------------------------------------------------ free tools and quiz
TOOL_LIST = [
    ("resume-builder.html", "Free ATS Resume Builder", "25 single-column templates. Download as PDF."),
    ("sql-practice-quiz.html", "SQL Practice Quiz", "43 interview MCQs with explanations and a daily challenge."),
    ("resume-keyword-matcher.html", "Resume Keyword Matcher", "Compare your resume with a job description."),
    ("salary-hike-calculator.html", "Salary Hike and Notice Period Calculator", "New CTC, hike percentage and last working day."),
]


def tools_strip(prefix):
    links = "".join('<a class="tool-link" href="%s%s"><strong>%s</strong><small>%s</small></a>' % (prefix, h, esc(t), esc(d)) for h, t, d in TOOL_LIST)
    return '<section class="section" id="tools"><div class="section-head"><h2>Free Tools for Job Seekers</h2></div><div class="tool-grid">%s</div></section>' % links


def tool_page(path, title, desc, h1, lead, inner, faqs, scripts="", extra_head="", active="tools"):
    prefix = ""
    url = BASE + "/" + path
    ld_obj = [{"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Home", "item": BASE + "/"},
        {"@type": "ListItem", "position": 2, "name": "Free Tools", "item": BASE + "/tools.html"},
        {"@type": "ListItem", "position": 3, "name": h1, "item": url}]}]
    if faqs:
        ld_obj.append({"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faqs]})
    extra = extra_head + "\n  ".join(ld(o) for o in ld_obj)
    faq_html = ('<h2>Frequently asked questions</h2><div class="faq">%s</div>' % "".join(
        "<details><summary>%s</summary><p>%s</p></details>" % (esc(q), esc(a)) for q, a in faqs)) if faqs else ""
    others = "".join('<a class="tool-link" href="%s"><strong>%s</strong><small>%s</small></a>' % (h, esc(t), esc(d)) for h, t, d in TOOL_LIST if h != path)
    main = ('  <main id="main">\n    <section class="page-hero"><div class="container"><h1>%s</h1><p>%s</p></div></section>\n'
            '    <div class="container section">%s<article class="prose panel" style="margin-top:24px">%s</article>'
            '<h2 style="margin-top:28px">More free tools</h2><div class="tool-grid">%s</div></div>\n  </main>\n') % (esc(h1), esc(lead), inner, faq_html, others)
    page = head(prefix, title, desc, path, "website", extra) + "<body>\n" + header(prefix, active) + main + footer(prefix).replace(
        '<script src="assets/app.js" defer></script>', scripts + '<script src="assets/app.js" defer></script>', 1)
    write(P(path), page)


def build_tools_pages():
    # hub
    links = "".join('<a class="tool-link" href="%s"><strong>%s</strong><small>%s</small></a>' % (h, esc(t), esc(d)) for h, t, d in TOOL_LIST)
    hub_faq = [("Are these tools free?", "Yes. All tools are free to use, with no signup."),
               ("Is my data stored on your server?", "No. Everything you type stays in your browser. Quiz scores and resume drafts are saved only on your own device.")]
    tool_page("tools.html", "Free Career Tools for Job Seekers in India", "Free ATS resume builder, SQL practice quiz, resume keyword matcher and salary hike calculator. No signup needed.",
              "Free Career Tools", "Practise, build your resume and plan your next job move. No signup, no payment.",
              '<div class="tool-grid">%s</div>' % links, hub_faq, active="tools")

    # SQL quiz
    quiz = read_json(P("src", "sql-quiz.json"))
    topics = []
    for q in quiz:
        if q["topic"] not in topics:
            topics.append(q["topic"])
    pdf_js = ""
    if PRODUCT:
        pdf_js = '<script>window.__QUIZ_PDF=%s;</script>' % json.dumps({"url": product_url(""), "name": PRODUCT["name"]})
    data = json.dumps(quiz, ensure_ascii=False).replace("</", "<\\/")
    inner = ('<div id="quiz-app"><p class="muted">Loading the quiz...</p></div><noscript><div class="notice">Please enable JavaScript to use the quiz.</div></noscript>'
             '<script type="application/json" id="quiz-data">%s</script>%s') % (data, pdf_js)
    faqs = [("How many questions are in the quiz?", "There are %d multiple choice SQL questions on %s. The daily challenge picks 10 of them." % (len(quiz), ", ".join(t.lower() for t in topics))),
            ("Do I see the answers?", "Yes. After each question you see whether you were right and a short explanation."),
            ("Is my score saved?", "Your scores and weak topics are saved only in this browser. We do not collect them."),
            ("Is this enough to clear a fresher SQL interview?", "It covers the most common basics. For SQL interviews also practise writing queries on real data, especially joins, GROUP BY and window functions.")]
    tool_page("sql-practice-quiz.html", "Free SQL Interview Quiz: %d MCQs with Answers" % len(quiz),
              "Practise SQL interview questions free. %d multiple choice questions on joins, GROUP BY, subqueries and window functions, with explanations and a daily challenge." % len(quiz),
              "Free SQL Practice Quiz", "Test yourself with %d SQL interview questions. See your score, weak topics and explanations." % len(quiz),
              inner, faqs, scripts='<script src="assets/quiz.js" defer></script>\n  ')

    # keyword matcher
    km = ('<div class="two-col"><div class="tool-card"><label for="km-jd">1. Paste the job description</label><textarea id="km-jd" placeholder="Paste the full job description here"></textarea></div>'
          '<div class="tool-card"><label for="km-cv">2. Paste your resume text</label><textarea id="km-cv" placeholder="Paste your resume text here"></textarea></div></div>'
          '<button type="button" id="km-run" class="btn btn-primary btn-lg">Compare</button><div id="km-out" class="tool-card tool-out" aria-live="polite">Your result will appear here.</div>')
    kfaq = [("How does the matcher work?", "It looks for common skill keywords in the job description and checks whether the same words appear in your resume. It also lists other words repeated in the job description."),
            ("Is the percentage my real ATS score?", "No. Each company uses its own system. The percentage only shows how many of the skills named in the job description also appear in your resume."),
            ("Should I add every missing keyword?", "No. Add only skills you really have, and show them with projects or results."),
            ("Is my resume uploaded?", "No. The comparison runs in your browser and nothing is sent to any server.")]
    tool_page("resume-keyword-matcher.html", "Free Resume Keyword Matcher: Compare Resume with Job Description",
              "Paste a job description and your resume to see which skills match and which are missing. Free, private and runs in your browser.",
              "Resume Keyword Matcher", "Find the skills a job asks for that are missing from your resume.", km, kfaq, scripts='<script src="assets/tools.js" defer></script>\n  ')

    # salary
    sh = ('<div class="two-col"><div class="tool-card"><h2>New CTC after a hike</h2><label for="sh-cur">Current CTC (lakhs per year)</label><input id="sh-cur" type="number" min="0" step="0.1" placeholder="e.g. 6">'
          '<label for="sh-hike">Hike (%)</label><input id="sh-hike" type="number" min="0" step="0.5" placeholder="e.g. 30"><button class="btn btn-primary" type="button" id="sh-new">Calculate new CTC</button><div id="sh-out1" class="tool-out" aria-live="polite"></div></div>'
          '<div class="tool-card"><h2>Hike percentage of an offer</h2><label for="sh-old">Current CTC (lakhs per year)</label><input id="sh-old" type="number" min="0" step="0.1" placeholder="e.g. 6">'
          '<label for="sh-offer">New offer CTC (lakhs per year)</label><input id="sh-offer" type="number" min="0" step="0.1" placeholder="e.g. 8"><button class="btn btn-primary" type="button" id="sh-pct">Calculate hike %</button><div id="sh-out2" class="tool-out" aria-live="polite"></div></div></div>'
          '<div class="tool-card"><h2>Notice period: last working day</h2><div class="two-col"><div><label for="sh-date">Resignation date</label><input id="sh-date" type="date"></div>'
          '<div><label for="sh-days">Notice period (days)</label><input id="sh-days" type="number" min="0" step="1" value="60"></div></div>'
          '<button class="btn btn-primary" type="button" id="sh-notice">Find last working day</button><div id="sh-out3" class="tool-out" aria-live="polite"></div></div>')
    sfaq = [("Is CTC the same as in-hand salary?", "No. CTC is the total yearly cost to the company. In-hand salary is lower after PF, tax and other deductions, so this tool does not show take-home pay."),
            ("How do I calculate hike percentage?", "Hike % = (new CTC - current CTC) / current CTC x 100."),
            ("Does the notice period tool follow my company policy?", "It adds the notice days to your resignation date. Your offer letter and company policy decide the final date, including early release or buyout.")]
    tool_page("salary-hike-calculator.html", "Salary Hike Calculator and Notice Period Calculator (India)",
              "Calculate your new CTC after a hike, the hike percentage of a job offer and your last working day. Free, no signup.",
              "Salary Hike and Notice Period Calculator", "Compare your CTC with an offer and plan your last working day.", sh, sfaq, scripts='<script src="assets/tools.js" defer></script>\n  ')


# ------------------------------------------------------------------ guides
def load_guides():
    guides = []
    for path in sorted(glob.glob(P("src", "guides", "*.html"))):
        text = open(path, encoding="utf-8").read()
        head, sep, body = text.partition("\n---\n")
        if not sep:
            raise SystemExit("Guide missing '---' separator: %s" % path)
        meta = {}
        for line in head.splitlines():
            if ":" in line:
                k, v = line.split(":", 1)
                meta[k.strip()] = v.strip()
        meta["slug"] = os.path.splitext(os.path.basename(path))[0]
        meta["body"] = body.strip()
        guides.append(meta)
    return sorted(guides, key=lambda g: g.get("date", ""), reverse=True)


GUIDES = load_guides()

# ------------------------------------------------------------------ shared page pieces
def ld(obj):
    return '<script type="application/ld+json">%s</script>' % json.dumps(obj, ensure_ascii=False).replace("</", "<\\/")


def short_title(base):
    full = "%s | %s" % (base, NAME)
    return full if len(full) <= 65 else base


def head(prefix, title, desc, path, og_type="website", extra="", robots="index, follow, max-image-preview:large"):
    url = BASE + "/" + path.lstrip("/")
    img = BASE + "/assets/og-image.png"
    return """<!DOCTYPE html>
<html lang="en-IN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{title}</title>
  <meta name="description" content="{desc}">
  <meta name="robots" content="{robots}">
  <link rel="canonical" href="{url}">
  <meta property="og:type" content="{og_type}">
  <meta property="og:site_name" content="{name}">
  <meta property="og:locale" content="en_IN">
  <meta property="og:title" content="{title}">
  <meta property="og:description" content="{desc}">
  <meta property="og:url" content="{url}">
  <meta property="og:image" content="{img}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="{title}">
  <meta name="twitter:description" content="{desc}">
  <meta name="twitter:image" content="{img}">
  <meta name="theme-color" content="#1d4ed8">
  <link rel="icon" href="{p}assets/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="{p}assets/favicon-48.png" sizes="48x48" type="image/png">
  <link rel="apple-touch-icon" href="{p}assets/apple-touch-icon.png">
  <link rel="stylesheet" href="{p}assets/style.css">
  <!-- GOOGLE ADSENSE: after approval, uncomment and add your publisher ID
  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-XXXXXXXXXXXXXXXX" crossorigin="anonymous"></script>
  -->
  {extra}
</head>
""".format(title=esc(title), desc=esc(desc), robots=robots, url=esc(url), og_type=og_type, name=esc(NAME),
           img=esc(img), p=prefix, extra=extra)


def header(prefix, active=""):
    def a(href, label, key):
        cls = ' class="active"' if active == key else ""
        return '<a href="%s%s"%s>%s</a>' % (prefix, href, cls, label)
    return """  <a class="sr-only" href="#main">Skip to content</a>
  <header class="site-header">
    <div class="container header-inner">
      <a class="brand" href="{p}index.html" aria-label="{name} home"><img class="brand-mark" src="{p}assets/logo-mark.svg" alt="" width="36" height="36"><span>mncjobs<b>hub</b></span></a>
      <button class="nav-toggle" type="button" aria-label="Open menu" aria-expanded="false" aria-controls="site-nav">&#9776;</button>
      <nav id="site-nav" class="site-nav" aria-label="Main">
        {home}
        {guides}
        {resume}
        {about}
        {contact}
        {privacy}
        <a class="btn btn-tg btn-sm" data-telegram href="{tg}" target="_blank" rel="noopener">Join Telegram</a>
      </nav>
    </div>
  </header>
""".format(p=prefix, name=esc(NAME), tg=esc(SITE["telegram"]),
           home=a("index.html", "Home", "home"), guides=a("guides/index.html", "Guides", "guides"), resume=a("tools.html", "Free Tools", "tools"),
           about=a("about.html", "About", "about"), contact=a("contact.html", "Contact", "contact"),
           privacy=a("privacy-policy.html", "Privacy", "privacy"))


def popular_links(prefix):
    # Fixed order from src/site.json ("popularCategories") so adding a job does not change every page's footer.
    by_slug = {c["slug"]: c for c in LIVE_CATS}
    top = [by_slug[s] for s in SITE.get("popularCategories", []) if s in by_slug]
    for c in sorted(LIVE_CATS, key=lambda c: -len(c["jobs"])):
        if len(top) >= 6:
            break
        if c not in top:
            top.append(c)
    top = top[:6]
    return "".join('<li><a href="%s%s.html">%s</a></li>' % (prefix, c["slug"], esc(c["h1"])) for c in top)


def footer(prefix):
    return """  <footer class="site-footer">
    <div class="container">
      <div class="footer-grid">
        <div>
          <a class="brand" href="{p}index.html"><img class="brand-mark" src="{p}assets/logo-mark.svg" alt="" width="36" height="36"><span>mncjobs<b>hub</b></span></a>
          <p style="margin-top:10px">A free job update portal for freshers and off-campus candidates. We share information only; we are not a recruitment agency.</p>
        </div>
        <div>
          <h4>Quick Links</h4>
          <ul>
            <li><a href="{p}index.html">Home</a></li>
            <li><a href="{p}guides/index.html">Guides</a></li>
            <li><a href="{p}tools.html">Free Career Tools</a></li>
            <li><a href="{p}resume-builder.html">Free Resume Builder</a></li>
            <li><a href="{p}sql-practice-quiz.html">SQL Practice Quiz</a></li>
            <li><a href="{p}about.html">About Us</a></li>
            <li><a href="{p}contact.html">Contact Us</a></li>
            <li><a href="{p}privacy-policy.html">Privacy Policy &amp; Disclaimer</a></li>{refund}
          </ul>
        </div>
        <div>
          <h4>Popular Searches</h4>
          <ul>
            <!-- POPULAR:START -->{pop}<!-- POPULAR:END -->
          </ul>
        </div>
        <div>
          <h4>Follow Us</h4>
          <ul>
            <li><a data-telegram href="{tg}" target="_blank" rel="noopener">Telegram Channel</a></li>
            <li><a data-instagram href="{ig}" target="_blank" rel="noopener">Instagram</a></li>
            <li><a data-youtube href="{yt}" target="_blank" rel="noopener">YouTube</a></li>
            <li><a data-email href="mailto:{em}">{em}</a></li>
          </ul>
        </div>
      </div>
      <div class="footer-bottom">&copy; <span data-year>{year}</span> <span data-site>{name}</span>. All rights reserved. Company names and logos belong to their respective owners.</div>
    </div>
  </footer>
  <script src="{p}assets/app.js" defer></script>
</body>
</html>
""".format(p=prefix, pop=popular_links(prefix), refund=('\n            <li><a href="%srefund-policy.html">Refund &amp; Terms</a></li>' % prefix) if SITE.get("product") else "", tg=esc(SITE["telegram"]), ig=esc(SITE["instagram"]),
           yt=esc(SITE["youtube"]), em=esc(SITE["email"]), year=TODAY.year, name=esc(NAME))


AD = '<!-- AD SLOT: %s - paste your AdSense code here --><div class="ad-slot" aria-label="Advertisement"><span>Advertisement</span></div>'


def card(j, prefix=""):
    tags = "".join('<span class="tag">%s</span>' % esc(t) for t in j.get("tags", []))
    if is_expired(j):
        badge = '<span class="tag expired">Expired</span>'
    elif is_new(j):
        badge = '<span class="tag new">New</span>'
    else:
        badge = ""
    meta = ""
    if j.get("batch"):
        meta += '<li data-icon="🎓">Batch: %s</li>' % esc(j["batch"])
    if j.get("location"):
        meta += '<li data-icon="📍">%s</li>' % esc(j["location"])
    if j.get("salary"):
        meta += '<li data-icon="💰">%s</li>' % esc(j["salary"])
    link = "%sjobs/%s.html" % (prefix, j["id"])
    return ('<article class="job-card"><div class="job-card-top">%s<div><h3><a href="%s">%s</a></h3>'
            '<p class="company">%s</p></div></div><ul class="meta">%s</ul><div class="tags">%s%s</div>'
            '<div class="job-card-foot"><span class="posted">Posted %s</span>'
            '<a class="btn btn-primary btn-sm" href="%s">View Details</a></div></article>') % (
        logo_html(j, prefix), link, esc(j["role"]), esc(j["company"]), meta, badge, tags,
        esc(fmt(j.get("postedOn"))), link)


def ul(items, cls=""):
    if not items:
        return ""
    return "<ul%s>%s</ul>" % (' class="%s"' % cls if cls else "", "".join("<li>%s</li>" % esc(i) for i in items))


# ------------------------------------------------------------------ job pages
def job_ld(j):
    desc = "".join("<p>%s</p>" % esc(p) for p in j.get("description", []))
    if j.get("responsibilities"):
        desc += "<h3>Responsibilities</h3>" + ul(j["responsibilities"])
    if j.get("requirements"):
        desc += "<h3>Requirements</h3>" + ul(j["requirements"])
    org = {"@type": "Organization", "name": j["company"]}
    dom = company_domain(j)
    if dom:
        org["sameAs"] = "https://" + dom
    loc = j.get("location", "India")
    obj = {
        "@context": "https://schema.org",
        "@type": "JobPosting",
        "title": j["role"],
        "description": desc or esc(j.get("summary", "")),
        "datePosted": j.get("postedOn"),
        "employmentType": j.get("employmentType", "FULL_TIME"),
        "hiringOrganization": org,
        "jobLocation": {"@type": "Place", "address": {"@type": "PostalAddress", "addressLocality": loc,
                                                        "addressCountry": str(j.get("country", "IN")).upper()}},
        "directApply": False,
    }
    if j.get("lastDate"):
        obj["validThrough"] = j["lastDate"] + "T23:59:59+05:30"
    if j.get("jobId"):
        obj["identifier"] = {"@type": "PropertyValue", "name": j["company"], "value": j["jobId"]}
    return obj


def related_jobs(j, n=4):
    mine_tags = set(j.get("tags", []))
    mine_sk = {x.lower() for x in j.get("skills", [])}
    city = str(j.get("location", "")).split(",")[0].strip().lower()
    scored = []
    for i, o in enumerate(JOBS):
        if o["id"] == j["id"]:
            continue
        score = 0
        if o["company"] == j["company"]:
            score += 3
        score += 2 * len(mine_sk & {x.lower() for x in o.get("skills", [])})
        score += len(mine_tags & set(o.get("tags", [])))
        if city and str(o.get("location", "")).split(",")[0].strip().lower() == city:
            score += 2
        if is_expired(o):
            score -= 100
        scored.append((-score, i, o))
    scored.sort(key=lambda x: (x[0], x[1]))
    return [o for _, _, o in scored[:n]]


def prep_box(j, prefix):
    sk = [x for x in j.get("skills", [])][:8]
    tips = []
    if sk:
        tips.append("Use these keywords in your resume where they are true for you: %s." % ", ".join(sk))
    tips.append("Match your resume headings and skills to the job description. Use numbers for results, for example &quot;cut report time by 30 percent&quot;.".replace("&quot;", '"'))
    tips.append("Keep your resume to one page if you have under 3 years of experience, and save it as a PDF.")
    low = " ".join(sk + j.get("tags", [])).lower()
    links = ['<a class="btn btn-primary btn-sm" href="%sresume-builder.html">Build an ATS resume</a>' % prefix,
             '<a class="btn btn-outline btn-sm" href="%sresume-keyword-matcher.html">Match your resume to this job</a>' % prefix]
    if "sql" in low:
        links.append('<a class="btn btn-outline btn-sm" href="%ssql-practice-quiz.html">Practise SQL questions</a>' % prefix)
        if PRODUCT:
            links.append('<a class="btn btn-outline btn-sm" href="%s">SQL interview PDF</a>' % product_url(prefix))
    links.append('<a class="btn btn-outline btn-sm" href="%sguides/how-to-improve-resume-ats-score.html">ATS resume guide</a>' % prefix)
    return ('<div class="prep-box"><h2>Prepare for this job</h2><ul>%s</ul><div class="prep-links">%s</div></div>' % (
        "".join("<li>%s</li>" % esc(t) if i else "<li>%s</li>" % esc(t) for i, t in enumerate(tips)), "".join(links)))


def verify_box(j):
    bits = []
    if j.get("jobId"):
        bits.append("Job ID: <strong>%s</strong>" % esc(j["jobId"]))
    if j.get("postedOn"):
        bits.append("Listed on: <strong>%s</strong>" % esc(fmt(j["postedOn"])))
    bits.append("Status: <strong>%s</strong>" % ("Closed" if is_expired(j) else "Open"))
    subject = quote("Incorrect listing: %s - %s (%s)" % (j["company"], j["role"], j["id"]))
    return ('<div class="verify-box">%s. Details are taken from the official company posting; always confirm on the official page before you apply. '
            '<a href="mailto:%s?subject=%s">Report an incorrect listing</a></div>') % (" &middot; ".join(bits), esc(SITE["email"]), subject)


def resources_html():
    items = SITE.get("resources", [])
    if not items:
        return ""
    has_aff = any(r.get("sponsored") for r in items)
    links = "".join('<a class="resource" href="%s" target="_blank" rel="%snoopener"><strong>%s</strong><small>%s</small></a>' % (
        esc(r["url"]), "sponsored " if r.get("sponsored") else "", esc(r["title"]), esc(r.get("desc", ""))) for r in items)
    disc = ('<p class="disclosure">Disclosure: Some links are affiliate links. We may earn a commission at no extra cost to you.</p>'
            if has_aff else "")
    return '<div class="panel"><h3>Recommended Resources</h3><div class="resource-list">%s</div>%s</div>' % (links, disc)


def build_job_page(j):
    prefix = "../"
    city = str(j.get("location", "India")).split(",")[0]
    fresher_word = " Fresher" if ("Fresher" in j.get("tags", []) and "fresher" not in j["role"].lower()) else ""
    title = short_title("%s %s%s Job in %s" % (j["company"], j["role"], fresher_word, city))
    desc = j.get("summary") or "%s job at %s in %s. Check eligibility, salary and apply link." % (j["role"], j["company"], city)
    if j.get("jobId") and str(j["jobId"]) not in desc:
        desc = desc.rstrip() + " Job ID: %s." % j["jobId"]
    path = "jobs/%s.html" % j["id"]
    url = BASE + "/" + path
    expired = is_expired(j)
    link = j.get("applyLink", "#")

    mine_cats = cats_for(j)
    first = None
    if mine_cats:
        t0 = (j.get("tags") or [None])[0]
        first = next((c for c in mine_cats if t0 and t0 in c.get("match", {}).get("tags", [])), mine_cats[0])
    crumb_mid = ('<a href="../%s.html">%s</a>' % (first["slug"], esc(first["h1"]))) if first else "Jobs"
    comp = company_of(j)
    comp_name = ('<a href="../%s.html">%s</a>' % (comp["slug"], esc(j["company"]))) if comp else esc(j["company"])
    breadcrumb = '<div class="breadcrumb"><a href="../index.html">Home</a> &rsaquo; %s &rsaquo; %s</div>' % (crumb_mid, comp_name)

    rows = [("Company", j.get("company")), ("Role", j.get("role")), ("Batch / Eligibility", j.get("batch")),
            ("Location", j.get("location")), ("Work Mode", j.get("workMode")), ("Salary / CTC", j.get("salary")),
            ("Experience", j.get("experience")), ("Last Date", fmt(j.get("lastDate"))), ("Job ID", j.get("jobId"))]
    info = "".join('<div class="info"><span>%s</span><strong>%s</strong></div>' % (esc(k), esc(v)) for k, v in rows if v)

    tags = ('<span class="tag expired">Application closed</span>' if expired else "") + "".join(
        '<span class="tag">%s</span>' % esc(t) for t in j.get("tags", []))

    body = ""
    body += "<h2>Job Description</h2>" + "".join("<p>%s</p>" % esc(p) for p in j.get("description", []))
    if j.get("responsibilities"):
        body += "<h2>Key Responsibilities</h2>" + ul(j["responsibilities"])
    if j.get("requirements"):
        body += "<h2>Eligibility &amp; Requirements</h2>"
        if j.get("eligibility"):
            body += "<p><strong>Eligibility:</strong> %s</p>" % esc(j["eligibility"])
        body += ul(j["requirements"])
    if j.get("skills"):
        body += '<h2>Skills Required</h2><div class="skill-list">%s</div>' % "".join("<span>%s</span>" % esc(s) for s in j["skills"])
    if j.get("selectionProcess"):
        body += "<h2>Selection Process</h2>" + ul(j["selectionProcess"], "steps")
    if j.get("aboutCompany"):
        body += "<h2>About %s</h2><p>%s</p>" % (esc(j["company"]), esc(j["aboutCompany"]))

    apply_title = "Applications are closed" if expired else "Ready to apply?"
    apply_text = ("The last date for this job has passed. Join our Telegram channel for new jobs." if expired else
                  "Always apply on the company's official website. We never charge any fee.")
    apply_btn = "" if expired else '<a class="btn btn-primary btn-lg" href="%s" target="_blank" rel="noopener noreferrer nofollow">Apply Now &rarr;</a>' % esc(link)
    apply_btn += ' <button type="button" class="save-btn" data-long="1" data-save-id="%s">Save job &#9825;</button>' % esc(j["id"])
    apply_box = ('<div class="apply-box"><h2>%s</h2><p>%s</p>%s<div class="social-cta">'
                 '<a class="btn btn-tg" data-telegram href="%s" target="_blank" rel="noopener">Join Telegram</a>'
                 '<a class="btn btn-ig" data-instagram href="%s" target="_blank" rel="noopener">Follow on Instagram</a>'
                 '<a class="btn btn-yt" data-youtube href="%s" target="_blank" rel="noopener">Subscribe on YouTube</a></div></div>') % (
        apply_title, apply_text, apply_btn, esc(SITE["telegram"]), esc(SITE["instagram"]), esc(SITE["youtube"]))
    warn = ('<div class="warn"><strong>Safety tip:</strong> Genuine companies never ask for money during recruitment. '
            'Do not make any payment, and always verify the official careers page before applying. '
            'Read <a href="../guides/how-to-identify-fake-job-offers.html">how to identify fake job offers</a>.</div>')

    share_text = "%s at %s - %sApply here: " % (j["role"], j["company"], (j["batch"] + " batch. ") if j.get("batch") else "")
    side = ('<aside class="side"><div class="sub-slot"></div><div class="panel"><h3>Share this job</h3><div class="share">'
            '<a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="https://wa.me/?text=%s">WhatsApp</a>'
            '<a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="https://t.me/share/url?url=%s&amp;text=%s">Telegram</a>'
            '<button class="btn btn-outline btn-sm" type="button" id="copy-link">Copy link</button></div></div>') % (
        quote(share_text + url, safe=""), quote(url, safe=""), quote(share_text, safe=""))
    side += resources_html()
    mine = cats_for(j)
    if mine:
        side += '<div class="panel"><h3>Related searches</h3><div class="resource-list">%s</div></div>' % "".join(
            '<a class="resource" href="../%s.html"><strong>%s</strong><small>%d openings</small></a>' % (
                c["slug"], esc(c["h1"]), len(c["jobs"])) for c in mine[:4])
    side += '<!-- AD SLOT: job sidebar --><div class="ad-slot" aria-label="Advertisement" style="min-height:250px"><span>Advertisement</span></div>'
    side += "</aside>"

    rel = related_jobs(j)
    related = ('<section class="related"><div class="section-head"><h2>More jobs you may like</h2></div><div class="jobs-grid">%s</div></section>' %
               "".join(card(r, prefix) for r in rel)) if rel else ""
    if comp:
        related += ('<p style="margin:14px 0 0"><a href="../%s.html">See all %d %s job%s in India &rarr;</a></p>' % (
            comp["slug"], len(comp["jobs"]), esc(j["company"]), "" if len(comp["jobs"]) == 1 else "s"))

    crumbs_ld = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Home", "item": BASE + "/"},
        {"@type": "ListItem", "position": 2, "name": "%s %s" % (j["company"], j["role"]), "item": url}]}

    main = ('<main id="main" class="container">%s<div class="job-layout"><article class="panel job-body">'
            '<div class="job-head">%s<div><h1>%s</h1><p class="company">%s</p></div></div>'
            '<div class="tags">%s</div><div class="info-grid">%s</div>%s%s%s%s%s</article>%s</div>%s</main>') % (
        breadcrumb, logo_html(j, prefix), esc(j["role"]), esc(j["company"]), tags, info, AD % "job top", verify_box(j) + body + prep_box(j, prefix),
        AD % "job middle", apply_box, warn, side, related)

    page = head(prefix, title, desc, path, "article", ld(job_ld(j)) + "\n  " + ld(crumbs_ld)) + "<body>\n" + header(prefix) + main + "\n" + footer(prefix)
    write(P(path), page)


# ------------------------------------------------------------------ category pages
def build_category_page(c):
    prefix = ""
    title = short_title(c["title"])
    path = c["slug"] + ".html"
    cards = "".join(card(j, prefix) for j in c["jobs"])
    intro = "".join("<p>%s</p>" % esc(p) for p in c.get("intro", []))
    faq = "".join('<details class="faq"><summary>%s</summary><p>%s</p></details>' % (esc(f["q"]), esc(f["a"])) for f in c.get("faq", []))
    others = [o for o in LIVE_CATS if o is not c][:12]
    chips = "".join('<a class="chip" href="%s.html">%s</a>' % (o["slug"], esc(o["h1"])) for o in others)
    guides = "".join('<li><a href="guides/%s.html">%s</a></li>' % (g["slug"], esc(g["title"])) for g in GUIDES[:4])
    crumbs_ld = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Home", "item": BASE + "/"},
        {"@type": "ListItem", "position": 2, "name": c["h1"], "item": BASE + "/" + path}]}
    main = """  <main id="main">
    <section class="page-hero"><div class="container"><h1>{h1}</h1><p>{hero}</p></div></section>
    <div class="container section">
      <div class="breadcrumb" style="margin-top:0"><a href="index.html">Home</a> &rsaquo; {h1}</div>
      <div class="section-head"><h2>Latest openings</h2><span class="count">{n} {word}</span></div>
      <div class="jobs-grid">{cards}</div>
      {ad}
      {promo}
      <div class="panel prose" style="max-width:none">
        {intro}
        <h2>Frequently asked questions</h2>
        {faq}
        <h2>Related searches</h2>
        <div class="filters">{chips}</div>
        <h2>Helpful guides</h2>
        <ul>{guides}</ul>
      </div>
    </div>
  </main>
""".format(h1=esc(c["h1"]), hero=esc(c.get("hero", "")), n=len(c["jobs"]), word="job found" if len(c["jobs"]) == 1 else "jobs found",
           cards=cards, ad=AD % "category middle", intro=intro, faq=faq, chips=chips, guides=guides,
           promo=promo_box(prefix) if (PRODUCT and c["slug"] in PRODUCT.get("showOnCategories", [])) else "")
    page = head(prefix, title, c["description"], path, "website", ld(crumbs_ld)) + "<body>\n" + header(prefix) + main + footer(prefix)
    write(P(path), page)


# ------------------------------------------------------------------ guides
def unlink_missing_categories(body):
    """Guides may link to category pages. If a category has no jobs yet its page is not generated,
    so turn that link into plain text instead of leaving a broken link."""
    live = {c["slug"] for c in LIVE_CATS}
    all_slugs = {c["slug"] for c in CATS}

    def fix(m):
        slug = m.group(1)
        return m.group(0) if (slug in live or slug not in all_slugs) else m.group(2)

    return re.sub(r'<a href="\.\./([a-z0-9\-]+)\.html">(.*?)</a>', fix, body, flags=re.S)


def build_guides():
    prefix = "../"
    for g in GUIDES:
        g["body"] = unlink_missing_categories(g["body"])
        path = "guides/%s.html" % g["slug"]
        title = short_title(g["title"])
        art = {"@context": "https://schema.org", "@type": "Article", "headline": g["title"], "description": g["description"],
               "datePublished": g.get("date"), "dateModified": g.get("date"), "inLanguage": "en-IN",
               "author": {"@type": "Organization", "name": NAME},
               "publisher": {"@type": "Organization", "name": NAME, "logo": {"@type": "ImageObject", "url": BASE + "/assets/logo-512.png"}},
               "mainEntityOfPage": BASE + "/" + path}
        crumbs = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": BASE + "/"},
            {"@type": "ListItem", "position": 2, "name": "Guides", "item": BASE + "/guides/index.html"},
            {"@type": "ListItem", "position": 3, "name": g["title"], "item": BASE + "/" + path}]}
        others = [o for o in GUIDES if o is not g][:3]
        more = "".join('<li><a href="%s.html">%s</a></li>' % (o["slug"], esc(o["title"])) for o in others)
        main = """  <main id="main">
    <section class="page-hero"><div class="container"><h1>{t}</h1><p>Published {d} by {n}</p></div></section>
    <div class="container section">
      <div class="breadcrumb" style="margin-top:0"><a href="../index.html">Home</a> &rsaquo; <a href="index.html">Guides</a></div>
      <article class="prose panel">
        {body}
        {promo}
        {ad}
        <div class="cta-band" style="margin-top:24px"><div><h2>Get new job alerts daily</h2><p>Join our community to hear about new openings first.</p></div>
        <div class="cta-actions"><a class="btn btn-tg" data-telegram href="{tg}" target="_blank" rel="noopener">Join Telegram</a>
        <a class="btn btn-yt" data-youtube href="{yt}" target="_blank" rel="noopener">YouTube</a></div></div>
        <h2>More guides</h2>
        <ul>{more}</ul>
      </article>
    </div>
  </main>
""".format(t=esc(g["title"]), d=esc(fmt(g.get("date"))), n=esc(NAME), body=g["body"], ad=AD % "guide middle",
           promo=promo_box(prefix) if (PRODUCT and g["slug"] in PRODUCT.get("showOnGuides", [])) else "",
           tg=esc(SITE["telegram"]), yt=esc(SITE["youtube"]), more=more)
        write(P(path), head(prefix, title, g["description"], path, "article", ld(art) + "\n  " + ld(crumbs)) +
              "<body>\n" + header(prefix, "guides") + main + footer(prefix))

    items = "".join('<article class="feature"><h3><a href="%s.html">%s</a></h3><p>%s</p></article>' % (
        g["slug"], esc(g["title"]), esc(g["description"])) for g in GUIDES)
    idx_title = "Career Guides for Freshers - Interview Prep & Job Search Tips"
    idx_desc = "Free career guides for freshers: SQL and Power BI interview questions, resume ATS tips, off-campus placement strategy and how to avoid fake job offers."
    main = """  <main id="main">
    <section class="page-hero"><div class="container"><h1>Career Guides for Freshers</h1><p>Interview preparation, resume tips and job search advice.</p></div></section>
    <div class="container section"><div class="features">{items}</div></div>
  </main>
""".format(items=items)
    crumbs = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Home", "item": BASE + "/"},
        {"@type": "ListItem", "position": 2, "name": "Guides", "item": BASE + "/guides/index.html"}]}
    write(P("guides", "index.html"), head("../", short_title(idx_title), idx_desc, "guides/index.html", "website", ld(crumbs)) +
          "<body>\n" + header("../", "guides") + main + footer("../"))


# ------------------------------------------------------------------ hand-written pages: marker blocks
def replace_block(text, name, content):
    pat = re.compile(r"(<!-- %s:START -->).*?(<!-- %s:END -->)" % (name, name), re.S)
    return pat.sub(lambda m: m.group(1) + content + m.group(2), text)


def update_root_pages():
    for name in ["index.html", "about.html", "contact.html", "privacy-policy.html", "job-details.html"]:
        path = P(name)
        if not os.path.exists(path):
            continue
        s = open(path, encoding="utf-8").read()
        s = replace_block(s, "POPULAR", popular_links(""))
        if PRODUCT and "refund-policy.html" not in s:
            s = s.replace('<li><a href="privacy-policy.html">Privacy Policy &amp; Disclaimer</a></li>',
                          '<li><a href="privacy-policy.html">Privacy Policy &amp; Disclaimer</a></li>\n            <li><a href="refund-policy.html">Refund &amp; Terms</a></li>', 1)
        if "tools.html" not in s:
            s = s.replace('<a href="resume-builder.html">Resume Builder</a>', '<a href="tools.html">Free Tools</a>', 1)
            s = s.replace('<a href="guides/index.html">Guides</a>\n', '<a href="guides/index.html">Guides</a>\n        <a href="tools.html">Free Tools</a>\n', 1) if 'href="tools.html">Free Tools' not in s else s
            s = s.replace('<li><a href="resume-builder.html">Free Resume Builder</a></li>', '<li><a href="tools.html">Free Career Tools</a></li>\n            <li><a href="resume-builder.html">Free Resume Builder</a></li>\n            <li><a href="sql-practice-quiz.html">SQL Practice Quiz</a></li>', 1)
        if name == "index.html":
            live_first = [j for j in JOBS if not is_expired(j)] + [j for j in JOBS if is_expired(j)]
            s = replace_block(s, "JOBS", "".join(card(j, "") for j in live_first[:12]))
            s = replace_block(s, "TOOLS", tools_strip(""))
            cat_links = "".join('<a class="chip" href="%s.html">%s <span class="muted">(%d)</span></a>' % (
                c["slug"], esc(c["h1"]), len(c["jobs"])) for c in LIVE_CATS)
            s = replace_block(s, "CATS", cat_links)
            comp_links = "".join('<a class="chip" href="%s.html">%s Jobs <span class="muted">(%d)</span></a>' % (
                g["slug"], esc(g["name"]), len(g["jobs"])) for g in COMPANIES)
            s = replace_block(s, "COMPANIES", comp_links)
            s = replace_block(s, "HEROSHOP", hero_shop(""))
            g_links = "".join('<article class="feature"><h3><a href="guides/%s.html">%s</a></h3><p>%s</p></article>' % (
                g["slug"], esc(g["title"]), esc(g["description"])) for g in GUIDES[:3])
            s = replace_block(s, "GUIDES", g_links)
        write(path, s)


# ------------------------------------------------------------------ sitemap
def build_sitemap():
    today = TODAY.isoformat()
    rows = [("/", today, "daily", "1.0"), ("/resume-builder.html", today, "monthly", "0.8"), ("/tools.html", today, "monthly", "0.7"), ("/sql-practice-quiz.html", today, "monthly", "0.8"), ("/resume-keyword-matcher.html", today, "monthly", "0.7"), ("/salary-hike-calculator.html", today, "monthly", "0.6"), ("/about.html", None, None, "0.5"), ("/contact.html", None, None, "0.5"),
            ("/privacy-policy.html", None, None, "0.3"), ("/guides/index.html", today, "weekly", "0.7")]
    rows += [("/%s.html" % c["slug"], today, "daily", "0.8") for c in LIVE_CATS]
    rows += [("/%s.html" % g["slug"], today, "daily", "0.8") for g in COMPANIES]
    if PRODUCT:
        rows += [("/%s.html" % PRODUCT["slug"], today, "weekly", "0.8"), ("/refund-policy.html", None, None, "0.3")]
    rows += [("/guides/%s.html" % g["slug"], g.get("date"), "monthly", "0.6") for g in GUIDES]
    rows += [("/jobs/%s.html" % j["id"], j.get("postedOn"), None, "0.7") for j in JOBS]
    out = ['<?xml version="1.0" encoding="UTF-8"?>',
           "<!-- Generated by build.py. Do not edit by hand. -->",
           '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for loc, last, freq, pri in rows:
        parts = ["<loc>%s</loc>" % esc(BASE + loc)]
        if last:
            parts.append("<lastmod>%s</lastmod>" % last)
        if freq:
            parts.append("<changefreq>%s</changefreq>" % freq)
        parts.append("<priority>%s</priority>" % pri)
        out.append("  <url>%s</url>" % "".join(parts))
    out.append("</urlset>")
    write(P("sitemap.xml"), "\n".join(out) + "\n")
    return len(rows)


# ------------------------------------------------------------------ main
def clean():
    keep = {j["id"] + ".html" for j in JOBS}
    for f in glob.glob(P("jobs", "*.html")):
        if os.path.basename(f) not in keep:
            os.remove(f)
    for c in CATS:
        f = P(c["slug"] + ".html")
        if not c["jobs"] and os.path.exists(f):
            os.remove(f)
    live = {c["slug"] + ".html" for c in CATS} | {g["slug"] + ".html" for g in COMPANIES}
    for f in glob.glob(P("*-jobs.html")):
        if os.path.basename(f) not in live:
            os.remove(f)
    keep_g = {g["slug"] + ".html" for g in GUIDES} | {"index.html"}
    for f in glob.glob(P("guides", "*.html")):
        if os.path.basename(f) not in keep_g:
            os.remove(f)


def inject_analytics():
    """Put the Google Analytics tag (gtag.js) right after <head> on every page.
    The Measurement ID (G-XXXXXXXXXX) comes from src/site.json ("analyticsId").
    Any older copy of the tag is replaced, so it is safe to run many times."""
    tag_id = SITE.get("analyticsId", "").strip()
    block = re.compile(r"\n  <!-- Google tag -->.*?</script>\n  <script>.*?</script>", re.S)
    snippet = ""
    if tag_id:
        snippet = (
            '\n  <!-- Google tag -->\n'
            '  <script async src="https://www.googletagmanager.com/gtag/js?id=%s"></script>\n'
            '  <script>\n'
            '    window.dataLayer = window.dataLayer || [];\n'
            '    function gtag(){dataLayer.push(arguments);}\n'
            "    gtag('js', new Date());\n"
            "    gtag('config', '%s');\n"
            '  </script>' % (tag_id, tag_id)
        )
    count = 0
    for root, dirs, files in os.walk("."):
        dirs[:] = [d for d in dirs if d not in (".git", ".github", "src", "assets")]
        for f in files:
            if not f.endswith(".html") or re.match(r"^google[0-9a-f]{10,}\.html$", f):
                continue
            path = os.path.join(root, f)
            text = open(path, encoding="utf-8").read()
            if "<head>" not in text:
                continue
            new_text = block.sub("", text)
            if snippet:
                new_text = new_text.replace("<head>", "<head>" + snippet, 1)
            if new_text != text:
                open(path, "w", encoding="utf-8").write(new_text)
                count += 1
    return count


def main():
    clean()
    for j in JOBS:
        build_job_page(j)
    for c in LIVE_CATS:
        build_category_page(c)
    for g in COMPANIES:
        build_company_page(g)
    build_product_page()
    build_policy_page()
    build_resume_page()
    build_tools_pages()
    build_guides()
    update_root_pages()
    n = build_sitemap()
    inject_analytics()
    print("Built %d job pages, %d category pages, %d company pages, %d guides, sitemap with %d URLs." % (len(JOBS), len(LIVE_CATS), len(COMPANIES), len(GUIDES), n))
    print("Category pages skipped (no matching jobs): %s" % ", ".join(c["slug"] for c in CATS if not c["jobs"]))


if __name__ == "__main__":
    main()
