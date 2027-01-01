# 02 — Portable MariaDB 10.4.32 Environment Verification

**Status:** ✅ **VERIFIED & SHUT DOWN CLEANLY AFTER TESTING**

| Field | Value |
|---|---|
| Official Source | `https://archive.mariadb.org/mariadb-10.4.32/winx64-packages/mariadb-10.4.32-winx64.zip` |
| ZIP Size | `74,462,315` bytes |
| Official SHA-256 | `c7239062b1e491c8292ed53f38da633f0642c9e5b78a08673fdb4919ee7194bc` |
| Verified SHA-256 | `c7239062b1e491c8292ed53f38da633f0642c9e5b78a08673fdb4919ee7194bc` (**MATCH: True**) |
| Extract Directory | `D:\Tools\mariadb-10.4.32-extract\mariadb-10.4.32-winx64` |
| Separate Data Directory | `D:\Tools\mariadb-10.4.32-data` |
| Runtime Identity | `10.4.32-MariaDB`, port `3307`, bound strictly to `127.0.0.1` |
| Buffer Pool | `64M` (conservative for 7.85 GB host) |
| Windows Service / Auto-Start | **None** (started manually & shut down cleanly via `mysqladmin shutdown`) |
| Existing XAMPP `10.11.16` | **Completely untouched** |
