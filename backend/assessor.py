"""The assessment rule. Kushagra's model can replace assess(); keep the same return shape."""


def assess(checkin: dict) -> dict:
    """checkin has mood, sleep_hours, note and phq9. Returns the report's "assessment"."""
    answers = checkin["phq9"]
    total = sum(answers)

    if answers[8] > 0 or total >= 20:
        level = "high"
    elif total >= 10:
        level = "medium"
    else:
        level = "low"

    reasons = [f"PHQ-9 total {total}"]
    if answers[8] > 0:
        reasons.append("PHQ-9 question 9 (thoughts of self-harm) answered above 0")
    if checkin["sleep_hours"] < 6:
        reasons.append(f"Slept {checkin['sleep_hours']:g} hours")
    if checkin["mood"] <= 2:
        reasons.append(f"Mood {checkin['mood']} out of 5")

    return {
        "method": "demo_rules",
        "risk_level": level,
        "likelihood": None,  # a plain rule cannot give a probability
        "score": total,
        "reasons": reasons,
        # not assessed by this rule
        "markers": dict.fromkeys(
            ["past_attempts", "coexisting_conditions", "sudden_changes", "crisis_language"]),
    }
