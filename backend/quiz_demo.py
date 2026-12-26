"""Try the screening quiz in the terminal. Use made-up answers. Nothing is saved."""
from quiz import next_step

age = int(input("Age (8-120): "))
answers = {}
warned = False
step = next_step(age, answers)
while not step["done"]:
    if step["urgent"] and not warned:
        print(f"\n{step['action']}\n{step['help']}")
        warned = True
    question = step["question"]
    hint = f" [{' / '.join(question['options'])}]" if question["options"] else ""
    reply = input(f"\n{question['text']}{hint}: ").strip()
    if question["options"]:
        reply = reply.lower()
        if reply not in question["options"]:
            print("Please type one of the options.")
            continue
    answers[question["id"]] = reply
    step = next_step(age, answers)

print(f"\nResult: {step['result']}\n{step['action']}\n{step['help']}")
