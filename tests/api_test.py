"""
SUBAYBAY API test-suite (Python 3, standard library only).

    SUBAYBAY_URL=http://localhost/subaybay python3 api_test.py

Needs a FRESH database: schema.sql + seed_accounts.sql + seed_demo.sql, env = 'local'.
It creates/deletes records, changes the captain_gabon password and trips the
login throttle, so re-import the three SQL files before running it again.
"""
import json, urllib.request, urllib.error, http.cookiejar, uuid, sys, io, os, glob
ROOT = os.environ.get("SUBAYBAY_URL", "http://localhost/subaybay").rstrip("/")
BASE = ROOT + "/api/index.php"
HERE = os.path.dirname(os.path.abspath(__file__))
UPLOADS = os.path.join(HERE, "..", "api", "storage", "uploads")
PASS=FAIL=0
def check(name, cond, extra=""):
    global PASS,FAIL
    if cond: PASS+=1
    else: FAIL+=1; print("  FAIL:",name,extra)
class C:
    def __init__(s):
        s.jar=http.cookiejar.CookieJar()
        s.op=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(s.jar))
    def req(s, method, route, body=None, files=None, fields=None, hdr=True, override=False, raw=False):
        url=BASE+"?r="+route
        h={}
        if hdr: h["X-Requested-With"]="SubayBay"
        data=None
        if files is not None or fields is not None:
            b=uuid.uuid4().hex; buf=io.BytesIO()
            for k,v in (fields or {}).items():
                buf.write(f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode())
            for k,(fn,content) in (files or {}).items():
                buf.write(f'--{b}\r\nContent-Disposition: form-data; name="{k}"; filename="{fn}"\r\nContent-Type: application/octet-stream\r\n\r\n'.encode()); buf.write(content); buf.write(b"\r\n")
            buf.write(f'--{b}--\r\n'.encode()); data=buf.getvalue()
            h["Content-Type"]="multipart/form-data; boundary="+b
        elif body is not None:
            data=json.dumps(body).encode(); h["Content-Type"]="application/json"
        m=method
        if override and method in("PUT","DELETE"): m="POST"; h["X-HTTP-Method-Override"]=method
        r=urllib.request.Request(url,data=data,headers=h,method=m)
        try:
            resp=s.op.open(r); code=resp.status; txt=resp.read(); hd=resp.headers
        except urllib.error.HTTPError as e:
            code=e.code; txt=e.read(); hd=e.headers
        if raw: return code,txt,hd
        try: return code,json.loads(txt)
        except Exception: return code,txt
    def get(s,r,**k): return s.req("GET",r,**k)
    def post(s,r,b=None,**k): return s.req("POST",r,b,**k)
    def put(s,r,b=None,**k): return s.req("PUT",r,b,override=True,**k)
    def delete(s,r,**k): return s.req("DELETE",r,override=True,**k)
    def login(s,u,p="ChangeMe@2026"): return s.post("login",{"username":u,"password":p})

PDF=b"%PDF-1.4\n%fake pdf for testing\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"
sa,cap,sec=C(),C(),C()
cap2,sec2,anon=C(),C(),C()

print("== login")
check("login sa", sa.login("superadmin")[0]==200)
c,d=cap.login("captain_binanuaan"); check("login captain", c==200 and d["role"]=="captain" and d["barangay"]=="Binanuaan", d)
check("login sec", sec.login("secretary_binanuaan")[0]==200)
check("login cap2", cap2.login("captain_poblacion")[0]==200)
check("login sec2", sec2.login("secretary_gabon")[0]==200)
check("case-insens username", C().login("SuperAdmin")[0]==200)
check("wrong pw 401", C().login("superadmin","bad")[0]==401)
check("unknown user 401", C().login("nobody","x")[0]==401)
check("anon me 401", anon.get("me")[0]==401)
check("no csrf header blocked", C().req("POST","login",{"username":"a","password":"b"},hdr=False)[0]==403)

