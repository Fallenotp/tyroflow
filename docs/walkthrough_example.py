"""Prepared replies for the fictional bakery in walkthrough-script.md."""

import json

TITLE = "Saturday bread pickup"
LAST_LOAF = "Two requests for the last loaf produce one yes and one sold-out message."
STAFF_ONLY = "Only staff can open the packing list."
AFTER = {"left": "stock", "save": "left", "offer": "left", "pack": "save"}

# Each row is the chart ID, name, purpose, proof, and kind.
STEPS = (
    (
        "stock",
        "Set the stock",
        "Set out twenty loaves for Saturday.",
        "Staff can start Saturday with twenty loaves.",
        "data",
    ),
    (
        "choose",
        "Choose a loaf",
        "Show the bread and pickup day.",
        "A customer can pick a loaf and see Saturday on a phone.",
        "frontend",
    ),
    (
        "left",
        "A loaf left?",
        "Check the latest count before offering a loaf.",
        "A sold-out loaf leads to the next pickup day.",
        "backend",
    ),
    (
        "save",
        "Save the reservation",
        "Take one loaf off the count and show a code.",
        "One saved reservation takes one loaf off the count.",
        "backend",
    ),
    (
        "offer",
        "Offer the next day",
        "Show Sunday when a loaf runs out.",
        "A sold-out request saves nothing and shows Sunday.",
        "frontend",
    ),
    (
        "pack",
        "Pack for pickup",
        "Match the loaf and the pickup code.",
        "Staff can match a pickup code to the right loaf.",
        "external",
    ),
)

# Each arrow has a passing check and a next move when the check fails.
HANDOFFS = (
    (
        "stock",
        "left",
        "Stock count",
        "Check what's left.",
        "The count is current for Saturday.",
        "Ask staff to confirm the count.",
    ),
    (
        "choose",
        "left",
        "Chosen loaf",
        "Check the right kind of bread.",
        "The loaf and pickup day are named.",
        "Ask the customer to choose again.",
    ),
    (
        "left",
        "save",
        "Yes: one loaf left",
        "Reserve one loaf.",
        "A loaf is still available when the order is saved.",
        "Offer the next pickup day.",
    ),
    (
        "left",
        "offer",
        "No: sold out",
        "Let the customer decide what to do next.",
        "No reservation was saved.",
        "Check the count before continuing.",
    ),
    (
        "save",
        "pack",
        "Loaf and pickup code",
        "Give staff the right order to pack.",
        "The loaf and code match one saved order.",
        "Ask staff to check the order.",
    ),
)

PAPERS = {
    1: {"rules": "# Rules\n\nPay at pickup. Never reserve more bread than is left."},
    3: {
        "spec": "# What I want\n\nReserve bread on a phone and collect it on Saturday.",
        "clarify": "# Gaps closed\n\nStart with twenty loaves. Show Sunday if sold out.",
    },
    8: {
        "design": "# How to build it\n\nCheck stock, save the order, then pack by code."
    },
    11: {"checklist": "# Wording check\n\n- [x] Say when a loaf is actually reserved."},
    14: {
        "tasks": "# Jobs to do\n\n1. Add stock and loaf choices.\n2. Reserve one loaf and "
        "handle sold-out orders.\n3. Give staff the packing list."
    },
    15: {"analysis": "# Cross-check\n\nA sold-out request never creates an order."},
    18: {
        "rules": f"# Rules\n\nPay at pickup. Never oversell. {STAFF_ONLY}",
        "spec": "# What I want\n\nReserve bread on a phone. Staff see the packing list.",
        "design": f"# How to build it\n\nSave the order and take one loaf off stock in "
        f"the same move. {STAFF_ONLY}",
        "tasks": "# Jobs to do\n\n1. Set stock and show choices.\n2. Save one order for "
        "the last loaf and send the other person to Sunday.\n3. Test the staff "
        "packing list with and without staff access.",
        "analysis": f"# Cross-check\n\n{LAST_LOAF} {STAFF_ONLY}",
    },
}

