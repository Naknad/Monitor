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

export const ITEM_TYPE_ZABBIX = 0;
export const ITEM_TYPE_TRAPPER = 2;
export const ITEM_TYPE_SIMPLE = 3;
export const ITEM_TYPE_INTERNAL = 5;
export const ITEM_TYPE_ZABBIX_ACTIVE = 7;
export const ITEM_TYPE_EXTERNAL = 10;
export const ITEM_TYPE_DB_MONITOR = 11;
export const ITEM_TYPE_IPMI = 12;
export const ITEM_TYPE_SSH = 13;
export const ITEM_TYPE_TELNET = 14;
export const ITEM_TYPE_CALCULATED = 15;
export const ITEM_TYPE_JMX = 16;
export const ITEM_TYPE_SNMPTRAP = 17;
export const ITEM_TYPE_DEPENDENT = 18;
export const ITEM_TYPE_HTTPAGENT = 19;
export const ITEM_TYPE_SNMP = 20;
export const ITEM_TYPE_SCRIPT = 21;
export const ITEM_TYPE_BROWSER = 22;
export const ITEM_TYPE_TELEMETRY_QUERY = 24;

// task.type (ZBX_TM_TASK_*).
export const TASK_TYPE_CHECK_NOW = 6;

// valuemap_mapping.type (VALUEMAP_MAPPING_TYPE_*).
export const VALUEMAP_MAPPING_TYPE_EQUAL = 0;
export const VALUEMAP_MAPPING_TYPE_GREATER_EQUAL = 1;
export const VALUEMAP_MAPPING_TYPE_LESS_EQUAL = 2;
export const VALUEMAP_MAPPING_TYPE_IN_RANGE = 3;
export const VALUEMAP_MAPPING_TYPE_DEFAULT = 5;

// Tag filter evaluation (TAG_EVAL_TYPE_*) and operators (TAG_OPERATOR_*).
export const TAG_EVAL_TYPE_AND_OR = 0;
export const TAG_EVAL_TYPE_OR = 2;
export const TAG_OPERATOR_LIKE = 0;
export const TAG_OPERATOR_EQUAL = 1;

// Acknowledgement filter values (ZBX_ACK_STATUS_*).
export const ACK_STATUS_ALL = 0;
export const ACK_STATUS_UNACK = 1;
export const ACK_STATUS_ACK = 2;

// event.acknowledge action bitmask (ZBX_PROBLEM_UPDATE_*).
export const PROBLEM_UPDATE_CLOSE = 0x001;
export const PROBLEM_UPDATE_ACKNOWLEDGE = 0x002;
export const PROBLEM_UPDATE_MESSAGE = 0x004;
export const PROBLEM_UPDATE_SEVERITY = 0x008;
export const PROBLEM_UPDATE_UNACKNOWLEDGE = 0x010;
