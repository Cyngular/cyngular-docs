# Windows Event Forwarding (WEF) Setup Guide

Configure Windows Event Forwarding so that a Domain Controller forwards its Windows Event Logs to a dedicated Event Collector for centralized monitoring.

## Overview

**Goal:** Configure Windows Event Forwarding (WEF) so that a Domain Controller forwards its Windows Event Logs to a dedicated Event Collector for centralized monitoring.

**High-level flow:** The DC generates Windows events → forwards them over WinRM → the Event Collector stores them in Forwarded Events → a SIEM or detection platform can consume them.

```text
Domain Controller (DC)
        │
        │  Windows Event Forwarding (WinRM, port 5985)
        ▼
  Event Collector
        │
        ▼
 Forwarded Events log
        │
        ▼
SIEM / Detection platform
```

This guide describes how to configure a complete WEF solution consisting of two servers. In this architecture, the **Domain Controller (DC)** acts as the **event source**: it forwards its Security log to a dedicated **Event Collector server**, providing centralized log collection for security monitoring.

The guide is divided into two parts:

- **Part 1: Domain Controller (DC) configuration**
- **Part 2: Event Collector server configuration**

**Why WEF?** Event logs on each machine are stored locally. Centralizing them on a collector server enables monitoring from a single location and preserves evidence even if the source machine is compromised. The DC's logs are the most security-critical in the network (all authentication passes through it), which is why they are forwarded to a separate server.

### Architecture

| Server | Role | Function |
|--------|------|----------|
| DC | Domain Controller + Event Source | Runs Active Directory, forwards its event logs |
| Server | Event Collector (WEC) | Receives and stores the forwarded logs |

## Prerequisites

