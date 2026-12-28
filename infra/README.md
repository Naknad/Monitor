# Monitor appliance for Windows hosts

One-command creation of a headless VirtualBox VM running Zabbix 8.0 (the Monitor
backend) on Ubuntu 24.04, provisioned with baseline production hardening.

## Requirements

- Windows 10/11 with VirtualBox 7.x installed.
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

## What it does

1. Downloads the Ubuntu 24.04 cloud image (cached in `-WorkDir`).
2. Generates a dedicated ed25519 SSH key and a cloud-init seed ISO (IMAPI2).
3. Creates a headless VM (2 vCPU / 4 GB / 20 GB by default) with NAT port
   forwards: SSH/HTTP bound to `-BindAddress`, agent (10051) to
   `-AgentBindAddress` (both loopback by default).
4. Waits for SSH + cloud-init, then provisions the guest:
   PostgreSQL 16, Zabbix 8.0 server/frontend/agent2/sender, schema import,
   service autostart.
5. Replaces the default `Admin/zabbix` login with a generated password and
   verifies the API end to end.
6. Optionally (`-AutoStart`) registers a logon scheduled task to boot the VM.

## Hardening applied

- Generated DB and Zabbix Admin passwords; `credentials.json` and the workdir
  carry a user-only NTFS ACL.
- SSH: key-only, no root login, no X11 forwarding.
- UFW: default deny incoming; SSH/HTTP/agent (10051) accepted only from the
  VirtualBox NAT subnet (the only path host traffic can take).
- `unattended-upgrades` for security patches; initial `apt upgrade`.
- Apache `ServerTokens Prod`, `ServerSignature Off`, `TraceEnable Off`;
  PHP `expose_php Off`.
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

## Limits and notes

- A VirtualBox appliance is a single-node environment: no HA, no TLS termination.
  For exposed deployments put a reverse proxy with TLS in front and change
  `-BindAddress` deliberately; the guest firewall still limits inbound paths.
- Zabbix 8.0 requires MySQL >= 8.4 or PostgreSQL >= 13; the appliance uses
  PostgreSQL 16 from Ubuntu 24.04.
- Point the SPA dev server at the appliance: `VITE_API_TARGET` in `web/.env.local`
  (printed by the script at the end).
- Remove the appliance: `VBoxManage controlvm <name> poweroff`, then
  `VBoxManage unregistervm <name> --delete`, then delete `-WorkDir`.