---
title: "rBTC Conversion: Peg in and Peg Out"
sidebar_label: Peg In & Out
tags: [rsk, rootstock, rbtc, conversion, peg, 2-way, peg-in, peg-out, federation, powpeg]
description: 'Converting BTC to RBTC (peg-in) and rBTC to BTC (peg-out), for both Mainnet and Testnet.'
sidebar_position: 301
---

In this article, we explain step by step on how to convert from BTC to rBTC, and vice versa.
The process of conversion utilises a [Powpeg](/concepts/foundations/powpeg/) mechanism. Thus, these conversions are referred to as peg-ins and peg-outs.

- **Peg-in**:
  - A conversion from BTC to rBTC
  - Locks BTC in the BTC Federation address
  - Releases rBTC in the Rootstock derived address
- **Peg-out**:
  - A conversion from rBTC to BTC
  - Locks rBTC on the Rootstock network
  - Releases BTC on the Bitcoin network

## Address Compatibility

Not every Bitcoin address can fund a peg-in. Check the type of the address you send BTC from before you start.

| Address type | Starts with | Can fund a peg-in |
|---|---|---|
| Legacy (P2PKH) | `1` | Yes, directly or with Atlas |
| Nested SegWit (P2SH-P2WPKH) | `3` | Yes, directly or with Atlas, if your wallet exposes the public key |
| Native SegWit (P2WPKH) | `bc1q` | Yes, with Atlas only |
| Native SegWit script (P2WSH) | `bc1q`, 62 characters long | No |
| Taproot (P2TR) | `bc1p` | No |
| Other P2SH, such as multisig or P2SH-P2WSH | `3` | No |

On Testnet, these addresses start with `m` or `n`, `2`, `tb1q` and `tb1p`.

A direct peg-in sends BTC straight to the [federation address](/concepts/foundations/powpeg/). It works only from legacy and nested SegWit addresses. A native SegWit (`bc1q`) address needs `OP_RETURN` data in the transaction, and [Atlas](https://atlas.rootstock.io/) adds it for you.

:::warning[Check the address type and amount before you send]

A peg-in below the minimum of 0.005 BTC isn't refunded. BTC sent from a P2WSH or Taproot address, or from a native SegWit address without the `OP_RETURN` data that Atlas adds, may not be refunded either.
:::

:::tip[Tip]

The address verifier on this page checks the address format only. It can't tell a single-signature `3` address from a multisig one.
:::

## Address verifier

Enter your BTC address below to verify whether it may be used to peg in from BTC to rBTC. 

<AddressVerifier />

## User Guide

- [Mainnet Guide](/concepts/rbtc/networks#mainnet-conversion)
- [Testnet Guide](/concepts/rbtc/networks#testnet-conversion)

You can try the conversion process using either options below;

- Using a [ledger hardware wallet](/concepts/rbtc/conversion-with-ledger)
- Using a [software](/concepts/rbtc/conversion-with-node-console)

## Video

Watch this explainer video on **How to do BTC & R-BTC Conversions using the Rootstock Powpeg**.

<iframe width="949" height="534" src="https://youtube.com/embed/XTpQW9Rw838" frameBorder="0" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture" allowFullScreen></iframe>

### FAQs

````mdx-code-block
<Accordion>
  <Accordion.Item eventKey="0">
    <Accordion.Header as="h3">How often does the Rootstock Federation address change?</Accordion.Header>
    <Accordion.Body>
      Rootstock Federation address has changed several times since Rootstock mainnet launch.
    </Accordion.Body>
  </Accordion.Item>
  <Accordion.Item eventKey="2">
    <Accordion.Header as="h3">Do I lose my Bitcoin if the Rootstock Federation address change during my transfer?</Accordion.Header>
    <Accordion.Body>
      There is a grace period for the Rootstock Federation address change. You will still be able to lock Bitcoin and get rBTC during the grace period. However, any Bitcoin sent to the old Rootstock Federation address will be lost post to the grace period.
    </Accordion.Body>
  </Accordion.Item>
</Accordion>
````

### Feedback

Join the [Rootstock Global Discord Community](https://rootstock.io/discord), to ask questions and get answers.
