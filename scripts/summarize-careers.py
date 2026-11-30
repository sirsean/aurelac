"""Summarize matched career simulations without loading the app."""

import argparse
import csv
import json
from itertools import groupby
from pathlib import Path
from statistics import median, quantiles

CORE = ("case:", "kit:", "gear:", "route:", "eligible:")
PROFILES = ("bulk", "orders", "collector", "crew", "mixed")
SKILLS = ("learning", "steady", "expert")
TIMER_BINS = (10, 15, 20, 25, 30, 35, 40, 45, 50, 60)
START = dict(number=0, bank=0, ownedValue=0, standing=0, kept=0, found=0,
             case=1, kit=0, scanner="hand", new=[], attempts=0, pristine=0,
             sound=0, ruined=0, orderTypes=0, orders=0, bestOwned=0, patronShares=0,
             archives=0, eclipse=False, aurora=False)


def percentage(values):
    values = list(values)
    return round(100 * sum(values) / len(values), 1) if values else 0


def midpoint(values):
    return round(median(values), 1) if values else None


def band(values):
    if len(values) < 2:
        return [None] * 3
    return [round(value, 1) for value in quantiles(values, n=4, method="inclusive")]


def progress(row):
    return any(token.startswith(CORE) for token in row["new"])


def last_progress(rows, predicate=progress):
    return max((row for row in rows if predicate(row)), key=lambda row: row["number"], default=START)


def quiet_spell(rows, gap=6):
    for index in range(gap, len(rows)):
        if not any(progress(row) for row in rows[index - gap + 1:index + 1]):
            return rows[index]["number"]
    return None


def wealth(row):
    return row["bank"] + row["ownedValue"]


def tallies(row):
    coin = min(1, wealth(row) / 500)
    craft = (row["pristine"] + 0.65 * row["sound"]) / (row["attempts"] + 4)
    goals = { "orders": min(1, row["orderTypes"] / 6),
              "collection": min(1, row["kept"] / 10),
              "standing": min(1, row["standing"] / 75) }
    return {"coins": 100 * coin, "balanced": 35 * coin + 25 * craft + 40 * max(goals.values())}


def complete_at(career, seconds, field=False):
    clock = "safeAt" if field else "time"
    return next((row for row in reversed(career["rows"]) if row[clock] <= seconds), START)


def checkpoint(rows):
    return dict(
        trips=midpoint([row["number"] for row in rows]),
        liquid=band([wealth(row) for row in rows]),
        standing=midpoint([row["standing"] for row in rows]),
        known=midpoint([row["found"] for row in rows]),
        owned=midpoint([row["kept"] for row in rows]),
        orders=midpoint([row["orders"] for row in rows]),
        order_types=midpoint([row["orderTypes"] for row in rows]),
        archive_order=percentage(row["archives"] > 0 for row in rows),
        exceptional=percentage(row["eclipse"] or row["aurora"] for row in rows),
        earned_share=percentage(row["patronShares"] > 0 for row in rows),
        blackridge=percentage(row["standing"] >= 24 for row in rows),
        top_patron=percentage(row["standing"] >= 75 for row in rows),
        case_3=percentage(row["case"] >= 3 for row in rows),
        scanner=percentage(row["scanner"] != "hand" for row in rows),
        loss=percentage(row["ruined"] / max(1, row["attempts"]) for row in rows),
        **{kind + "_score": midpoint([tallies(row)[kind] for row in rows]) for kind in tallies(START)},
    )


def plateau(careers):
    ledgers = [career["rows"] for career in careers]
    last = [last_progress(rows) for rows in ledgers]
    confirmed = [entry for entry, rows in zip(last, ledgers) if entry["number"] <= len(rows) - 8]
    breadth = [last_progress(rows, lambda row: bool(row["new"])) for rows in ledgers]
    dry = [result for rows in ledgers if (result := quiet_spell(rows)) is not None]
    late_trophies = [rows[-1]["found"] > entry["found"] for rows, entry in zip(ledgers, last) if entry is not START]
    late_value = [wealth(rows[-1]) - wealth(entry)
                  for rows, entry in zip(ledgers, last) if entry["number"] <= len(rows) - 8]
    return dict(
        confirmed=len(confirmed), total=len(careers),
        trips=band([row["number"] for row in confirmed]),
        minutes=band([row.get("time", 0) / 60 for row in confirmed]),
        final_breadth=band([row["number"] for row in breadth]),
        dry_spell=band(dry),
        late_kinds=percentage(late_trophies),
        after_plateau_coin_equiv=midpoint(late_value),
        full_catalog=percentage(rows[-1]["found"] == 14 for rows in ledgers),
        full_kit=percentage(row["case"] == 6 and row["kit"] == 3 and row["scanner"] == "spectral"
                            and row["blade"] == "precision" and row["stone"] == "fine" for row in (rows[-1] for rows in ledgers)),
        first_2_case=midpoint([row["number"] for rows in ledgers if
                               (row := next((row for row in rows if row["case"] >= 2), None)) is not None]),
        stranded_after_3=percentage(rows[2]["bank"] == 0 and rows[2]["case"] == 1 for rows in ledgers),
        final=checkpoint([rows[-1] for rows in ledgers]),
    )


def by_profile(careers, metric):
    return { profile: metric([career for career in careers if career["profile"] == profile]) for profile in PROFILES }


def timed_summary(payload):
    cutoff = (payload["sessionMinutes"] * 60 - payload["boardingSeconds"]) / payload["pace"]
    careers = payload["careers"]
    results = [complete_at(career, cutoff, field=True) for career in careers]
    return dict(
        n=len(careers), missed=percentage(bool(career["rows"]) and career["rows"][-1]["safeAt"] > cutoff for career in careers),
        overall=checkpoint(results),
        profiles=by_profile(careers, lambda group: checkpoint([complete_at(career, cutoff, field=True) for career in group])),
        by_skill={skill: checkpoint([row for row, career in zip(results, careers) if career["skill"] == skill]) for skill in SKILLS},
    )


