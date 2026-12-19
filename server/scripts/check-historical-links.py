"""Offline, aggregate-only check for the four specific SQL snapshots in the audit."""
import hashlib
import re
from decimal import Decimal
from pathlib import Path

SNAPSHOTS = [
    "bcb90310987349f81b3039b7b022ace93f9b77052bf204ff1f6bc93849b78e2c",
    "cdedbd5dfecf1df4a78c4230d99d6a170e99f54eb66964d81c89e7b78f7a7982",
    "40c4dfee49a643be24b325cdaa8c97a1427c69b08bfec7aa2d7c6943752cb699",
    "767949be3f1e172dd3ffd8ca4b81b5de47626f3e36ffe6acb3bd8ca38154bf94",
]


def require(condition, message):
    if not condition:
        raise ValueError(message)


def load_snapshots():
    files = {}
    for path in (Path(__file__).resolve().parents[1] / "backups").glob("*.sql"):
        data = path.read_bytes()
        digest = hashlib.sha256(data).hexdigest()
        if digest in SNAPSHOTS:
            files[digest] = data.decode("utf-8")
    require(len(files) == 4, "Expected four exact snapshots. Check local evidence custody.")
    return [files[d] for d in SNAPSHOTS]


def rows(sql, table):
    # Only the fixed, hash-checked dump format above. Never execute SQL.
    pattern = r"INSERT INTO `" + table + r"` \(([^)]+)\) VALUES\s*(.*?);\s*\n"
    for match in re.finditer(pattern, sql, re.S):
        keys = re.findall(r"`(\w+)`", match[1])
        for line in re.split(r"\),\n *\(", match[2]):
            fields = re.findall(r"(?:'(?:\\.|''|[^'\\])*'|[^,'\s]+)",
                                line.removeprefix("(").removesuffix(")"))
            require(len(keys) == len(fields), "Unexpected dump format")
            yield dict(zip(keys, (v.strip("'") if v != "NULL" else None for v in fields)))


def index(sql, table):
    result = {r["id"]: r for r in rows(sql, table)}
    require(result, "Expected rows in " + table)
    return result


def compare(snapshots, family, code, amount):
    last = snapshots[-1]
    heads = index(last, "account_heads")
    holders = {a["member_id"] for a in rows(last, family + "_accounts")}
    disputed = [l for l in rows(last, "journal_lines")
                if heads[l["account_id"]]["code"] == code and l["member_id"] not in holders]
    people = {l["member_id"] for l in disputed}
    require(len(disputed) == len(people) == 10, "Unexpected exception count")
    for i, sql in enumerate(snapshots):
        members = index(sql, "members")
        journals = index(sql, "journal_entries")
        lines = index(sql, "journal_lines")
        accounts = list(index(sql, family + "_accounts").values())
        transactions = list(index(sql, family + "_transactions").values())
        for item in disputed:
            member, journal = item["member_id"], item["entry_id"]
            society = heads[item["account_id"]]["society_id"]
            line = lines[item["id"]]
            require(members[member]["society_id"] == journals[journal]["society_id"] == society
                    and line["member_id"] == member and line["entry_id"] == journal
                    and line["account_id"] == item["account_id"]
                    and Decimal(line["credit"]) - Decimal(line["debit"]) == amount, "Ledger mismatch")
            acc = [a for a in accounts if a["member_id"] == member]
            tx = [t for t in transactions if t["journal_entry_id"] == journal]
            if i == 0:
                require(len(acc) == len(tx) == 1 and tx[0]["society_id"] == society
                        and tx[0]["member_id"] == member and Decimal(tx[0]["amount"]) == amount
                        and tx[0][family + "_account_id"] == acc[0]["id"], "Source link mismatch")
            else:
                require(not acc and not tx, "Unexpected surviving link")
        print(SNAPSHOTS[i][:12], family, len(people), amount * len(people),
              "linked" if i == 0 else "missing")
    return people


if __name__ == "__main__":
    snapshots = load_snapshots()
    savings = compare(snapshots, "savings", "2000", 500)
    shares = compare(snapshots, "share", "3000", 900)
    require(savings == shares, "Different member groups")
    print("Verified historical differences only. No posting or recovery performed.")
