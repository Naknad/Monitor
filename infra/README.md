# Monitor appliance for Windows hosts

One-command creation of a headless VirtualBox VM running the Monitor backend
(Zabbix 8.0 server + PostgreSQL 16 on Ubuntu 24.04) and serving the Monitor SPA.
The Zabbix PHP interface is disabled: Apache serves only the SPA and
`api_jsonrpc.php`. Baseline production hardening included.

## One-click installers (.exe)

The friendliest path — no repo, Node.js or pre-installed VirtualBox needed on the
target machine:

- **`Monitor-Server-Setup.exe`** — double-click on the Monitor host. It elevates
  (UAC), installs VirtualBox (via winget) and the OpenSSH client if missing,
  unpacks the bundled pre-built SPA, creates the headless VM, opens the agent
  port to the local network, registers logon autostart, drops a **Monitor**
  desktop shortcut and opens `http://127.0.0.1:8080/`.
- **`Monitor-Agent-Setup.exe`** — double-click on a monitored PC, type the
  Monitor server's LAN IP, confirm UAC; the agent is installed and pointed at the
  server. Then register the host (see below).

Build them on the development machine (needs Node.js; the SFX stub is compiled
with the built-in .NET `csc.exe`, no third-party tools):

```powershell
powershell -ExecutionPolicy Bypass -File infra\build-installers.ps1
# -> release\Monitor-Server-Setup.exe, release\Monitor-Agent-Setup.exe
```

The server installer is `install-monitor-server.ps1` (bundled with the infra
scripts + `web-dist.zip`); it uses `-WebDist` so no Node.js is required at install
time. The agent installer is `install-monitor-agent.ps1`.

## Requirements (script path)

- Windows 10/11 with VirtualBox 7.x installed.
- Node.js 22+ (npm) — to build the SPA (`web/`) before deploying it into the VM.
- OpenSSH client (`ssh`, `scp`, `ssh-keygen`) and `curl` — built into Windows 10+.
- PowerShell 5.1+; run with `-ExecutionPolicy Bypass` if scripts are restricted.
- ~2 GB RAM free for the VM (4 GB allocated by default), ~25 GB disk.

## Usage

```powershell
powershell -ExecutionPolicy Bypass -File infra\setup-monitor-vm.ps1
```

Custom placement and ports:

```powershell
powershell -ExecutionPolicy Bypass -File infra\setup-monitor-vm.ps1 `
  -VmName Monitor -WorkDir D:\monitor-vm -SshPort 2222 -HttpPort 8080 -AutoStart
```

The script is idempotent: an existing VM is reused, provisioning re-runs safely,
and stored credentials are kept. Everything it generates (cloud image, SSH key,
seed ISO, disk, `credentials.json`) lives in `-WorkDir`, never in the repository.

## Daily start

```powershell
powershell -ExecutionPolicy Bypass -File infra\start-monitor.ps1
```

Boots the VM if it is stopped, rebuilds the SPA from `web/`, deploys it into the
guest and opens `http://127.0.0.1:8080/` (Monitor, not the Zabbix UI). Switches:
`-SkipBuild` reuses the existing `web/dist`, `-NoBrowser` skips opening the
browser. `-VmName`, `-WorkDir`, `-SshPort`, `-HttpPort`, `-BindAddress` mirror
the setup script.

## What it does

1. Downloads the Ubuntu 24.04 cloud image (cached in `-WorkDir`).
2. Generates a dedicated ed25519 SSH key and a cloud-init seed ISO (IMAPI2).
3. Creates a headless VM (2 vCPU / 4 GB / 20 GB by default) with NAT port
   forwards: SSH/HTTP bound to `-BindAddress`, agent (10051) to
   `-AgentBindAddress` (both loopback by default).
4. Waits for SSH + cloud-init, then provisions the guest backend:
   PostgreSQL 16, Zabbix 8.0 server/agent2/sender, schema import, service
   autostart.
5. Builds the SPA (`npm run build` in `web/`) and deploys it
   (`deploy-monitor-web.ps1` + guest `monitor-web.sh`): Apache serves the SPA at
   `/` with fallback to `index.html`; the Zabbix PHP UI is disabled
   (`a2disconf zabbix`), only `api_jsonrpc.php` remains reachable — at
   `/api_jsonrpc.php` and the legacy `/zabbix/api_jsonrpc.php`.