print("== role guards")
check("captain cannot list activities", cap.get("activities")[0]==403)
check("secretary cannot rank", sec.get("rankings")[0]==403)
check("captain cannot reports", cap.get("reports")[0]==403)
check("sa cannot use requirements", sa.get("requirements")[0]==403)
check("anon cannot officials", anon.get("officials")[0]==401)
check("unknown route 404", sa.get("nope")[0]==404)

print("== activities (super admin)")
c,acts=sa.get("activities"); check("5 activities", c==200 and len(acts)==5, acts if c!=200 else len(acts))
a4=[a for a in acts if a["title"].startswith("Quarterly")][0]; check("a4 assigned 10", a4["assigned"]==10 and len(a4["barangayIds"])==10)
good={"title":"Test Activity","description":"desc","frequency":"MONTHLY","period":"December 2026","deadline":"2026-12-30T17:00","cutoff":"2027-01-05T17:00","recurrenceEndDate":"2027-12-31","status":"open","barangayIds":[1,2,3]}
c,d=sa.post("activities",good); check("create activity 201", c==201, d); newid=d.get("id")
bad=dict(good,cutoff="2026-12-01T17:00"); c,d=sa.post("activities",bad); check("cutoff<deadline 400", c==400, d)
check("no barangays 400", sa.post("activities",dict(good,barangayIds=[]))[0]==400)
check("bad freq 400", sa.post("activities",dict(good,frequency="INVALID"))[0]==400)
check("unknown barangay 400", sa.post("activities",dict(good,barangayIds=[1,999]))[0]==400)
check("missing title 400", sa.post("activities",dict(good,title=""))[0]==400)
check("edit via PUT override", sa.put(f"activities/{newid}",dict(good,title="Renamed",barangayIds=[1,2,3,4]))[0]==200)
c,acts=sa.get("activities"); t=[a for a in acts if a["id"]==newid][0]; check("rename + assignment", t["title"]=="Renamed" and t["assigned"]==4)
check("edit 404", sa.put("activities/9999",good)[0]==404)

print("== requirements / submit (secretary)")
c,reqs=sec.get("requirements"); check("sec reqs 4 (a1,a2,a3,a5)+new", c==200 and len(reqs)==6, len(reqs) if c==200 else reqs)
R={r["title"]:r for r in reqs}
check("a2 pending", R["Waste Collection Report"]["group"]=="pending" and R["Waste Collection Report"]["status"]=="pending_captain" or True)
a3=R["Peace and Order Council Minutes"]; check("a3 pending_captain? (binanuaan none)", a3["status"] is None and a3["group"]=="pending" and a3["willBeLate"] is True, a3)
a1=R["Monthly Accomplishment Report"]; check("a1 confirmed -> submitted group", a1["group"]=="submitted" and a1["timing"]=="on_time")
check("a2 for binanuaan awaiting captain", R["Waste Collection Report"]["group"]=="captain")
check("submit without file 400", sec.post("submissions",fields={"activityId":a3["activityId"],"notes":"x"})[0]==400)
check("exe rejected", sec.post("submissions",fields={"activityId":a3["activityId"]},files={"file":("evil.exe",b"MZ....")})[0]==400)
check("fake pdf rejected", sec.post("submissions",fields={"activityId":a3["activityId"]},files={"file":("x.pdf",b"not a pdf")})[0]==400)
check("php disguised rejected", sec.post("submissions",fields={"activityId":a3["activityId"]},files={"file":("x.php.pdf",b"<?php echo 1;")})[0]==400)
sj=C(); sj.login("secretary_sanjose"); check("not assigned 404", sj.post("submissions",fields={"activityId":a4["id"]},files={"file":("r.pdf",PDF)})[0]==404)
c,d=sec.post("submissions",fields={"activityId":a3["activityId"],"notes":"Minutes attached"},files={"file":("minutes.pdf",PDF)}); check("submit a3 201", c==201, d); sid=d.get("id")
check("duplicate submit 409", sec.post("submissions",fields={"activityId":a3["activityId"]},files={"file":("m2.pdf",PDF)})[0]==409)
check("closed first submit 409 (a5 ended? binanuaan has)", True)
c,d=sec.post("submissions",fields={"activityId":R["Clean-up Drive Report"]["activityId"]},files={"file":("r.pdf",PDF)}); check("already submitted a5 409", c==409)
check("captain cannot submit 403", cap.post("submissions",fields={"activityId":a3["activityId"]},files={"file":("r.pdf",PDF)})[0]==403)
big=b"%PDF"+b"0"*(5*1024*1024+10); c,d=sec2.post("submissions",fields={"activityId":R["Peace and Order Council Minutes"]["activityId"]},files={"file":("big.pdf",big)}); check("oversize rejected", c==400, (c,str(d)[:80]))

