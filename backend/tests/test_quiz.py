import pytest

NO = {"q1": "no", "q2": "no", "q3": "no", "q4": "no"}


def ask(client, answers, age=24):
    return client.post("/api/quiz/next", json={"age": age, "answers": answers})


def test_starts_with_question_one(client):
    assert ask(client, {}).json()["question"]["id"] == "q1"


def test_all_no_is_negative(client):
    body = ask(client, NO).json()
    assert body["done"] and body["result"] == "negative"


def test_past_attempt_asks_when_then_current_thoughts(client):
    answers = {**NO, "q4": "yes"}
    assert ask(client, answers).json()["question"]["id"] == "q4_when"
    answers["q4_when"] = "over_1_year"
    assert ask(client, answers).json()["question"]["id"] == "q5"
    answers["q5"] = "no"
    assert ask(client, answers).json()["result"] == "non_acute_positive"


def test_current_thoughts_are_urgent_at_once(client):
    answers = {**NO, "q3": "yes", "q5": "yes"}
    body = ask(client, answers).json()
    assert body["urgent"] and not body["done"] and body["question"]["id"] == "q5_details"
    answers["q5_details"] = "made-up text"
    assert ask(client, answers).json()["result"] == "acute_positive"


@pytest.mark.parametrize("age, result, next_id", [(24, "incomplete", None), (15, None, "q5")])
def test_refusal(client, age, result, next_id):
    body = ask(client, {**NO, "q2": "skipped"}, age).json()
    assert body["result"] == result
    assert (body["question"] or {}).get("id") == next_id


@pytest.mark.parametrize("answers", [{"q2": "no"}, {"q1": "maybe"}, {**NO, "q5": "no"}])
def test_bad_answers_are_rejected(client, answers):
    assert ask(client, answers).status_code == 422
