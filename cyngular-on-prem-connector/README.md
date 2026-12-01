# Cyngular On-Prem Connector

Integration guide for the Cyngular On-Prem Connector.

## Overview

_TODO: Describe what this integration does and when to use it._

## System Requirements

| Requirement      | Details                                           |
|------------------|---------------------------------------------------|
| Operating system | Windows 10, Windows 11, Windows Server 2016 / 2019 / 2022 / 2025 |
| Architecture     | x64 (64-bit)                                      |
| Privileges       | Local Administrator                               |
| Network          | _TODO: Outbound endpoints and ports_              |

## Download

**Current version:** `0.0.0-example`

| Platform | Package | Use case | SHA-256 | Download |
|----------|---------|----------|---------|----------|
| Windows x64 | EXE | Interactive installation on a single machine | `e462b184b0c6b09bfde9971883ed9e863dc1c21db8560fa24fe611c55d27f260` | [cyngular-connector-windows-x64.exe](downloads/cyngular-connector-windows-x64.exe) |
| Windows x64 | MSI | Silent / mass deployment (GPO, SCCM, Intune) | `915802d2b7db4ad0f2b68b982e4edfa4d9a487e78eccb99dc6b4282f6c1c20ad` | [cyngular-connector-windows-x64.msi](downloads/cyngular-connector-windows-x64.msi) |

All checksums: [SHA256SUMS.txt](downloads/SHA256SUMS.txt)

## Verify the Download

Before installing, verify that the file is authentic and has not been modified.

### 1. Verify the checksum

Open PowerShell in the folder containing the downloaded file and run:

```powershell
Get-FileHash .\cyngular-connector-windows-x64.exe -Algorithm SHA256
```

Confirm that the `Hash` value matches the SHA-256 value listed in the table above (the comparison is case-insensitive).

### 2. Verify the digital signature

```powershell
Get-AuthenticodeSignature .\cyngular-connector-windows-x64.exe | Format-List Status, SignerCertificate
```

Confirm that:

- `Status` is `Valid`
- The signer certificate subject is issued to **Cyngular Security**

Alternatively, right-click the file → **Properties** → **Digital Signatures** tab.

> **Warning:** Do not install the file if the checksum does not match or the signature is not valid. Contact Cyngular support.

## Installation Instructions

### Option A: Interactive installation (EXE)

_TODO: Add step-by-step installation instructions._

### Option B: Silent installation (MSI)

```powershell
msiexec /i cyngular-connector-windows-x64.msi /qn /l*v install.log
```

_TODO: Document required MSI properties (e.g., tenant ID, token)._

## Configuration

_TODO: Describe configuration options._

## Verification

_TODO: Explain how to verify the integration is working._

## Uninstallation

_TODO: Describe how to uninstall the connector._

## Troubleshooting

_TODO: Add common issues and solutions._