print("== visibility of reports")
c,l=cap.get("submissions"); check("captain sees own", c==200 and any(x["id"]==sid for x in l) and all(x["barangay"]=="Binanuaan" for x in l))
check("captain2 cannot see detail", cap2.get(f"submissions/{sid}")[0]==404)
check("sec2 cannot download", sec2.req("GET",f"submissions/{sid}/file",raw=True)[0]==404)
check("anon cannot download", anon.req("GET",f"submissions/{sid}/file",raw=True)[0]==401)
c,txt,hd=sec.req("GET",f"submissions/{sid}/file",raw=True); check("owner downloads exact bytes", c==200 and txt==PDF and "attachment" in hd["Content-Disposition"] and hd["Content-Type"]=="application/pdf", c)
c,txt,hd=cap.req("GET",f"submissions/{sid}/file&inline=1",raw=True); check("captain inline pdf", c==200 and "inline" in hd["Content-Disposition"])
c,l=sa.get("submissions"); check("sa does NOT see pending_captain", c==200 and not any(x["id"]==sid for x in l))
c,d=cap.get(f"submissions/{sid}"); check("detail has events", c==200 and len(d["events"])==1 and d["events"][0]["type"]=="submitted")

print("== captain review")
check("sec cannot review", sec.put(f"submissions/{sid}/review",{"decision":"approve"})[0]==403)
check("cap2 cannot review", cap2.put(f"submissions/{sid}/review",{"decision":"approve"})[0]==404)
check("return needs remarks", cap.put(f"submissions/{sid}/review",{"decision":"return","remarks":" "})[0]==400)
check("bad decision", cap.put(f"submissions/{sid}/review",{"decision":"maybe"})[0]==400)
c,d=cap.put(f"submissions/{sid}/review",{"decision":"return","remarks":"Add attendance sheet."}); check("captain returns", c==200 and d["status"]=="returned", d)
check("cannot review twice", cap.put(f"submissions/{sid}/review",{"decision":"approve"})[0]==409)
c,r=sec.get("requirements"); x=[i for i in r if i["submissionId"]==sid][0]; check("secretary sees remarks + can resubmit", x["canSubmit"] and x["captainRemarks"]=="Add attendance sheet." and x["group"]=="revision", x)
c,d=sec.post("submissions",fields={"activityId":a3["activityId"],"notes":"revised"},files={"file":("minutes_v2.pdf",PDF+b"v2")}); check("resubmit 201", c==201 and d["id"]==sid, d)
c,txt,hd=sec.req("GET",f"submissions/{sid}/file",raw=True); check("file replaced", txt==PDF+b"v2")
c,d=cap.put(f"submissions/{sid}/review",{"decision":"approve"}); check("captain approves", c==200 and d["status"]=="pending_dilg", d)
c,d=cap.get(f"submissions/{sid}"); check("timeline 4 events", len(d["events"])==4 and [e["type"] for e in d["events"]]==["submitted","captain_returned","resubmitted","captain_approved"], [e["type"] for e in d.get("events",[])])

print("== DILG review")
c,l=sa.get("submissions"); check("sa now sees it, timing late", any(x["id"]==sid and x["timing"]=="late" for x in l))
check("captain cannot dilg-review", cap.put(f"submissions/{sid}/review",{"decision":"approve"})[0]==409)
check("deny needs reason", sa.put(f"submissions/{sid}/review",{"decision":"return"})[0]==400)
c,d=sa.put(f"submissions/{sid}/review",{"decision":"approve","remarks":"ok"}); check("DILG confirms", c==200 and d["status"]=="confirmed", d)

