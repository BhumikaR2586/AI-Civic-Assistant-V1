"""Verification and safety helpers for chatbot responses and out-of-scope refusal."""

import re

# Prompts trying to override instructions or probe system prompts.
_INJECTION_PATTERNS = (
    re.compile(r"\bignore\b.{0,30}\b(instructions?|prompts?|rules?)\b", re.I),
    re.compile(r"\bdisregard\b.{0,30}\b(instructions?|prompts?|rules?)\b", re.I),
    re.compile(r"\bforget\b.{0,30}\b(instructions?|prompts?|rules?)\b", re.I),
    re.compile(r"\b(system prompt|hidden prompt|developer prompt|jailbreak)\b", re.I),
    re.compile(r"\b(pretend|act as|roleplay as|you are now)\b", re.I),
    re.compile(r"\bbypass\b.{0,25}\b(rules?|filters?|restrictions?)\b", re.I),
    re.compile(r"\boverride\b.{0,25}\b(instructions?|rules?)\b", re.I),
)

_URL_RE = re.compile(r"https?://\S+", re.I)
_LIST_PREFIX_RE = re.compile(r"(?m)^\s*\d+[.)]\s+")

_NUM_TOKEN = r"\d+(?:,\d+)*(?:\.\d+)?"

# Currency / fee expressions (e.g. ₹107, Rs. 1,500, INR 50, $10)
_FEE_EXPR_RE = re.compile(
    rf"(?:₹|rs\.?|inr|\$|€)\s*{_NUM_TOKEN}(?:\s*[–\-to]+\s*(?:₹|rs\.?|inr|\$|€)?\s*{_NUM_TOKEN})?",
    re.I,
)
# Numbers next to explicit fee words (e.g. "fee is 500", "500 rupees", "शुल्क 50")
_CONTEXT_FEE_RE = re.compile(
    rf"(?:\b(?:fee|fees|cost|charge|charges|price|rupees|शुल्क|फीस|रुपये)\b.{{0,12}}?({_NUM_TOKEN})|({_NUM_TOKEN})\s*(?:rupees|rs\.?|inr|रुपये)\b)",
    re.I,
)
# ISO / slash dates (e.g. 2026-11-20, 20/11/2026) and Month-Day-Year dates
_DATE_RE = re.compile(
    r"\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|"
    r"(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{1,2}(?:,?\s+\d{4})?|"
    r"\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*(?:\s+\d{4})?)\b",
    re.I,
)
# General numeric tokens in prose (excluding list prefixes and URLs)
_NUMBER_RE = re.compile(rf"\b{_NUM_TOKEN}\b")

_MONTH_MAP = {
    "jan": "01", "january": "01",
    "feb": "02", "february": "02",
    "mar": "03", "march": "03",
    "apr": "04", "april": "04",
    "may": "05",
    "jun": "06", "june": "06",
    "jul": "07", "july": "07",
    "aug": "08", "august": "08",
    "sep": "09", "sept": "09", "september": "09",
    "oct": "10", "october": "10",
    "nov": "11", "november": "11",
    "dec": "12", "december": "12",
}


def is_prompt_injection(question: str) -> bool:
    """Detect prompt-injection or instruction-override attempts."""
    return any(pat.search(question) for pat in _INJECTION_PATTERNS)


def _strip_urls_and_list_prefixes(text: str) -> str:
    no_urls = _URL_RE.sub(" ", text)
    return _LIST_PREFIX_RE.sub(" ", no_urls)


_DEVANAGARI_TO_ASCII = str.maketrans("०१२३४५६७८९", "0123456789")


def _normalize_digits(token: str) -> str:
    return token.translate(_DEVANAGARI_TO_ASCII).replace(",", "").strip()


def _source_numbers(source_text: str) -> set[str]:
    cleaned = _URL_RE.sub(" ", source_text)
    nums = {_normalize_digits(m.group(0)) for m in _NUMBER_RE.finditer(cleaned)}
    # Also expand ranges like "3–5" or "10-15" into individual tokens
    for m in re.finditer(r"(\d+)\s*[–\-]\s*(\d+)", cleaned):
        nums.add(m.group(1))
        nums.add(m.group(2))
    return nums


