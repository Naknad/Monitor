@echo off
rem SPDX-License-Identifier: AGPL-3.0-only
rem Double-click launcher for the Monitor server installer payload.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-monitor-server.ps1" %*