6. Replaces the default `Admin/zabbix` login with a generated password and
   verifies the API end to end.
7. Optionally (`-AutoStart`) registers a logon scheduled task to boot the VM.

## Hardening applied

- Generated DB and Zabbix Admin passwords; `credentials.json` and the workdir
  carry a user-only NTFS ACL.
- SSH: key-only, no root login, no X11 forwarding.
- UFW: default deny incoming; SSH/HTTP/agent (10051) accepted only from the
  VirtualBox NAT subnet (the only path host traffic can take).
- `unattended-upgrades` for security patches; initial `apt upgrade`.
- Apache `ServerTokens Prod`, `ServerSignature Off`, `TraceEnable Off`;
  PHP `expose_php Off`.
- Zabbix PHP UI disabled: under `/usr/share/zabbix/ui` only `api_jsonrpc.php`
  is served, everything else is denied.
- Port forwards bind to loopback unless `-BindAddress` / `-AgentBindAddress` say
  otherwise. Re-runs reconcile the forwards on the live VM (`controlvm natpf1`),
  so a changed bind applies without recreating the VM.
- Connecting agents: see [docs/agent2.md](../docs/agent2.md).

## Parameters

| Parameter | Default | Meaning |
|---|---|---|
| `-VmName` | `Monitor` | VirtualBox VM name |
| `-WorkDir` | `%LOCALAPPDATA%\monitor-vm` | Image, keys, disk, credentials |
| `-SshPort` / `-HttpPort` | `2222` / `8080` | Host-side forwarded ports |
| `-BindAddress` | `127.0.0.1` | Bind address of the SSH/HTTP forwards |
| `-AgentBindAddress` | `127.0.0.1` | Bind address of the agent forward (TCP 10051, active checks/trapper). Set `0.0.0.0` or a LAN IP for agents on the local network; a Windows Firewall rule scoped to `LocalSubnet` is added when non-loopback (elevated shell required, otherwise the command is printed) |
| `-MemoryMB` / `-Cpus` / `-DiskGB` | `4096` / `2` / `20` | VM sizing |
| `-VBoxManage` | auto-detected | Path to `VBoxManage.exe` |
| `-AutoStart` | off | Logon scheduled task to boot the VM |

## Agent installer (Windows)

`install-monitor-agent.ps1` (or double-click `install-monitor-agent.cmd`) deploys
Zabbix agent 2 on a monitored Windows machine in one launch:

```powershell
powershell -ExecutionPolicy Bypass -File infra\install-monitor-agent.ps1 <server-ip>
```

The hostname defaults to the computer name; the server IP is positional (the
script asks for it when omitted). Re-runs reconfigure an existing installation.
Full flow: [docs/agent2.md](../docs/agent2.md).

Then register the host in Monitor (on the Monitor host, where
`credentials.json` lives):

```powershell
powershell -ExecutionPolicy Bypass -File infra\register-monitor-host.ps1 `
  -Hostname workstation-01 -AgentIp 192.168.1.20 -Os Windows -Active
```

Creates the host with the stock agent template (`Windows/Linux by Zabbix agent`,
`... active` with `-Active`) in the `Windows servers` / `Linux servers` group
(created when missing) and an agent interface (port 10050). Re-runs are no-ops
for an existing host.

## Limits and notes

- A VirtualBox appliance is a single-node environment: no HA, no TLS termination.
  For exposed deployments put a reverse proxy with TLS in front and change
  `-BindAddress` deliberately; the guest firewall still limits inbound paths.
- Zabbix 8.0 requires MySQL >= 8.4 or PostgreSQL >= 13; the appliance uses
  PostgreSQL 16 from Ubuntu 24.04.
- Point the SPA dev server at the appliance: `VITE_API_TARGET=http://127.0.0.1:8080`
  in `web/.env.local` (printed by the script at the end).
- Host creation, templates and other admin operations not yet implemented in the
  SPA are done via the JSON-RPC API (e.g. `register-monitor-host.ps1`).
- Remove the appliance: `VBoxManage controlvm <name> poweroff`, then
  `VBoxManage unregistervm <name> --delete`, then delete `-WorkDir`.