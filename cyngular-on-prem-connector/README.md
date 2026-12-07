# Cyngular On-Prem Connector

## Download

| Package | Download | SHA-256 |
|---------|----------|---------|
| Windows x64 (EXE) | [Download](downloads/cyngular-connector-windows-x64.exe) | `e462b184b0c6b09bfde9971883ed9e863dc1c21db8560fa24fe611c55d27f260` |
| Windows x64 (MSI) | [Download](downloads/cyngular-connector-windows-x64.msi) | `915802d2b7db4ad0f2b68b982e4edfa4d9a487e78eccb99dc6b4282f6c1c20ad` |

Verify the checksum (PowerShell):

```powershell
Get-FileHash .\cyngular-connector-windows-x64.exe -Algorithm SHA256
```

## Installation Instructions

Install the connector on the dedicated Windows server. If you collect Windows Event Logs, this is also your Windows Event Collector (WEC).

### Before you start

- 64-bit Windows Server with 5 GB free under `C:\ProgramData`, for the event buffer that covers network outages.
- Outbound HTTPS (TCP 443) to `connect.cyngular.ai`, directly or through a proxy. No inbound ports are needed.
- If a TLS-inspecting proxy is in the way, its root CA must be in the machine's *Trusted Root Certification Authorities* store.
- The Site Token from the On-Prem Connector integration in the Cyngular platform.

### Install

1. Download the MSI above and check its SHA-256.
2. From an elevated command prompt, in the folder with the MSI, run:

   ```
   msiexec /i cyngular-connector-windows-x64.msi /qn TOKEN=<site token>
   ```

   Through a proxy, add `PROXYURL=http://<proxy>:<port>`.
3. The installer registers the connector with Cyngular and starts the **Cyngular On-Prem Connector** service. If registration fails, the installation rolls back.

The Site Token does not expire, but it registers a connector only while none is registered. To move the connector to another server, revoke it in the platform first.

If your proxy needs a password, keep it off the command line, since command lines can be audited. Install without it, then set the full proxy URL as the `ProxyUrl` string value under `HKLM\SYSTEM\CurrentControlSet\Services\CyngularConnector\Parameters` in `regedit` and restart the service.

### Check that it works

- `Get-Service CyngularConnector` shows `Running`.
- The connector shows as connected in the platform within a few minutes.

### Upgrade and uninstall

- **Upgrade:** run the newer MSI the same way, without `TOKEN`. The registration and settings are kept.
- **Uninstall:** remove *Cyngular On-Prem Connector* in *Apps & features*, or run `msiexec /x cyngular-connector-windows-x64.msi /qn`.

### Troubleshooting

The connector keeps no log files. It writes to *Event Viewer → Windows Logs → Application*, source `CyngularConnector`:

```powershell
Get-WinEvent -FilterHashtable @{LogName='Application'; ProviderName='CyngularConnector'} -MaxEvents 30 | Format-List TimeCreated, LevelDisplayName, Message
```

| Symptom | What to do |
|---------|------------|
| The installation rolled back | The Application log says why: a wrong token, a connector already registered, or no route to the API |
| The service can't start, error 1069 | A Group Policy defines *Log on as a service*. Add `NT SERVICE\ALL SERVICES` to it, and the service's Active Directory account if you set one |
| `the service account is not in Event Log Readers` | A Group Policy manages that group. Add `NT SERVICE\CyngularConnector` to it and restart the service |
| `certificate verify failed` | The root CA of the Cyngular API or of your inspecting proxy is missing from *Trusted Root Certification Authorities* |