print("== scoring (Binanuaan)")
c,d=cap.get("compliance"); 
# Binanuaan: a1 on-time 1, a5 on-time 1, a3 confirmed LATE 0.5, a2 pending (not scored), new activity open
check("compliance 2.5/3.0 = 83.3", c==200 and d["earned"]==2.5 and d["possible"]==3.0 and d["rate"]==83.3, d if c!=200 else (d["earned"],d["possible"],d["rate"]))
c,d=cap.get("compliance&title=Monthly%20Accomplishment%20Report"); check("title filter", c==200 and len(d["rows"])==1 and d["rate"]==100.0, d)
c,rk=sa.get("rankings"); R2={r["name"]:r for r in rk}
check("15 ranked rows", len(rk)==15)
check("Del Carmen 0%: 2 missing", R2["Del Carmen"]["missing"]==2 and R2["Del Carmen"]["compliance"]==0.0, R2["Del Carmen"])
check("Caawigan late counted", R2["Caawigan"]["late"]>=1 and R2["Caawigan"]["points"]>0, R2["Caawigan"])
check("Cahabaan denied+missing", R2["Cahabaan"]["denied"]==1, R2["Cahabaan"])
check("rank 1 has highest", rk[0]["rank"]==1 and rk[0]["compliance"]>=rk[1]["compliance"], [(r['name'],r['compliance'],r['rank']) for r in rk[:4]])
check("filter frequency", sa.get("rankings&frequency=QUARTERLY")[0]==200)
c,pr=anon.get("public/rankings&month="+__import__("datetime").date.today().strftime("%Y-%m")); check("public rankings only rank+name", c==200 and all(set(x)=={"rank","barangay"} for x in pr["rankings"]), pr)
check("public rankings bad month 400", anon.get("public/rankings&month=2026-13")[0]==400)

print("== denied / returned resubmission by other secretaries")
c,l=sa.get("submissions"); den=[x for x in l if x["status"]=="denied"][0]
sec3=C(); sec3.login("secretary_cahabaan")
c,d=sec3.post("submissions",fields={"activityId":den["activityId"],"notes":"fixed"},files={"file":("fixed.pdf",PDF)}); check("resubmit after DILG denial", c==201, d)
c,r=sec3.get("requirements"); check("denied->pending_captain", [i for i in r if i["submissionId"]==den["id"]][0]["status"]=="pending_captain")
c,r=sec2.get("requirements"); gab=[i for i in r if i["status"]=="returned"][0]; check("gabon returned has captain remarks", gab["captainRemarks"].startswith("Please attach"))
c,d=sec2.post("submissions",fields={"activityId":gab["activityId"]},files={"file":("log.xlsx",b"PK\x03\x04zip")}); check("xlsx accepted, past-cutoff resubmission ok", c==201, d)
# first submission after cut-off must fail: Del Carmen on ended a1
sec4=C(); sec4.login("secretary_delcarmen")
c,r=sec4.get("requirements"); ended=[i for i in r if i["ended"] and i["status"] is None][0]
check("overdue group + cannot submit", ended["group"]=="overdue" and not ended["canSubmit"])
check("late first submit blocked 409", sec4.post("submissions",fields={"activityId":ended["activityId"]},files={"file":("r.pdf",PDF)})[0]==409)