def summarize(directory):
    result = {"untimed": {}, "timed": {}}
    for build in ("main", "crew"):
        payloads = [json.loads(path.read_text()) for path in sorted(directory.glob(build + "-[0-9].json"))]
        assert payloads and all(payload["count"] == 500 and payload["horizon"] == 46 for payload in payloads)
        careers = sorted((career for payload in payloads for career in payload["careers"]), key=lambda career: career["index"])
        assert [career["index"] for career in careers] == list(range(500))
        assert all(len(career["rows"]) == 46 for career in careers)
        assert all(row["attempts"] == row["pristine"] + row["sound"] + row["clouded"] + row["ruined"]
                   for career in careers for row in career["rows"])
        assert all(row["fieldStart"] <= row["safeAt"] <= row["time"] and row["number"] == index
                   for career in careers for index, row in enumerate(career["rows"], 1))
        path = directory / ("followup-" + build + ".json")
        followup = {}
        if path.is_file():
            followup = {career["index"]: career for career in json.loads(path.read_text())["careers"]}
            for index, extended in followup.items():
                assert careers[index]["rows"] == extended["rows"][:46]
        extended_careers = [followup.get(career["index"], career) for career in careers]
        timers = {}
        for minutes in TIMER_BINS:
            cutoff = minutes * 60 - 45
            wrapped = [complete_at(career, cutoff, field=True) for career in careers]
            away = percentage(any(row["fieldStart"] < cutoff < row["safeAt"] for row in career["rows"]) for career in careers)
            timers[minutes] = {**checkpoint(wrapped), "away": away,
                               "after_final_core": percentage(last_progress(career["rows"]).get("time", 0) <= cutoff for career in extended_careers)}
        result["untimed"][build] = dict(
            overall=plateau(careers), profiles=by_profile(careers, plateau), timers=timers,
            by_skill={skill: plateau([career for career in careers if career["skill"] == skill]) for skill in SKILLS},
            horizon_minutes=band([career["rows"][-1]["time"] / 60 for career in careers]),
            followup_count=len(followup),
            confirmed_plateau=plateau(extended_careers),
            confirmed_by_profile=by_profile(extended_careers, plateau),
        )
        if build == "crew":
            result["untimed"][build]["crew_risk"] = {
                str(risk): {
                    "lifts": sum(row["lifts"] for row in ends),
                    "wins": sum(row["liftWins"] for row in ends),
                    "patron": midpoint([row["patronShares"] for row in ends]),
                    "bank": midpoint([row["bank"] for row in ends]),
                    "standing": midpoint([row["standing"] for row in ends]),
                }
                for risk, group in groupby(sorted(
                    (career for career in careers if career["profile"] == "crew"), key=lambda item: item["risk"]),
                    key=lambda item: item["risk"])
                if (ends := [career["rows"][-1] for career in group])
            }
    for path in sorted(directory.glob("timed-*.json")):
        result["timed"][path.stem] = timed_summary(json.loads(path.read_text()))
    return result


def summarize_slingbacks(directory):
    batches = [json.loads(path.read_text()) for path in sorted(directory.glob("flight-*.json"))]
    flights = sorted((career for batch in batches for career in batch["careers"]), key=lambda c: c["index"])
    assert batches and [flight["index"] for flight in flights] == list(range(batches[0]["count"]))
    for flight in flights:
        entry = flight["entry"]
        costs = entry["costs"]
        assert entry["reason"] == "window" and sum(costs.values()) == 200
        assert sum(item["units"] for item in entry["outings"]) + costs["standby"] == 200
        assert entry["score"] == sum(entry["components"].values()) <= 100
        assert entry["attempts"] == sum(entry["grades"].values())

    def group(pool):
        entries = [flight["entry"] for flight in pool]
        return dict(
            runs=len(entries),
            outings=band([len(entry["outings"]) for entry in entries]),
            modeled_minutes=band([flight["seconds"] / 60 for flight in pool]),
            score=band([entry["score"] for entry in entries]),
            full_manifest=percentage(entry["components"]["manifest"] == 40 for entry in entries),
            blackridge=percentage(entry["standing"] >= 24 for entry in entries),
        )

    return dict(overall=group(flights), profiles=by_profile(flights, group),
                skill={skill: group([flight for flight in flights if flight["skill"] == skill]) for skill in SKILLS})


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--slingback", action="store_true")
    args = parser.parse_args()
    if args.slingback:
        result = summarize_slingbacks(args.directory)
        (args.directory / "slingback-summary.json").write_text(json.dumps(result, indent=2) + "\n")
        print(json.dumps(result, indent=2))
        raise SystemExit
    summary = summarize(args.directory)
    (args.directory / "summary.json").write_text(json.dumps(summary, indent=2) + "\n")
    with (args.directory / "baseline-by-style.csv").open("w", newline="") as file:
        writer = csv.writer(file)
        writer.writerow(["Build", "Style", "Careers", "Confirmed plateau", "P25 outing", "Median outing", "P75 outing",
                         "P25 modeled minutes", "Median modeled minutes", "P75 modeled minutes", "New kinds beyond plateau %"])
        for build, payload in summary["untimed"].items():
            for profile, results in payload["confirmed_by_profile"].items():
                writer.writerow([build, profile, results["total"], results["confirmed"],
                                 *results["trips"], *results["minutes"], results["late_kinds"]])
