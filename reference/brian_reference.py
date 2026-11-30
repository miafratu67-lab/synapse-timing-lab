"""Independent Brian 2 event-scheduled reference for Synapse Timing Lab."""
import argparse
import json
from pathlib import Path

import brian2 as b

TIE_ORDER_PRE = -1
TIE_ORDER_POST = 1


def run_case(settings):
    b.start_scope()
    b.prefs.codegen.target = "numpy"
    clock = b.Clock(dt=1 * b.ms)
    anchors = [65 + train * settings["interval"] + spike * 5
               for train in range(settings["pairs"])
               for spike in range(settings["burst"])]
    pres = sorted(anchors)
    posts = sorted(t + settings["delay"] for t in anchors)
    pre = b.SpikeGeneratorGroup(1, [0] * len(pres), pres * b.ms,
                               sorted=True, clock=clock)
    post = b.SpikeGeneratorGroup(1, [0] * len(posts), posts * b.ms,
                                sorted=True, clock=clock)
    namespace = {
        "tau_pre": settings["tauPre"] * b.ms,
        "tau_post": settings["tauPost"] * b.ms,
        "potentiation": settings["gain"],
        "depression": settings["gain"] * settings["depression"],
    }
    synapse = b.Synapses(pre, post, """
        w : 1
        da/dt = -a / tau_pre : 1 (event-driven)
        dz/dt = -z / tau_post : 1 (event-driven)
        """,
        on_pre="w = clip(w - depression * z, 0, 1); a += 1",
        on_post="w = clip(w + potentiation * a, 0, 1); z += 1",
        namespace=namespace, clock=clock)
    synapse.connect()
    synapse.pre.order = TIE_ORDER_PRE
    synapse.post.order = TIE_ORDER_POST
    synapse.w = settings["weight"]
    b.Network(pre, post, synapse).run((max(pres[-1], posts[-1]) + 2) * b.ms)
    return {"settings": settings, "finalWeight": float(synapse.w[0])}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("cases", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    cases = json.loads(args.cases.read_text())
    results = [run_case(settings) for settings in cases]
    args.output.write_text(json.dumps(
        {"engine": "Brian2", "version": b.__version__, "results": results},
        indent=2, allow_nan=False) + "\n")


if __name__ == "__main__":
    main()
