/* chalktalk data "opening_summary": written by exporters/opening_summary.py on 2026-10-13T00:18:24-04:00. Do not edit by hand:
   re-run the exporter (chalktalk data build). Strict JSON between the first line "{" and the last line "}". */
(window.CHALKTALK_DATA = window.CHALKTALK_DATA || []).push(
{
  "chalktalk_data": 1,
  "name": "opening_summary",
  "provenance": {
    "producer": "exporters/opening_summary.py",
    "producer_sha256": "e12b8d3a516d58e99ad6b21ed6b7b39070ea0d52ab4b6bafd333a5c6e3b77640",
    "kind": "derived",
    "inputs": [
      {
        "path": "assets/opening-applications/sources.json",
        "sha256": "2074c0c1c341f478a90438f8f90cbd82a873cc94697e1d7910bb61a17458222c",
        "bytes": 3263
      }
    ],
    "produced_at": "2026-10-13T00:18:24-04:00",
    "python": "3.12.14",
    "chalktalk": "0.1.0",
    "checks": [
      {
        "name": "two ordered exponents from the supplied summary",
        "ok": true
      }
    ],
    "notes": "Aggregate opening summary across application-specific benchmarks; individual results, hardware and training regimes differ."
  },
  "values": {
    "opening_summary": {
      "base": 10,
      "lower": 2,
      "upper": 7
    }
  }
}
);
