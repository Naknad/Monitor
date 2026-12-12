// SPDX-License-Identifier: AGPL-3.0-only
// Values mirror the PHP API constants (ui/include/defines.inc.php); the JSON-RPC
// contract carries them as bare integers.
export const EVENT_SOURCE_TRIGGERS = 0;
export const EVENT_OBJECT_TRIGGER = 0;
export const EVENT_VALUE_PROBLEM = 1;

export const HOST_STATUS_MONITORED = 0;
export const HOST_STATUS_NOT_MONITORED = 1;

export const HOST_AVAILABLE_UNKNOWN = 0;
export const HOST_AVAILABLE_TRUE = 1;
export const HOST_AVAILABLE_FALSE = 2;

// event.acknowledge action bitmask (ZBX_PROBLEM_UPDATE_*).
export const PROBLEM_UPDATE_CLOSE = 0x001;
export const PROBLEM_UPDATE_ACKNOWLEDGE = 0x002;
export const PROBLEM_UPDATE_MESSAGE = 0x004;
export const PROBLEM_UPDATE_SEVERITY = 0x008;
export const PROBLEM_UPDATE_UNACKNOWLEDGE = 0x010;
