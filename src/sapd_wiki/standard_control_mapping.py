"""Pure helpers for the existing capability-focus to standard mapping.

The capability maintenance page and the read-only MCP projection must use the
same metadata mapping rule.  This module deliberately contains no database or
projection-service imports so it can be shared without creating an import
cycle.
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from typing import Any


FOCUS_CODE_PATTERN = re.compile(r"\b[TGM]-[A-Z]{2}\.[A-Z]{2}-\d{2}\b")
MAPPING_OWNER = "standard_control.metadata_json.related_capability_focus"
MAPPING_CONFIDENCE = "derived"
MAPPING_VIA = "metadata_json.related_capability_focus"


def _text(value: Any) -> str:
    return "" if value is None else str(value).strip()


def _metadata(control: Mapping[str, Any]) -> Mapping[str, Any]:
    value = control.get("business_metadata")
    return value if isinstance(value, Mapping) else {}


def extract_focus_codes(value: Any) -> tuple[str, ...]:
    """Return ordered, unique capability-focus codes from one metadata value."""

    if isinstance(value, (list, tuple)):
        text = " ".join(_text(item) for item in value)
    else:
        text = _text(value)
    return tuple(dict.fromkeys(FOCUS_CODE_PATTERN.findall(text)))


def standard_control_mappings(control: Mapping[str, Any]) -> tuple[dict[str, str], ...]:
    """Describe every explicit capability-focus mapping on a control.

    The returned records are facts derived from the control's existing
    ``related_capability_focus`` metadata.  They do not infer relationships
    from titles, codes, or full-text matches.
    """

    metadata = _metadata(control)
    framework_code = _text(metadata.get("framework_code"))
    framework_title = _text(metadata.get("framework_title"))
    original_control_id = _text(metadata.get("original_control_id"))
    return tuple(
        {
            "focus_code": focus_code,
            "framework_code": framework_code,
            "framework_title": framework_title,
            "original_control_id": original_control_id,
            "owner": MAPPING_OWNER,
            "confidence": MAPPING_CONFIDENCE,
            "via": MAPPING_VIA,
        }
        for focus_code in extract_focus_codes(metadata.get("related_capability_focus"))
    )


def standard_control_identity_aliases(control: Mapping[str, Any]) -> tuple[str, ...]:
    """Return existing business identity aliases for standard-control matching."""

    original_control_id = _text(_metadata(control).get("original_control_id"))
    return (original_control_id,) if original_control_id else ()
