@echo off
rem SPDX-License-Identifier: AGPL-3.0-only
rem Double-click launcher: asks for the server IP, then elevates and installs.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-monitor-agent.ps1" %*