# A scripted user turn and its reply for each planning step in order.
TURNS = (
    ("", "Who needs to see what was reserved?"),
    ("Customers reserve. Staff pack from a list.", "What if the last loaf goes?"),
    ("Offer Sunday. Say if nothing was reserved.", "We have a clear first version."),
    (
        "Here is our sketch. We also have a paper stock tally.",
        "We can reuse the tally.",
    ),
    ("Look for a simple pickup order form.", "A form can collect the loaf choice."),
    ("What part can we borrow?", "Keep the form and set the stock in one place."),
    ("How do we check that it fits?", "Try two orders against a one-loaf count."),
    ("Draw the plan.", "Here are the steps for a Saturday reservation."),
    ("Check the number of loaves.", "The list starts with twenty loaves."),
    ("Where could the plan go wrong?", "A stale stock count can promise too much."),
    (
        "Use the review. Let just one person reserve the last loaf.",
        "Saving the order and taking one loaf off the count happen together.",
    ),
    ("Split the work up.", "First stock and choices, then reservations, then packing."),
    ("What mistake should the builder watch for?", "Test with the last loaf left."),
    (
        "Write the jobs down.",
        "The jobs start with the stock count and end with pickup.",
    ),
    ("Check that the jobs and chart agree.", "The sold-out path never saves an order."),
    (
        "What if an order fails to save?",
        "Keep the loaf available and tell the customer.",
    ),
    ("Keep both reviews on the plan.", "We'll use the full path for this example."),
    (
        "Use the last review. Only staff can open the packing list.",
        "I added the staff-only rule to the step and the written pages.",
    ),
)


def plan_ops() -> list[dict[str, object]]:
    ops: list[dict[str, object]] = [
        {
            "op": "add_box",
            "id": step,
            "name": name,
            "short": purpose,
            "about": purpose,
            "proof": proof,
            "kind": kind,
            "after": AFTER.get(step),
            "shape": "decision" if step == "left" else "step",
            "area": "Pickup" if step == "pack" else "Reservations",
        }
        for step, name, purpose, proof, kind in STEPS
    ]
    for source, target, words, goal, grade, fails in HANDOFFS:
        ops.append({"op": "add_line", "from": source, "to": target, "words": words})
        ops.append(
            {
                "op": "set_handoff",
                "line": f"{source}_to_{target}",
                "goal": goal,
                "grade": grade,
                "fails": fails,
            }
        )
    return ops


def chat_reply(message: str, step: int) -> str:
    if message.startswith(("Explain this step", "Write this step up")):
        ops = [
            {
                "op": "explain",
                "id": "choose",
                "how": "Show the loaf and pickup day before the customer reserves.",
            }
        ]
        return "I added the explanation to Choose a loaf.\nCHART: " + json.dumps(ops)
    if message.startswith("Fill in this handoff"):
        ops = [
            {
                "op": "set_handoff",
                "line": "choose_to_left",
                "goal": "Make sure the right loaf is in stock.",
                "grade": "The loaf and Saturday pickup are named.",
                "fails": "Ask the customer to choose again.",
            }
        ]
        return "I filled in what the stock check needs.\nCHART: " + json.dumps(ops)
    if message.startswith("Turn this writing into a flowchart") or message.startswith(
        "Make a flowchart of what this folder holds"
    ):
        return "Here is a chart of the bakery notes.\nCHART: " + json.dumps(plan_ops())
    if not 1 <= step <= len(TURNS):
        return "The bakery plan is ready to read."

    if step == 3 and message != "Yes.":
        return (
            "Customers reserve bread for Saturday, and staff pack from a list. "
            "Is that right?"
        )

    ops: list[dict[str, object]] = []
    if step == 8:
        ops = plan_ops()
    if step == 11:
        ops = [{"op": "explain", "id": "save", "proof": LAST_LOAF}]
    if step == 18:
        ops = [
            {
                "op": "explain",
                "id": "pack",
                "about": STAFF_ONLY,
                "proof": f"{STAFF_ONLY} Staff can match a code to a loaf.",
            }
        ]
    ops.append({"op": "plan_step", "to": step + 1})
    papers = "".join(
        f"\nPAPER {key}:\n{value}\nEND PAPER\n"
        for key, value in PAPERS.get(step, {}).items()
    )
    return f"{TURNS[step - 1][1]}{papers}\nCHART: {json.dumps(ops)}"
