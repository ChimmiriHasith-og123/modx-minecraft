# Server Doctor & Performance Intelligence

MODX Doctor includes a dedicated **Server Doctor & Performance** tab and **Performance Guide** powered by real user-supplied measurements only.

## Strict Honesty Rule
MODX never fabricates live server TPS, MSPT, CPU, RAM, or ping readings. When no real capture is loaded, no charts or numbers are synthesized.

## Supported Real Inputs
1. **Spark JSON Metadata (`?raw=1`)**: Paste or drop JSON downloaded from `https://spark.lucko.me/<capture-id>?raw=1`. MODX parses `metadata.platformStatistics` (`tps`, `mspt`, `memory.heap`, `cpu.processUsage`, `gc`, `playerCount`, `entityCount`).
2. **Manual Measurements**: Enter TPS, MSPT, ping, client FPS, heap RAM used/allocated, or loaded entity count.
3. **Server Log Excerpt**: Detects warnings such as `"Can't keep up! Running ...ms behind"`.

## How Bottlenecks Are Separated
- **Low client FPS + healthy TPS (~20)**: Client rendering bottleneck (shaders, render distance, GPU).
- **Low TPS / high MSPT (>50 ms)**: Server main-thread simulation overload.
- **High ping + healthy TPS (~20)**: Network latency/routing rather than server tick slowdown.
- **High heap ratio (≥88%) or GC pauses (≥150 ms)**: Memory pressure or stop-the-world GC tuning issue.

Official reference guides:
- [Spark Tick Loop Guide](https://spark.lucko.me/docs/guides/Tick-Loop)
- [Spark Finding the Cause of Lag Spikes](https://spark.lucko.me/docs/guides/Finding-the-cause-of-lag-spikes)
- [Minecraft Wiki Server Setup](https://minecraft.wiki/w/Tutorials/Setting_up_a_server)
