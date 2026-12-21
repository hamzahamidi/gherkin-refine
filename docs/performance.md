# Performance

`npm run bench` creates representative three-step Feature files, then measures `lintFiles` at 1, 100, and 1,000 files with concurrency 8. It reports elapsed time, diagnostic count, and sampled peak resident memory.

One local run on Node.js 26.5.1 produced:

| Files | Elapsed time | Peak resident memory | Diagnostics |
| ---: | ---: | ---: | ---: |
| 1 | 6.7 ms | 66.7 MiB | 0 |
| 100 | 16.3 ms | 70 MiB | 0 |
| 1,000 | 102 ms | 85.1 MiB | 0 |

These are single-run measurements from one machine, not performance guarantees. The first measurement is the first lint call in the process. Later measurements reuse the loaded runtime. The project has no result cache, so each call reads and parses its files. Peak memory is sampled every 5 ms.

## CLI startup

Measure CLI startup by running each command in a fresh Node.js process. Include a lint command in the comparison since it loads the engine and parses a feature. The library benchmark above measures work inside one process.

On macOS with Node.js 26.15.0, the median of 15 fresh processes per command was 47.8 ms for `--help`, 46.4 ms for `--version`, and 73.1 ms for `--stdin` with a short feature on standard input.