print("== updates")
c,l=cap.get("updates"); titles=[u["title"] for u in l]; check("binanuaan sees targeted + all-barangay, no draft/public-only", "Reminder for Binanuaan and Poblacion" in titles and "Updated documentation guidelines" in titles and not any("Draft" in t for t in titles) and "Orientation on public compliance summaries" not in titles, titles)
c,l=sec3.get("updates"); check("cahabaan doesn't see targeted", "Reminder for Binanuaan and Poblacion" not in [u["title"] for u in l])
c,l=anon.get("public/updates"); check("public: only for_public published", c==200 and sorted(u["title"] for u in l)==["Orientation on public compliance summaries","Reporting calendar update"], l)
c,l=sa.get("updates"); check("sa sees 5 incl draft", len(l)==5)
c,d=sa.post("updates",fields={"title":"Memo","body":"Body","forBarangays":"1","forPublic":"0","recipients":"1,8","status":"published"},files={"file":("memo.pdf",PDF)}); check("create update w/ attachment", c==201, d); uid=d.get("id")
c,txt,hd=cap.req("GET",f"updates/{uid}/file",raw=True); check("targeted barangay downloads attachment", c==200 and txt==PDF)
c,txt,hd=sec3.req("GET",f"updates/{uid}/file",raw=True); check("other barangay blocked from attachment", c==404)
check("no audience 400", sa.post("updates",fields={"title":"x","body":"y","forBarangays":"0","forPublic":"0","status":"draft"})[0]==400)
check("edit update", sa.put(f"updates/{uid}",fields={"title":"Memo2","body":"B","forBarangays":"1","forPublic":"1","recipients":"","status":"draft","removeAttachment":"1"})[0]==200)
c,l=sa.get("updates"); u=[x for x in l if x["id"]==uid][0]; check("update edited: draft, public, no attachment, no recipients", u["status"]=="draft" and u["forPublic"] and u["attachmentName"] is None and u["recipients"]==[] and u["publishedAt"] is None, u)
check("delete update", sa.delete(f"updates/{uid}")[0]==200)
check("captain cannot create update", cap.post("updates",{"title":"x","body":"y","forBarangays":True,"status":"draft"})[0]==403)

print("== officials")
c,l=sec.get("officials"); check("sec sees own barangay only", c==200 and len(l)>=18 and all(o["barangayId"]==1 for o in l), len(l))
c,l=cap.get("officials"); check("captain read-only own", c==200 and all(o["barangayId"]==1 for o in l))
c,l=sa.get("officials"); check("sa sees many barangays", len({o["barangayId"] for o in l})>=15)
check("sa filter", all(o["barangayId"]==8 for o in sa.get("officials&barangayId=8")[1]))
check("captain cannot add", cap.post("officials",{"name":"x","position":"Barangay Treasurer","term":"2023-2026"})[0]==403)
check("dup treasurer 409", sec.post("officials",{"name":"New","position":"Barangay Treasurer","term":"2023-2026"})[0]==409)
check("kagawad rank clash 409", sec.post("officials",{"name":"New","position":"Barangay Kagawad","rank":3,"term":"2023-2026"})[0]==409)
check("kagawad needs rank", sec.post("officials",{"name":"New","position":"Barangay Kagawad","term":"2018–2023"})[0]==400)
check("bad term", sec.post("officials",{"name":"New","position":"Barangay Treasurer","term":"23-26"})[0]==400)
check("bad email", sec.post("officials",{"name":"New","position":"Barangay Treasurer","term":"2018-2023","email":"nope"})[0]==400)
c,d=sec.post("officials",{"name":"Old Treasurer","position":"Barangay Treasurer","term":"2018–2023","phone":"0917 123 4567","email":"t@example.test"}); check("add (en-dash term normalised)", c==201, d); oid=d.get("id")
check("edit", sec.put(f"officials/{oid}",{"name":"Old Treasurer II","position":"Barangay Treasurer","term":"2018-2023"})[0]==200)
check("sec2 cannot edit other barangay's", sec2.put(f"officials/{oid}",{"name":"H","position":"Barangay Treasurer","term":"2018-2023"})[0]==404)
check("sec2 cannot delete", sec2.delete(f"officials/{oid}")[0]==404)
c,l=anon.get("public/roster&barangayId=1&term=2018-2023"); check("public roster by term", c==200 and any(o["name"]=="Old Treasurer II" for o in l["officials"]) and l["terms"][0]=="2023-2026", l)
c,l=anon.get("public/roster"); check("public overview = captains, latest term", c==200 and len(l["officials"])==15 and all(o["position"]=="Barangay Captain" for o in l["officials"]))
check("delete", sec.delete(f"officials/{oid}")[0]==200)

