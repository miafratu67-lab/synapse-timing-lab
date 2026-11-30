# Synapse Timing Lab

An interactive, reproducible experiment on spike-timing-dependent plasticity. Open `index.html` in a current browser. The offline interface brings its own engine and styling and needs no server or API key.

## Run an experiment

1. Choose **Isolated pair** and reverse its timing with the control. Compare the sign and magnitude of the weight changes.
2. Choose **Dense triplet bursts**, adjust the repetition interval, and watch the spike raster, clipping count and timing sensitivity map. Click a heatmap cell to apply its protocol.
3. Export a CSV for a trace of each spike, eligibility traces, actual weight change and final weight. Export protocol JSON to repeat the selected experiment with the Brian 2 reference.

## Model

Delay is postsynaptic event time minus presynaptic event time. Each trace decays over the exact elapsed interval. A presynaptic spike decreases weight in proportion to the prior postsynaptic trace; a postsynaptic spike increases weight in proportion to the prior presynaptic trace. Each event increments its own trace and clips the updated weight to [0, 1]. Presynaptic events run before postsynaptic events at simultaneous times.

The heatmap evaluates 61 delays and 13 repetition intervals at current values of the remaining settings. The analytical test uses a single pair, where weight change has a closed form. Repeated bursts can produce accumulation and saturation, so opposite delays need not yield identical magnitudes.

The spikes are externally prescribed and realistic membrane, network and experimental recording effects are outside this simulation. The numerical equivalence check establishes agreement between two implementations of this rule at a set of specified inputs.

## Verify the reference on Brian 2

```sh
node build.mjs
node --test
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r reference/requirements.txt
node reference/cases.mjs > cases.json
python reference/brian_reference.py cases.json brian2-results.json
node reference/compare.mjs brian2-results.json cases.json
```

The same validation runs on GitHub Actions after the repository is pushed. To run a custom experiment, replace `cases.json` with the exported protocol JSON in the Python command, then import `brian2-results.json` into the interface. The report comparison threshold is 10⁻⁹ in final normalised weight. Reports imported into the browser are user-supplied data. The browser displays agreement and coverage for the supplied protocols.

## Source

| File | Purpose |
|---|---|
| `engine.mjs` | Exact event-driven simulation, parameter sweep and report comparison |
| `template.html`, `style.css`, `app.mjs` | Offline interactive experiment workbench |
| `build.mjs` | Dependency-free build of the prebuilt `index.html` |
| `reference/` | Brian 2 adapter, case generator and parity checker |
| `test/` | Analytical, invariance and offline interaction tests |
| `.github/workflows/validate.yml` | GitHub Actions verification and reference report artifact |

### Upstream and scientific references

- [Brian 2 GitHub repository](https://github.com/brian-team/brian2). The reference runner uses its actual SpikeGeneratorGroup and event-driven Synapses APIs. The project does not bundle the Brian 2 package.
- [Brian 2 STDP example](https://github.com/brian-team/brian2/blob/master/examples/synapses/STDP.py). The reference runner applies that modelling pattern to a paired, prescribed spike experiment.
- [Bi and Poo, 1998](https://pubmed.ncbi.nlm.nih.gov/9852584/). Experimental context for spike-order-dependent plasticity. Parameter values in the workbench are illustrative.