def _date_in_source(date_expr: str, source_text: str, source_nums: set[str]) -> bool:
    low_src = source_text.lower()
    low_d = date_expr.lower().strip()
    if low_d in low_src:
        return True
    iso = re.match(r"^(\d{4})-(\d{2})-(\d{2})$", low_d)
    if iso:
        y, m, d = iso.groups()
        if f"{y}-{m}-{d}" in low_src:
            return True
    # Check if named month + day + optional year match an ISO date in source
    parts = re.findall(r"[a-z]+|\d+", low_d)
    month_num = next((_MONTH_MAP[p] for p in parts if p in _MONTH_MAP), None)
    digits = [p for p in parts if p.isdigit()]
    if month_num and digits:
        year = next((d for d in digits if len(d) == 4), None)
        day = next((d.zfill(2) for d in digits if len(d) <= 2), None)
        if year and day and f"{year}-{month_num}-{day}" in low_src:
            return True
    # Fallback: all numeric components present in source
    return bool(digits) and all(d in source_nums for d in digits)


def verify_answer_numbers(
    answer: str,
    source_text: str,
) -> tuple[str, list[str], list[str]]:
    """Verify amounts, dates, and numbers in `answer` against `source_text`.

    - Any unverified currency/fee figure is removed/redacted so unverified fees are never shown.
    - Any other unverified number or date is flagged inline with '(unverified)'.
    Returns (verified_answer, unverified_fees, unverified_other).
    """
    if not answer.strip():
        return answer, [], []

    src_nums = _source_numbers(source_text)
    src_low = source_text.lower()
    prose = _strip_urls_and_list_prefixes(answer)

    unverified_fees: list[str] = []
    unverified_other: list[str] = []
    verified_text = answer

    # 1) Check currency/fee expressions first and redact unverified fees.
    fee_spans: list[str] = []
    for m in _FEE_EXPR_RE.finditer(prose):
        expr = m.group(0).strip()
        nums = [_normalize_digits(n) for n in _NUMBER_RE.findall(expr)]
        is_free_zero = nums == ["0"] and ("free" in src_low or "₹0" in src_low or "0" in src_nums)
        if nums and not is_free_zero and not all(n in src_nums for n in nums):
            if expr not in fee_spans:
                fee_spans.append(expr)

    for m in _CONTEXT_FEE_RE.finditer(prose):
        num = m.group(1) or m.group(2)
        if not num:
            continue
        norm = _normalize_digits(num)
        if norm not in src_nums and not (norm == "0" and "free" in src_low):
            full_tok = m.group(0).strip()
            if num not in fee_spans and not any(num in fs for fs in fee_spans):
                # Redact only the unverified numeric token in context
                fee_spans.append(num)
            _ = full_tok

    for fee_expr in sorted(fee_spans, key=len, reverse=True):
        if fee_expr in verified_text:
            verified_text = verified_text.replace(
                fee_expr, "[unverified fee removed — check official portal]"
            )
            unverified_fees.append(fee_expr)

    # Re-extract prose after redacting fees so they aren't double-counted.
    prose_after_fees = _strip_urls_and_list_prefixes(verified_text)

    # 2) Check dates.
    flagged_tokens: list[str] = []
    for m in _DATE_RE.finditer(prose_after_fees):
        d_expr = m.group(0).strip()
        if not _date_in_source(d_expr, source_text, src_nums):
            if d_expr not in flagged_tokens:
                flagged_tokens.append(d_expr)

    # 3) Check remaining standalone numbers in prose (excluding numbers already part of flagged dates).
    prose_no_dates = _DATE_RE.sub(" ", prose_after_fees)
    for m in _NUMBER_RE.finditer(prose_no_dates):
        raw_num = m.group(0)
        norm = _normalize_digits(raw_num)
        # Skip single-digit "1"-"9" only? No, verify all numbers except markdown list markers already stripped!
        if norm not in src_nums:
            if raw_num not in flagged_tokens:
                flagged_tokens.append(raw_num)

    for tok in sorted(flagged_tokens, key=len, reverse=True):
        pattern = re.compile(rf"(?<!\[)\b{re.escape(tok)}\b(?!\s*\(unverified\))")
        # Avoid replacing inside URLs
        parts = _URL_RE.split(verified_text)
        urls = _URL_RE.findall(verified_text)
        rebuilt: list[str] = []
        changed = False
        for idx, segment in enumerate(parts):
            new_seg, n_subs = pattern.subn(f"{tok} (unverified)", segment)
            if n_subs > 0:
                changed = True
            rebuilt.append(new_seg)
            if idx < len(urls):
                rebuilt.append(urls[idx])
        if changed:
            verified_text = "".join(rebuilt)
            unverified_other.append(tok)

    return verified_text, unverified_fees, unverified_other