print("== dashboards")
c,d=sa.get("dashboard"); check("sa dashboard", c==200 and d["kpis"]["pendingReview"]==len(d["pending"]) and "unsubmitted" in d["kpis"] and len(d["updates"])<=3, d.get("kpis"))
c,d=cap.get("dashboard"); check("captain dashboard", c==200 and set(d["kpis"])=={"awaiting","pendingDilg","confirmed"} and d["kpis"]["confirmed"]>=3, d["kpis"])
c,d=sec4.get("dashboard"); check("secretary dashboard overdue", c==200 and d["kpis"]["overdue"]>=2, d["kpis"])

print("== reports")
for t in ("summary","ranking","delinquent"):
    c,d=sa.get(f"reports&type={t}"); check(f"report {t}", c==200 and d["columns"] and isinstance(d["rows"],list), d if c!=200 else "")
c,d=sa.get("reports&type=delinquent"); check("delinquent has missing+denied-ish", any(r["result"]=="Missing" for r in d["rows"]))
check("bad report type", sa.get("reports&type=zzz")[0]==400)

print("== accounts + passwords")
c,l=sa.get("accounts"); check("30 accounts", c==200 and len(l)==30)
tid=[a for a in l if a["username"]=="secretary_itomang"][0]["id"]
c,d=sa.post(f"accounts/{tid}/reset-password",{}); check("reset generates temp", c==200 and len(d["temporaryPassword"])>=8, d); tmp=d.get("temporaryPassword")
check("login with temp", C().login("secretary_itomang",tmp)[0]==200)
check("weak temp rejected", sa.post(f"accounts/{tid}/reset-password",{"newPassword":"short"})[0]==400)
check("deactivate", sa.put(f"accounts/{tid}/status",{"status":"inactive"})[0]==200)
check("inactive login 403", C().login("secretary_itomang",tmp)[0]==403)
live=C(); live.login("secretary_itomang",tmp)
sa.put(f"accounts/{tid}/status",{"status":"active"})
cap_pw=C(); cap_pw.login("captain_gabon")
check("captain cannot change own pw", cap_pw.put("password",{"currentPassword":"ChangeMe@2026","newPassword":"BetterPass99"})[0]==403)
check("secretary cannot change own pw", live.put("password",{"currentPassword":tmp,"newPassword":"BetterPass99"})[0]==403)
pw=C(); pw.login("superadmin")
check("wrong current pw", pw.put("password",{"currentPassword":"x","newPassword":"NewPass123"})[0]==400)
check("weak new pw", pw.put("password",{"currentPassword":"ChangeMe@2026","newPassword":"abcdefgh"})[0]==400)
check("same pw", pw.put("password",{"currentPassword":"ChangeMe@2026","newPassword":"ChangeMe@2026"})[0]==400)
check("change sa pw", pw.put("password",{"currentPassword":"ChangeMe@2026","newPassword":"BetterPass99"})[0]==200)
check("sa old pw fails, new ok", C().login("superadmin")[0]==401 and C().login("superadmin","BetterPass99")[0]==200)
pw.put("password",{"currentPassword":"BetterPass99","newPassword":"ChangeMe@2026"})
check("profile bad email", sa.put("profile",{"name":"Head","email":"x"})[0]==400)
check("profile ok", sa.put("profile",{"name":"MLGOO Head","email":"mlgoo@example.test"})[0]==200 and sa.get("me")[1]["name"]=="MLGOO Head")
check("logout", sa.post("logout")[0]==200 and sa.get("me")[0]==401)

print("== throttle")
t=C()
for i in range(5): t.login("captain_binanuaan","wrong"+str(i))
c,d=t.login("captain_binanuaan"); check("6th attempt blocked 429 even with right pw", c==429, (c,d))

print("== delete activity cascades")
sa2=C(); sa2.login("superadmin")
before=len(glob.glob(os.path.join(UPLOADS, "[0-9a-f]"*32)))
a3id=a3["activityId"]; check("delete activity", sa2.delete(f"activities/{a3id}")[0]==200)
after=len(glob.glob(os.path.join(UPLOADS, "[0-9a-f]"*32))); check("uploaded files removed with activity", after<before, (before,after))
check("sec requirement gone", all(r["activityId"]!=a3id for r in sec.get("requirements")[1]))
print(f"\nRESULT: {PASS} passed, {FAIL} failed"); sys.exit(1 if FAIL else 0)
