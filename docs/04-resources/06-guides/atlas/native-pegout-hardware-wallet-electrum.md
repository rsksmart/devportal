---
sidebar_position: 400
sidebar_label: Address derived by native pegout
title: "How to access the address derived by a native pegout"
description: "Step-by-step guide to access funds for the address derived by a native pegout with Atlas."
tags: [rsk, rootstock, bridge, atlas, powpeg]
---

This guide explains how to find and access the Bitcoin address that receives your funds after a **native pegout** on [Atlas Bridge](https://atlas.rootstock.io), using a hardware wallet and Electrum.

:::info[Peg-out made with the PowPeg App?]
The retired PowPeg App used a different derivation path when you connected a Ledger or Trezor directly to it. If you made your peg-out that way, follow this guide with the path in [Peg-outs made with the PowPeg App](#legacy-pegout-paths).
:::

## Why derive the address using Electrum?

During a native pegout, the destination Bitcoin address is derived from your Rootstock account using the BIP44 path:

```text
m/44'/60'/0'/0/0
```

This is the standard Ethereum derivation path (coin type `60'`), the same one most Rootstock-compatible wallets, including hardware wallets, already use by default for a Rootstock account.

Atlas doesn't display this derivation path anywhere in its UI. To view or verify the destination address that will receive (or has received) your BTC, you need to browse your hardware wallet's account in Electrum using this path.

## Prerequisites

- The same hardware wallet (Trezor or Ledger) you used to sign the native pegout in Atlas.
- [Electrum](https://electrum.org/#download); make sure you download it directly from **electrum.org**.

:::note[Using a software wallet instead?]
If you signed the native pegout with a wallet where you hold the private key directly (for example MetaMask), you don't need a derivation path at all, see [Accessing native pegout funds with a private key](/resources/guides/atlas/native-pegout-private-key-electrum/) instead.
:::

## How to view a derived address

Follow these steps to create a new wallet in Electrum and connect your hardware wallet:

<Video url="/video/resources/atlas/native-pegout-hardware-wallet-electrum.mp4" thumbnail="/img/resources/atlas/native-pegout-hardware-wallet-electrum-thumbnail.png" title="Deriving a native pegout address in Electrum" />

> NOTE: If you need to run Electrum on Testnet, execute the following commands:

```
cd /Applications/Electrum.app/Contents/MacOS
./run_electrum --testnet
```

The derivation path `m/44'/60'/0'/0/0` is the same on both Mainnet and Testnet, only the `--testnet` flag changes.

**Step 1**: Download Electrum for your OS from the [website](https://electrum.org/#download).

**Step 2**: Start with the "Create New Wallet" option.

**Step 3**: Fill out a name in the "Wallet" field and click "Next".

**Step 4**: Select "Standard wallet" and click "Next".

**Step 5**: Select "Use a hardware device" and click "Next".

**Step 6**: Select your hardware wallet (Trezor or Ledger) and click "Next".

**Step 7**: Complete the passphrase step if Electrum prompts you. See [Hardware wallet passphrase in Electrum](#hardware-wallet-passphrase-in-electrum) below.

**Step 8**: Select the "legacy (p2pkh)" option, fill out the custom derivation path field, and click "Next":

```text
Custom derivation path:
m/44'/60'/0'
```

> NOTE: For a peg-out made with a Ledger or Trezor connected directly to the PowPeg App, use the path in [Peg-outs made with the PowPeg App](#legacy-pegout-paths) instead.

:::note[Account path vs. full address path]
Electrum asks for the **account-level** path (`m/44'/60'/0'`), then browses the `/0/0`, `/0/1`, etc. addresses under it. Your native pegout destination address is at index `/0/0`, so it should be the first address Electrum shows.
:::

> NOTE: For Ledger, you must approve the custom derivation path on the device.

**Step 9**: Optionally check "Encrypt wallet file" and click "Next". This password encrypts the Electrum wallet file on your computer. It's not your hardware wallet's PIN or passphrase.

**Step 10**: Open the "Addresses" tab in Electrum to view the derived address and your funds.

### Peg-outs made with the PowPeg App {#legacy-pegout-paths}

The retired PowPeg App used different derivation paths when you connected a Ledger or Trezor directly to it. If you made your peg-out that way, use the account-level path for your device in Step 8 instead of `m/44'/60'/0'`:

| Device | Mainnet peg-out | Testnet peg-out |
|---|---|---|
| Ledger | `m/44'/137'/0'` | `m/44'/37310'/0'` |
| Trezor, earlier peg-outs (before mid-2023) | `m/44'/137'/0'` | `m/44'/37310'/0'` |
| Trezor, peg-outs from mid-2023 | `m/44'/37310'/0'` | `m/44'/37310'/0'` |

From mid-2023, the PowPeg App used the Testnet path for Trezor on every network, Mainnet included. The change shipped in an app release dated July 4, 2023, but the date it reached Mainnet isn't confirmed, so a Mainnet peg-out from around then could use either path. On Testnet, Trezor always used `m/44'/37310'/0'`.

If you made a Trezor peg-out on Mainnet and aren't sure which path applies, try `m/44'/37310'/0'` first. If your destination address doesn't appear, create a second Electrum wallet with `m/44'/137'/0'`.

To find the destination Bitcoin address, enter your peg-out transaction hash on the [PowPeg App transaction status page](https://powpeg.rootstock.io/status). Compare the addresses in Electrum with it to find the one that received your BTC. If the status page isn't available, ask for help through the [Atlas support channels](/resources/guides/atlas/#where-to-get-help) and include your Rootstock transaction hash.

If you connected your hardware wallet through MetaMask instead, these paths don't apply. Your peg-out used the account you added to MetaMask, so use the account-level part of the HD path you chose there. For the BIP44 standard path, that's the `m/44'/60'/0'` path in Step 8.

All other steps on this page stay the same.

### Hardware wallet passphrase in Electrum

During setup, Electrum may show an **Enter a passphrase** dialog when you connect your device. The BIP39 passphrase is an optional extension to your seed. It's not your device PIN, and it's not a password that only locks the Electrum app.

If you enter a passphrase that you didn't use when signing the pegout, Electrum derives a different wallet. Your funds can look missing even though the Bitcoin transaction succeeded.

#### If you don't use a passphrase on your device

Leave both passphrase fields empty and click **OK**. Don't type a new password into these fields.

#### If you use a BIP39 passphrase

Enter the same passphrase you used on the device when you signed the native pegout in Atlas. A different passphrase shows a different set of addresses.

### Troubleshooting: pegout completed but balance is zero {#troubleshooting-zero-balance}

Your BTC may have arrived even when Electrum shows a zero balance. Work through these checks in order:

1. Confirm the transaction on a bitcoin block explorer using the destination Bitcoin address from Atlas' transaction status. For a peg-out made in the PowPeg App, get the address from the [PowPeg App transaction status page](https://powpeg.rootstock.io/status).
2. Confirm the custom derivation path in Electrum is `m/44'/60'/0'` (see Step 8 preceding). If you added your hardware wallet to MetaMask, use the account-level part of the HD path you chose there instead. For a peg-out made in the PowPeg App, use the path in [Peg-outs made with the PowPeg App](#legacy-pegout-paths).
3. If you don't use a BIP39 passphrase on your device, leave the Electrum passphrase fields empty.
4. If you use a passphrase on your device, enter the same value in Electrum.
5. If the balance is still wrong, delete the Electrum wallet file and repeat the steps in this section with the correct passphrase and path.

:::warning[Funds are tied to the passphrase]
If you signed the native pegout with an empty passphrase but opened Electrum with a passphrase (or the reverse), you are viewing a different wallet. Your BTC isn't lost. Find the address on a block explorer and match the passphrase and path you used when signing.
:::
