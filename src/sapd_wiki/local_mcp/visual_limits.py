"""Shared byte limits for ordinary MCP results and opt-in native previews."""

MAX_RESPONSE_BYTES = 65_536

# Covers the registered 1,012,167-byte page028 preview while keeping
# image reads bounded.
MAX_NATIVE_VISUAL_BYTES = 1024 * 1024

# A native image is base64-encoded in JSON-RPC; leave the usual result budget for
# structured metadata and text in addition to the encoded preview.
MAX_NATIVE_IMAGE_RESPONSE_BYTES = MAX_RESPONSE_BYTES + (
    (MAX_NATIVE_VISUAL_BYTES + 2) // 3
) * 4
