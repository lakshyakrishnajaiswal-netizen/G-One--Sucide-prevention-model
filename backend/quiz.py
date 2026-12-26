"""Screening quiz based on NIMH's ASQ (Ask Suicide-Screening Questions).

https://www.nimh.nih.gov/asq
Question wording is the published wording; do not reword it. Nothing is stored,
and the result is never turned into a risk_level or likelihood.
"""
YES_NO = ["yes", "no", "skipped"]
SCREEN = ["q1", "q2", "q3", "q4"]

QUESTIONS = {
    "q1": ("In the past few weeks, have you wished you were dead?", YES_NO),
    "q2": ("In the past few weeks, have you felt that you or your family would be better off "
           "if you were dead?", YES_NO),
    "q3": ("In the past week, have you been having thoughts about killing yourself?", YES_NO),
    "q4": ("Have you ever tried to kill yourself?", YES_NO),
    "q4_when": ("When was the most recent attempt?",
                ["within_12_months", "over_1_year", "skipped"]),
    "q5": ("Are you having thoughts of killing yourself right now?", YES_NO),
    "q5_details": ("Please describe briefly.", None),  # None = free text
}

HELP = ("Help is available now. In India call Tele-MANAS on 14416 (free, 24x7), "
        "or 112 in an emergency. Tell someone near you.")

ACTIONS = {
    "negative": "No action needed from this screen. Clinical judgement can override it.",
    "incomplete": "Not all questions were answered. Do not treat this as negative. "
                  "Record the refusal and have a clinician follow up.",
    "non_acute_positive": "A clinician needs to do a brief suicide safety assessment.",
    "acute_positive": "URGENT: keep the patient in sight, remove dangerous objects and get a "
                      "clinician now for a full safety evaluation.",
}


def _is_positive(answers: dict, age: int) -> bool:
    screen = [answers.get(q) for q in SCREEN]
    # ASQ counts a refusal as positive for young people, not for adults
    return "yes" in screen or (age < 18 and "skipped" in screen)


def _path(answers: dict, age: int):
    """Yield the question ids that apply, deciding each from the answers before it."""
    for question in SCREEN:
        yield question
    if answers.get("q4") == "yes":
        yield "q4_when"
    if _is_positive(answers, age):
        yield "q5"
        if answers.get("q5") == "yes":
            yield "q5_details"


def next_step(age: int, answers: dict[str, str]) -> dict:
    """Return the next question, or the result. Raise ValueError for answers that don't fit."""
    used = set()
    pending = None
    for question in _path(answers, age):
        if question not in answers:
            pending = question
            break
        options = QUESTIONS[question][1]
        if options and answers[question] not in options:
            raise ValueError(f"{question} must be one of: {', '.join(options)}")
        used.add(question)

    extra = set(answers) - used
    if extra:
        raise ValueError(f"Unexpected or out-of-order answers: {', '.join(sorted(extra))}")

    urgent = answers.get("q5") == "yes"
    if pending:
        text, options = QUESTIONS[pending]
        result = None
    elif urgent:
        result = "acute_positive"
    elif _is_positive(answers, age):
        result = "non_acute_positive"
    elif "skipped" in answers.values():
        result = "incomplete"
    else:
        result = "negative"

    return {
        "done": pending is None,
        "question": {"id": pending, "text": text, "options": options} if pending else None,
        "urgent": urgent,
        "result": result,
        "action": ACTIONS["acute_positive"] if urgent else ACTIONS.get(result),
        "help": HELP,
    }
