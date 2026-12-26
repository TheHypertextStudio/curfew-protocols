# Nearby unlock

When someone unlocks one device in the morning, their other devices open too. The account service normally carries that unlock. Nearby unlock carries the same signed record between devices on one local network, so it still arrives when the internet is down.

Curfew for Mac and Curfew for Android both implement this page and check themselves against [`tests/vectors/nearby-unlock.json`](../tests/vectors/nearby-unlock.json).

## Packet

Every packet is a UDP datagram of exactly 1200 bytes:

| Bytes | Content                    |
| ----- | -------------------------- |
| 12    | Random AES-GCM nonce       |
| 1172  | AES-256-GCM ciphertext     |
| 16    | AES-GCM authentication tag |

The plaintext is a two-byte big-endian length, that many bytes of an `EncryptedRecord` as UTF-8 JSON, and zeros to the end. A length of 0 is an empty packet. A length above 1170 is invalid.

- The key is HKDF-SHA256 of the account root key, with salt `curfew-nearby-unlock-v1`, info `packet` and 32 bytes of output.
- The additional authenticated data is `curfew-nearby-unlock-v1`.
- The record is the one the device also sends to the account service: a `WakeOutcome` sealed in the `campaigns` namespace and signed by the device that was unlocked.

An `EncryptedRecord` shows its namespace, writer and time in the clear. The packet's own encryption hides them from others on the network.

## Sending

Packets go to UDP port 47823, both to the multicast group 239.255.71.23 with a time to live of 1 and to the broadcast address of every connected Wi-Fi and Ethernet network. Some routers drop one or the other. VPN and mobile data connections are never used. Nothing is advertised by name.

A device sends a packet about every 3 seconds while its morning screen or alarm is on, whether or not it has an unlock to share. The packets look the same either way, so they don't show the moment someone woke up. After an unlock, a device keeps offering it for about two hours to reach devices that were asleep. It stops at a clock mark that doesn't depend on the exact unlock time.

## Accepting

A device opens for a packet only when all of these hold:

1. The packet is 1200 bytes and opens with the account's key.
2. The record is in the `campaigns` namespace and another device wrote it.
3. The writer is on the account's device list with the same key epoch, and its signature is valid.
4. The release time belongs to the current morning, by the same rule the device uses for unlocks from the account service.

A packet that fails any check is dropped without an answer. A repeated record does nothing, because the morning it opens is already open. A record kept from an earlier day fails the fourth check.

## Device list

Devices ask the account service for the current device list first. If they can't reach it, they use the last list they received, for up to 7 days. A device removed from the account while another is offline can therefore still open that one until it is online again, or until the saved list is 7 days old.