- An organization with an **existing Active Directory and Domain Controller**.
- Two Windows Servers with network connectivity **on the same internal network** (see [Troubleshooting](#troubleshooting)).
- Administrator access to both servers.
- The collector server's hostname must be known in advance (in this guide: `server`, which becomes `server.lab.local` after domain join).
- When working with multiple RDP sessions, run `hostname` to confirm which server you are on before running commands.

### Values to replace

| In this guide | What it is | In your environment |
|---------------|------------|---------------------|
| `lab.local` | Domain name | Your domain name |
| `LAB` | Short domain name (NetBIOS) | Your short domain name |
| `server` / `server.lab.local` | Collector name | Your collector name |
| `dc.lab.local` | DC name | Your DC name |
| `10.0.0.4` | DC IP address | Your DC's IP address |

## Part 1: Domain Controller Configuration

All actions in this part are performed **on the DC**. If the organization has multiple DCs, perform Steps 1–3 on one of them only (the GPO applies to all of them), and Step 4 on each of them.

### Step 1: Create the GPO for Windows Event Forwarding

1. Click **Start** → type `gpmc.msc` → press **Enter**. The **Group Policy Management** window opens.
2. Expand **Forest: lab.local → Domains → lab.local** (your domain name appears instead of `lab.local`).
3. Right-click the **Domain Controllers** OU → **Create a GPO in this domain, and Link it here...**
4. Name: `WEF-Forwarding` → **OK**.

#### Setting 1: Target Subscription Manager (where to send logs)

1. Right-click the new GPO → **Edit**.
2. Navigate to: `Computer Configuration → Policies → Administrative Templates → Windows Components → Event Forwarding`
3. Double-click **Configure target Subscription Manager** → select **Enabled**.
4. Click **Show...** and paste the following into the Value cell (one line). Before pasting, replace `server.lab.local` with the full name (FQDN) of your collector server: the server name, a dot, and the domain name (for example: `wef.company.local`). To find the server name, run `hostname` on the collector; to find the domain name, run `(Get-ADDomain).DNSRoot` on the DC.

   ```text
   Server=http://server.lab.local:5985/wsman/SubscriptionManager/WEC,Refresh=60
   ```

5. **OK** → **OK**.

**Purpose:** Tells the DC where the collector is (`server.lab.local`, port 5985 = WinRM) and to check in with it every 60 seconds for subscription instructions.

> **Important:** Use the server's **name**, not its IP address. Kerberos (the domain's authentication mechanism) issues authentication tickets based on server names. With an IP address, authentication fails silently and no events will be forwarded.

#### Setting 2: Enable WinRM (the communication channel)

1. In the same GPO editor, navigate to: `Computer Configuration → Policies → Administrative Templates → Windows Components → Windows Remote Management (WinRM) → WinRM Service`
2. Double-click **Allow remote server management through WinRM** → **Enabled**.
3. In the **IPv4 filter** and **IPv6 filter** fields enter: `*`
4. **OK**, then close the editor.

**Purpose:** WinRM (port 5985) is the transport channel over which the events are forwarded. This setting ensures the WinRM service accepts connections on the source machine.

### Step 2: Link the GPO to the Correct OU

The GPO was created and linked in a single action in Step 1 ("Create a GPO... and Link it here" on the **Domain Controllers** OU).

**Purpose:** A GPO only takes effect on machines in the OU it is linked to. The DC resides in the Domain Controllers OU, and the DC is the event source. To collect logs from additional machines in the future, link the same GPO to their OUs as well. No per-machine configuration is needed.

### Step 3: Apply and Verify the GPO

```powershell
gpupdate /force
gpresult /r /scope computer
```

**Purpose:** `gpupdate /force` pulls the policy immediately (instead of waiting for the ~90-minute automatic refresh). `gpresult` shows which GPOs are actually applied.

**Verification:** `WEF-Forwarding` must appear under **Applied Group Policy Objects**:

```text
Applied Group Policy Objects
-----------------------------
    Default Domain Controllers Policy
    WEF-Forwarding
    Default Domain Policy
```

The two Default policies are created automatically with every new domain; their presence is normal.

You can additionally confirm the setting reached the registry:

```powershell
Get-ItemProperty "HKLM:\SOFTWARE\Policies\Microsoft\Windows\EventLog\EventForwarding\SubscriptionManager"
```

### Step 4: Grant Security Log Read Permission

```powershell
net localgroup "Event Log Readers" "NETWORK SERVICE" /add
```

**Expected result:** `The command completed successfully.`

**Purpose:** The Security log (logons, failed authentication, account changes) is locked by default, even to the forwarding service. On ordinary member servers, adding `NETWORK SERVICE` (the account the forwarding service runs under) to the **Event Log Readers** group allows Security events to be forwarded.

> **Important: on a Domain Controller this step is NOT sufficient.** On a DC, read access to the Security log is controlled by the channel's access SDDL rather than the Event Log Readers group, so Security events will fail with **Access Denied (error code 5)**. Grant Network Service read access to the Security log, **without removing existing permissions**. If the organization has multiple DCs, do this on each of them.

1. Run the following command and copy the value that appears after `channelAccess:`

   ```powershell
   wevtutil gl Security
   ```

2. Run the following command. Replace `CURRENT-VALUE` with the value you copied. Do not change the end of the command, which adds the new permission:

   ```powershell
   wevtutil sl Security /ca:"CURRENT-VALUE(A;;0x1;;;S-1-5-20)"
   ```

   For example, if the value you copied is:

   ```text
   O:BAG:SYD:(A;;0xf0005;;;SY)(A;;0x5;;;BA)(A;;0x1;;;S-1-5-32-573)
   ```

   The command will be:

   ```powershell
   wevtutil sl Security /ca:"O:BAG:SYD:(A;;0xf0005;;;SY)(A;;0x5;;;BA)(A;;0x1;;;S-1-5-32-573)(A;;0x1;;;S-1-5-20)"
   ```

3. Restart WinRM:

   ```powershell
   Restart-Service WinRM
   ```

### DC Configuration Summary

| # | Step | Command / Action | Verification |
|---|------|------------------|--------------|
| 1 | Create WEF GPO | `gpmc.msc` → Subscription Manager + WinRM settings | Settings saved |
| 2 | Link GPO | Linked to Domain Controllers OU | Visible under the OU |
| 3 | Apply policy | `gpupdate /force` | `WEF-Forwarding` in `gpresult` output |
| 4 | Security log permission | Add `NETWORK SERVICE` to Event Log Readers (+ channel SDDL on a DC) | `The command completed successfully` |

**End state:** The DC checks in with the collector server every 60 seconds, ready to forward its logs as soon as the collector side is configured.

## Part 2: Event Collector Server Configuration

This part describes configuration of the collector server (`server`, which becomes `server.lab.local` after domain join). The collector joins the domain, receives forwarded logs from the DC over WinRM, and stores them centrally under **Forwarded Events**.

All commands in this part are run **on the collector**, unless stated otherwise.

### Step 1: Point DNS to the DC and Join the Domain

The collector must resolve `lab.local` before it can join, so its DNS must point at the DC.

Identify the network adapter and set the DC as the DNS server. Before running, replace two values in the second command: replace `Ethernet` with the adapter name shown in the **Name** column of the first command's output, and replace `10.0.0.4` with the DC's IP address (to find it, run `ipconfig` on the DC and look for the **IPv4 Address** line):

```powershell
Get-NetAdapter
Set-DnsClientServerAddress -InterfaceAlias "Ethernet" -ServerAddresses "10.0.0.4"
```

Verify resolution works, then join the domain. In the following two commands, **replace `lab.local` with your domain name** (to find it, run `(Get-ADDomain).DNSRoot` on the DC). Run `nslookup` first: if the DC's IP address appears, resolution works and you can run `Add-Computer`. If an error appears, see [No connectivity between the collector and the DC](#no-connectivity-between-the-collector-and-the-dc).

```powershell
nslookup lab.local          # Expect: returns the DC's IP
Add-Computer -DomainName "lab.local" -Credential (Get-Credential) -Restart
```

When prompted for credentials, enter a domain account with permission to join computers to the domain (for example, a Domain Admin account), in the form `LAB\<username>`. Replace `LAB` with your short domain name (to find it, run `(Get-ADDomain).NetBIOSName` on the DC), and `username` with the user name. A plain username, without the short domain name, is treated as local and the join fails. The server restarts automatically.

If the join fails with *"The specified domain either does not exist or could not be contacted"*, see [Troubleshooting](#troubleshooting) before retrying.

**Purpose:** The collector must be a domain member so the DC's machine account can authenticate to it via Kerberos when forwarding events.

**Verification (after restart):** your domain name should appear:

```powershell
(Get-WmiObject Win32_ComputerSystem).Domain    # Expect: lab.local
```

> **Note:** Unlike the DC, the collector points its DNS at the DC's IP, never at `127.0.0.1`. Loopback only works on the machine that actually runs the DNS service.

### Step 2: Enable WinRM

```powershell
winrm quickconfig -q
winrm enumerate winrm/config/listener
```

**Purpose:** WinRM is the transport channel (port 5985) over which the DC pushes forwarded events. `quickconfig` starts the service, sets it to auto-start, and creates the HTTP listener.

**Verification:** The listener enumeration shows `Transport = HTTP`, `Port = 5985`, `Enabled = true`.

### Step 3: Configure the Event Collector Service

```powershell
wecutil qc
```

**Purpose:** Enables and configures the Windows Event Collector service (sets it to Delay-Start Automatic). This service runs the subscriptions that receive events.

**Expected result:** `Windows Event Collector service was configured successfully.`

#### Increase the Forwarded Events log size

By default the log is limited to about 20 MB. When it fills up, old events are deleted to make room for new ones, so it is recommended to increase it. Size it based on the number of users and computers in the organization and the number of DCs, then find the value to use in the table below:

| Log size | Value for the command |
|----------|-----------------------|
| 1 GB | `1073741824` |
| 2 GB | `2147483648` |
| 4 GB | `4294967296` |
| 5 GB | `5368709120` |
| 8 GB | `8589934592` |
| 10 GB | `10737418240` |
| 20 GB | `21474836480` |

Run the following command, replacing `SIZE` with the value from the table:

```powershell
wevtutil sl ForwardedEvents /ms:SIZE
```

Make sure the collector's C: drive has enough free space for the size you chose.

**Purpose:** Allows the log to keep more events, so events are not deleted before they are sent onward.

### Step 4: Open Firewall Rules for WinRM

```powershell
Enable-NetFirewallRule -DisplayGroup "Windows Remote Management"
Get-NetFirewallRule -DisplayGroup "Windows Remote Management" | Select DisplayName, Enabled
```

**Purpose:** Allows inbound WinRM traffic on port 5985 so the DC can reach the collector to deliver events.

### Step 5: Create a Source-Initiated Event Subscription

The subscription is created from an XML definition using `wecutil`, which is the reliable, repeatable method for source-initiated subscriptions.

Create `subscription.xml` in the folder where the PowerShell window is open. The simplest way: run `notepad subscription.xml`, confirm creating a new file, paste the following content, and save:

```xml
<Subscription xmlns="http://schemas.microsoft.com/2006/03/windows/events/subscription">
    <SubscriptionId>ForwardedEvents-SI</SubscriptionId>
    <SubscriptionType>SourceInitiated</SubscriptionType>
    <Description>Source-initiated forwarding for lab.local</Description>
    <Enabled>true</Enabled>
    <Uri>http://schemas.microsoft.com/wbem/wsman/1/windows/EventLog</Uri>
    <ConfigurationMode>Custom</ConfigurationMode>
    <Delivery Mode="Push">
        <Batching>
            <MaxItems>50</MaxItems>
            <MaxLatencyTime>30000</MaxLatencyTime>
        </Batching>
        <PushSettings>
            <Heartbeat Interval="60000"/>
        </PushSettings>
    </Delivery>
    <Query>
        <![CDATA[
        <QueryList>
            <Query Id="0">
                <Select Path="Security">*</Select>
                <Suppress Path="Security">*[System[(EventID=4658 or EventID=4690 or EventID=4703 or EventID=5152 or EventID=5154 or EventID=5156 or EventID=5157 or EventID=5158 or EventID=5058 or EventID=5059 or EventID=5061)]]</Suppress>
            </Query>
        </QueryList>
        ]]>
    </Query>
    <ReadExistingEvents>false</ReadExistingEvents>
    <TransportName>HTTP</TransportName>
    <ContentFormat>RenderedText</ContentFormat>
    <Locale Language="en-US"/>
    <LogFile>ForwardedEvents</LogFile>
    <AllowedSourceNonDomainComputers></AllowedSourceNonDomainComputers>
    <AllowedSourceDomainComputers>O:NSG:NSD:(A;;GA;;;DC)(A;;GA;;;DD)</AllowedSourceDomainComputers>
</Subscription>
```

Create the subscription:

```powershell
wecutil cs subscription.xml
```

**Purpose:** Defines a source-initiated subscription (sources push to the collector). The query scopes collection to the **Security** log, which holds the security-critical authentication events. `LogFile` directs received events into the Forwarded Events log.

> **Note on editing the query:** A source-initiated subscription's query cannot be changed in place with `wecutil ss`. To modify it, delete and recreate:
>
> ```powershell
> wecutil ds ForwardedEvents-SI
> wecutil cs subscription.xml
> ```

### Step 6: Grant the Domain Controllers / Domain Computers Permission

Permission is granted inside the subscription via the `AllowedSourceDomainComputers` SDDL in the XML above:

```text
O:NSG:NSD:(A;;GA;;;DC)(A;;GA;;;DD)
```

- `DC` = Domain Computers
- `DD` = Domain Controllers
- `GA` = Generic All (right to forward events to this subscription)

**Purpose:** Authorizes the source machines to submit events to the subscription. Because the DC is a Domain Controller, the `DD` entry is what permits it specifically.

**Verification:**

```powershell
ConvertFrom-SddlString "O:NSG:NSD:(A;;GA;;;DC)(A;;GA;;;DD)"
```

The `DiscretionaryAcl` should resolve to `LAB\Domain Computers: AccessAllowed (GenericAll)` and `LAB\Domain Controllers: AccessAllowed (GenericAll)`. Your short domain name appears instead of `LAB`.

### Step 7: Verify End-to-End

```powershell
wecutil gs ForwardedEvents-SI    # Expect: Enabled: true, Query scoped to Security
wecutil gr ForwardedEvents-SI    # Expect: dc.lab.local listed, RunTimeStatus: Active, LastError: 0
```

A healthy result shows the DC as an **active event source** with a recent `LastHeartbeatTime`. Forwarded events are then visible under **Event Viewer → Windows Logs → Forwarded Events** (or via `Get-WinEvent -LogName ForwardedEvents`). If the organization has multiple DCs, make sure all of them appear in the list. Each DC appears with its full name (for example: `dc.company.local`).

If the DC shows Active but no Security events arrive, see [Access Denied (error code 5)](#access-denied-error-code-5).

### Collector Configuration Summary

| # | Step | Command / Action | Verification |
|---|------|------------------|--------------|
| 1 | Set DNS + join domain | `Set-DnsClientServerAddress` → `Add-Computer` | `Domain = lab.local` |
| 2 | Enable WinRM | `winrm quickconfig -q` | Listener on port 5985 |
| 3 | Configure collector service | `wecutil qc` + increase the Forwarded Events log size | Configured successfully |
| 4 | Open firewall | `Enable-NetFirewallRule -DisplayGroup "Windows Remote Management"` | Rules enabled |
| 5 | Create subscription | `wecutil cs subscription.xml` | `wecutil gs` shows Enabled |
| 6 | Grant source permission | SDDL in subscription XML | Groups resolve via `ConvertFrom-SddlString` |
| 7 | Verify | `wecutil gr ForwardedEvents-SI` | DC Active, events in Forwarded Events |

**End state:** The collector receives Security events from `dc.lab.local` over WinRM and stores them centrally in the Forwarded Events log.

## Troubleshooting

### No connectivity between the collector and the DC

If the collector and the DC have the same private IP, or the collector cannot reach the DC, they are probably on separate networks (for example, separate VNets in Azure) with no internal connectivity. WEF requires direct internal connectivity between the two.

**Resolution:** Place both machines on the same network. Before attempting the join, confirm reachability from the collector to the DC by running the following on the collector, replacing `<DC-IP>` with the DC's IP address (to find it, run `ipconfig` on the DC):

```powershell
Test-NetConnection <DC-IP> -Port 53
```

The result should show `TcpTestSucceeded : True`. It is recommended to check ports 88 and 389 the same way, as they are required for Active Directory.

### Access Denied (error code 5)

**Symptom:** The DC shows Active, but Security events do not reach the collector.

The read permission from [Part 1, Step 4](#step-4-grant-security-log-read-permission) is probably missing. On a Domain Controller, the Security log is not governed by the local Event Log Readers group (that group does not exist locally on a DC); read access is controlled by the channel's access SDDL. The default Security channel SDDL does not grant the forwarding account (Network Service, SID `S-1-5-20`) read access.

**Diagnosis:** check the source's forwarding operational log on the DC:

```powershell
Get-WinEvent -LogName "Microsoft-Windows-Forwarding/Operational" -MaxEvents 20
```

Event ID **102** with error code 5 indicates Access Denied; event ID **100** indicates the subscription was created successfully.

**Resolution:** Run the commands from [Part 1, Step 4](#step-4-grant-security-log-read-permission) (the "Important" paragraph). After this, the forwarding log shows event ID 100 and Security events begin arriving on the collector.
