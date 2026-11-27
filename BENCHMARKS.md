# Motion performance baseline — 2026-11-02

Baseline revision: `726789a` (`feature/stage-2-crdt-sync`). Measurements were made on Windows 11 Pro, Intel Core i5-1235U, Rust 1.91.1, Node 24.11.0, with a **debug** Tauri build and an already-running Vite server. The benchmark used the real Tauri WebView, ProseMirror editor, Yjs, and SeaORM/SQLite command path. A temporary build hook pointed the app at a disposable database; the hook and browser scripts were removed after measurement.

## Results

| Metric | Baseline | Method and scope |
| --- | ---: | --- |
| Process launch → React ready, first launch | 11,802.5 ms | Windows process `StartTime` to `performance.timeOrigin + __motionPerfReady`. This launch also created the disposable SQLite database. |
| Process launch → React ready, subsequent launches | 803.4 ms, 1,141.4 ms; median 972.4 ms | Same measurement, existing disposable database. |
| Navigation → React ready | 287.7, 336.3, 582.0 ms | A temporary `MutationObserver` marked when a workspace was selected and the editor or New page control existed, followed by two animation frames. This is the operational TTI criterion used here. |
| Keystroke → paint opportunity | median 16.6 ms; p95 28.8 ms; max 32.2 ms | 524 `beforeinput` samples during 525 typed characters. Completion was the second `requestAnimationFrame`; it is a paint opportunity, not a physical display or input-device timestamp. |
| `beforeinput` → `input` | median 1.3 ms; p95 2.9 ms; max 7.7 ms | 1,599 samples during a separate 1,600-character rapid typing run. Captures synchronous editor processing, not paint. |
| Idle Rust core | 36.3 MiB working set | Windows process working set after restart with the benchmark document loaded. |
| Idle WebView process group | 461.3 MiB working set sum; renderer 145.1 MiB | WebView2 browser, renderer, GPU, utility, and crashpad processes associated with `com.motion.app`. |
| During rapid typing | Rust core 37.0 MiB; WebView process group 497.6 MiB; renderer 161.5 MiB | Single snapshot taken while the 1,600-character typing run was active. |

The idle core plus WebView working-set sum was **497.6 MiB**; the typing snapshot sum was **534.6 MiB**. Working-set sums can double-count shared mapped pages, and this debug run includes WebView2 GPU and helper processes. These numbers do not establish a release-build private-memory footprint, but they do not demonstrate the sub-200 MiB goal. The editor's synchronous input path is measured in milliseconds, while paint is frame-bound; a literal microsecond keystroke-to-paint target is not achievable on a conventional display. A microsecond target needs to specify a narrower operation.

## Yjs blob database I/O

The benchmark created real Yjs updates with `Y.encodeStateAsUpdate` for text documents of 1 KiB, 64 KiB, and 256 KiB. Each update was saved and read 20 times through Tauri `invoke` → Rust command → SeaORM `save_yjs_state`/`get_yjs_state` → SQLite. Each read checked the returned byte length. Values are wall-clock round trips measured by `performance.now()` in the WebView; they include IPC, JavaScript array serialization, SeaORM entity work, and SQLite I/O. These are **not** isolated SQLite engine times.

| Encoded update | Save median / p95 | Load median / p95 |
| ---: | ---: | ---: |
| 1,045 bytes | 4.8 / 6.5 ms | 3.4 / 4.8 ms |
| 65,558 bytes | 26.9 / 29.1 ms | 18.1 / 24.8 ms |
| 262,166 bytes | 100.3 / 121.0 ms | 59.6 / 78.3 ms |

The current `open_db` source submits WAL, synchronous, foreign-key, cache, mmap, and other PRAGMAs in one SQL string. A separate SQLite connection confirmed `journal_mode=wal` for the disposable database. Connection-local settings cannot be verified from that separate connection; Phase 2 should query each setting on the SeaORM connection before changing it. Payload-size scaling also warrants separating IPC serialization from actual SQLite time.

## Reproduction and limits

1. Build the desktop app with `cargo build --locked` in `frontend/src-tauri` and run the existing Vite server on port 1420.
2. For boot timing, record the Rust process's Windows `StartTime` and mark React readiness after workspace selection plus two animation frames. The reported ready mark came from temporary early-page instrumentation removed before this commit.
3. For editor timing, attach capturing `beforeinput` and `input` listeners to `.ProseMirror`; schedule two animation frames after each input. Type 525 characters for paint timing and 1,600 for synchronous input timing.
4. For database timing, use actual `Y.encodeStateAsUpdate` byte arrays and 20 sequential save/load pairs at each size through the app's Tauri commands. Use a disposable database.
5. For memory, sum Windows working sets for the Rust process and its WebView2 process group, retaining the renderer as a separate number.

This is a **debug, local-machine baseline**, not a release-package or cross-device result. The 11.8-second first launch is a single cold observation and needs repeated cold-start measurement before attributing it to one subsystem. No Phase 2 optimization is included in this commit.

## Phase 2 follow-up — 2026-11-02

After raw Tauri binary IPC and per-connection SQLite PRAGMAs, the same 262,166-byte encoded Yjs update was saved and loaded through the native WebView and SeaORM path. The run used a disposable database, one warm-up pair, then 20 timed save/load pairs. It remains a debug-build, end-to-end IPC measurement; the two changes were not benchmarked separately.

| Operation | Phase 1 median / p95 | Phase 2 median / p95 | Median change |
| --- | ---: | ---: | ---: |
| Save | 100.3 / 121.0 ms | 38.8 / 53.9 ms | 2.6× faster |
| Load | 59.6 / 78.3 ms | 22.9 / 41.9 ms | 2.6× faster |

The SeaORM connection test observed `journal_mode=wal`, `synchronous=1` (NORMAL), `cache_size=-64000`, `temp_store=2` (MEMORY), and an effective `mmap_size=2147418112` bytes. The requested 2 GiB mapping was capped 64 KiB lower by this SQLite build. The app submits these settings through SQLx connection options for every pooled connection.

The editor uses one ProseMirror document, so it has no per-block React virtualizer or React block renderer to unmount or memoize. TanStack Virtual operates on the sidebar page tree with `overscan=8`; Phase 2 memoized those visible page rows and narrowed their store subscriptions. No post-change renderer-memory result was collected, so no RAM reduction is claimed.
