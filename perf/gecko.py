# A Firefox profile of okey.mjs (MOZ_PROFILER_SHUTDOWN, bench.mjs sets it)
# as JSON, per phase: the page's main thread busy, in ms, by category, and
# its longest stretch busy without a break (a long frame) and how many ran
# past 16 ms. The harness's own calls (Playwright's juggler) and the
# profiler's are left out.
#   python3 -I gecko.py gecko.json
import collections, json, sys

g = json.load(open(sys.argv[1]))
cats = [c["name"] for c in g["meta"]["categories"]]


def threads(p):
    yield from p["threads"]
    for sub in p.get("processes", []):
        yield from threads(sub)


def col(tab, name):
    return tab["schema"][name]


def at(row, i):
    # a row can be shorter than its schema: the columns it leaves out are empty
    return row[i] if i < len(row) else None


# the page's main thread: the one with okey.mjs's phase marks
for t in threads(g):
    if t["name"] != "GeckoMain":
        continue
    m = t["markers"]
    di, st = col(m, "data"), col(m, "startTime")
    marks = sorted(
        (r[st], d["name"][6:])
        for r in m["data"]
        if isinstance(d := at(r, di), dict)
        and d.get("type") == "UserTiming"
        and str(d.get("name", "")).startswith("phase:")
    )
    if marks:
        break
S, ft, stt, smp = t["stringTable"], t["frameTable"], t["stackTable"], t["samples"]
interval = g["meta"]["interval"]


def kind(stack):
    """the sample's category, or None when it's idle, the harness's or the profiler's"""
    c = None
    while stack is not None:
        f = stt["data"][stack][col(stt, "frame")]
        if "chrome://juggler" in S[ft["data"][f][col(ft, "location")]]:
            return None
        if c is None:
            c = at(ft["data"][f], col(ft, "category"))
        stack = at(stt["data"][stack], col(stt, "prefix"))
    name = cats[c] if c is not None else "Other"
    return None if name in ("Idle", "Profiler") else name


samples = [(at(r, col(smp, "time")), at(r, col(smp, "stack"))) for r in smp["data"]]
ends = marks + [(samples[-1][0], "end")]


def close(o, run):
    span = run[1] - run[0] + interval
    o["longest"] = max(o["longest"], span)
    o["long"] += span > 16


out = {}
for (a, ph), (b, _) in zip(ends, ends[1:]):
    o = out.setdefault(ph, {"busy": 0, "cats": collections.Counter(), "longest": 0, "long": 0})
    run = None
    for tm, s in samples:
        if not (a <= tm < b):
            continue
        k = kind(s) if s is not None else None
        if k:
            o["busy"] += interval
            o["cats"][k] += interval
            run = run or [tm, tm]
            run[1] = tm
        # a stretch ends at the first sample that isn't busy, or the phase's end
        if not k and run:
            close(o, run)
            run = None
    if run:
        close(o, run)
print(json.dumps({p: {**o, "cats": dict(o["cats"])} for p, o in out.items()}))
