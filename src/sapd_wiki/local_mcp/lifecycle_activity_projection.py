"""Pure projection helpers for LC-AP stage activities.

The formal base snapshot contains historical ``lifecycle_activity`` rows.  A
subset of those rows was produced by splitting source-cell references as if
they were separate activities.  This module deliberately knows only about
the authoritative stage field and performs no database or filesystem I/O.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from urllib.parse import quote, unquote


APPLICATION_LIFECYCLE_TYPE = "application_security_development"
ACTIVITY_SOURCE_FIELD = "阶段主要活动（L4流程活动）"
ACTIVITY_OBJECT_TYPE = "lifecycle_activity"
ACTIVITY_RELATION_TYPE = "has_main_activity"
ACTIVITY_RELATION_LABEL = "包含生命周期活动"
ACTIVITY_RELATION_OWNER = "derived_lifecycle_activity_projection"
ACTIVITY_RELATION_SCOPE = "derived_lifecycle_activity"
ACTIVITY_PROJECTION_SOURCE = "base_lifecycle_process_original_business_field"
ACTIVITY_PROJECTION_VERSION = "base-lifecycle-activity-v1"
ACTIVITY_REF_PREFIX = "base:derived_lifecycle_activity:"
ACTIVITY_RELATION_REF_PREFIX = (
    "base:derived_relation:has_main_activity:"
)

_ACTIVITY_MARKER = re.compile(
    r"(?m)^(?P<number>\d+(?:['’′])?)(?P<delimiter>[）)])(?P<gap>[ \t]*)"
)


@dataclass(frozen=True)
class ParsedActivity:
    """One source-numbered activity segment."""

    ordinal: int
    activity_number: str
    display_name: str
    text: str
    source_start: int
    source_end: int


@dataclass(frozen=True)
class ActivityProjection:
    """Validated result for one lifecycle stage source field."""

    stage_code: str
    stage_ref: str
    activities: tuple[ParsedActivity, ...]
    warning: str | None = None


def parse_activity_field(
    *, stage_code: str, stage_ref: str, raw_value: object
) -> ActivityProjection:
    """Split only source lines that begin with an explicit activity number.

    A non-empty prefix, empty segment, duplicate number, or discontinuous
    numbering makes the source ambiguous.  In that case no derived rows are
    produced and the caller can retain the physical snapshot with a warning.
    Internal semicolons, citations, and continuation lines are left untouched
    apart from outer whitespace at each segment boundary.
    """

    if raw_value is None:
        return ActivityProjection(stage_code, stage_ref, ())
    if not isinstance(raw_value, str):
        return _invalid(stage_code, stage_ref, "source field is not a string")
    raw = raw_value
    if not raw.strip():
        return ActivityProjection(stage_code, stage_ref, ())

    matches = list(_ACTIVITY_MARKER.finditer(raw))
    if not matches:
        return _invalid(stage_code, stage_ref, "no line-start activity numbering")
    if raw[: matches[0].start()].strip():
        return _invalid(stage_code, stage_ref, "non-numbered source prefix")

    parsed: list[ParsedActivity] = []
    seen_numbers: set[str] = set()
    previous_base: int | None = None
    previous_had_suffix = False
    for index, match in enumerate(matches):
        source_number = str(match.group("number"))
        number = source_number.replace("’", "'").replace("′", "'")
        base_number = int(re.match(r"\d+", number).group(0))
        segment_end = matches[index + 1].start() if index + 1 < len(matches) else len(raw)
        display_name = raw[match.start() : segment_end].strip()
        text = raw[match.end() : segment_end].strip()
        if not text:
            return _invalid(
                stage_code,
                stage_ref,
                f"empty activity segment {source_number}",
            )
        if number in seen_numbers:
            return _invalid(
                stage_code,
                stage_ref,
                f"duplicate activity number {source_number}",
            )
        if previous_base is None:
            if base_number != 1:
                return _invalid(stage_code, stage_ref, "numbering does not start at 1")
        elif base_number == previous_base:
            if not number.endswith("'") or previous_had_suffix:
                return _invalid(
                    stage_code,
                    stage_ref,
                    f"invalid continuation number {source_number}",
                )
        elif base_number != previous_base + 1:
            return _invalid(
                stage_code,
                stage_ref,
                f"numbering jumps from {previous_base} to {base_number}",
            )
        seen_numbers.add(number)
        parsed.append(
            ParsedActivity(
                ordinal=index + 1,
                activity_number=source_number,
                display_name=display_name,
                text=text,
                source_start=match.start(),
                source_end=segment_end,
            )
        )
        previous_base = base_number
        previous_had_suffix = number.endswith("'")

    return ActivityProjection(stage_code, stage_ref, tuple(parsed))


def _invalid(stage_code: str, stage_ref: str, reason: str) -> ActivityProjection:
    return ActivityProjection(
        stage_code,
        stage_ref,
        (),
        warning=(
            f"LC-AP activity projection skipped for {stage_code or stage_ref}: "
            f"{reason}"
        ),
    )


def activity_ref(stage_code: str, activity_number: str) -> str:
    return (
        ACTIVITY_REF_PREFIX
        + quote(str(stage_code), safe="")
        + ":"
        + quote(str(activity_number), safe="")
    )


def activity_relation_ref(stage_ref: str, activity_canonical_ref: str) -> str:
    return (
        ACTIVITY_RELATION_REF_PREFIX
        + quote(str(stage_ref), safe="")
        + ":"
        + quote(str(activity_canonical_ref), safe="")
    )


def activity_relation_candidates(
    relation_ref: str,
) -> tuple[str, str] | None:
    if not relation_ref.startswith(ACTIVITY_RELATION_REF_PREFIX):
        return None
    encoded = relation_ref.removeprefix(ACTIVITY_RELATION_REF_PREFIX).split(":")
    if len(encoded) != 2 or not all(encoded):
        return None
    return unquote(encoded[0]), unquote(encoded[1])


def is_derived_activity_ref(canonical_ref: str) -> bool:
    return canonical_ref.startswith(ACTIVITY_REF_PREFIX)
