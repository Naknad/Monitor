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

export const ITEM_STATUS_ACTIVE = 0;

export const ITEM_STATE_NORMAL = 0;
export const ITEM_STATE_NOTSUPPORTED = 1;

export const ITEM_VALUE_TYPE_FLOAT = 0;
export const ITEM_VALUE_TYPE_STR = 1;
export const ITEM_VALUE_TYPE_UINT64 = 3;
export const ITEM_VALUE_TYPE_BINARY = 5;

export const ITEM_TYPE_TRAPPER = 2;
export const ITEM_TYPE_ZABBIX_ACTIVE = 7;
export const ITEM_TYPE_SNMPTRAP = 17;
export const ITEM_TYPE_DEPENDENT = 18;

// valuemap_mapping.type (VALUEMAP_MAPPING_TYPE_*).
export const VALUEMAP_MAPPING_TYPE_EQUAL = 0;
export const VALUEMAP_MAPPING_TYPE_GREATER_EQUAL = 1;
export const VALUEMAP_MAPPING_TYPE_LESS_EQUAL = 2;
export const VALUEMAP_MAPPING_TYPE_IN_RANGE = 3;
export const VALUEMAP_MAPPING_TYPE_DEFAULT = 5;

// event.acknowledge action bitmask (ZBX_PROBLEM_UPDATE_*).
export const PROBLEM_UPDATE_CLOSE = 0x001;
export const PROBLEM_UPDATE_ACKNOWLEDGE = 0x002;
export const PROBLEM_UPDATE_MESSAGE = 0x004;
export const PROBLEM_UPDATE_SEVERITY = 0x008;
export const PROBLEM_UPDATE_UNACKNOWLEDGE = 0x010;
