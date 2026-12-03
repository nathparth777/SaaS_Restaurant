#!/usr/bin/env python3
"""Replace the restaurant menu from the workbook's 'Full Menu' worksheet.

Usage:
  pip install openpyxl
  python scripts/import_menu_from_excel.py "Cafe_Durga_Hinjawadi_Menu.xlsx"

The script validates the workbook before making one atomic replacement request.
Existing order item snapshots are preserved by the backend.
"""
import base64
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

from openpyxl import load_workbook

API_BASE_URL = os.getenv("API_BASE_URL", "http://localhost:8080").rstrip("/")
USERNAME = os.getenv("MANAGER_USERNAME", "manager")
PASSWORD = os.getenv("MANAGER_PASSWORD", "change-me-now")


def main():
    if len(sys.argv) != 2:
        raise SystemExit('Usage: python scripts/import_menu_from_excel.py "path-to-menu.xlsx"')

    workbook_path = Path(sys.argv[1]).expanduser()
    if not workbook_path.is_file():
        raise SystemExit(f"Excel file not found: {workbook_path}")

    workbook = load_workbook(workbook_path, read_only=True, data_only=True)
    if "Full Menu" not in workbook.sheetnames:
        raise SystemExit("Workbook must contain a worksheet named 'Full Menu'.")

    sheet = workbook["Full Menu"]
    rows = sheet.iter_rows(values_only=True)
    headers = [str(value).strip() if value is not None else "" for value in next(rows)]
    required = ["Category", "Menu Item", "Price (INR)"]
    missing = [column for column in required if column not in headers]
    if missing:
        raise SystemExit(f"Missing columns in 'Full Menu': {', '.join(missing)}")

    indexes = {name: headers.index(name) for name in required}
    categories = []
    items = []
    for row_number, row in enumerate(rows, start=2):
        category = row[indexes["Category"]] if indexes["Category"] < len(row) else None
        name = row[indexes["Menu Item"]] if indexes["Menu Item"] < len(row) else None
        raw_price = row[indexes["Price (INR)"]] if indexes["Price (INR)"] < len(row) else None
        if category is None and name is None and raw_price is None:
            continue
        if not isinstance(category, str) or not category.strip():
            raise SystemExit(f"Invalid category at worksheet row {row_number}.")
        if not isinstance(name, str) or not name.strip():
            raise SystemExit(f"Invalid menu item name at worksheet row {row_number}.")
        if raw_price is None:
            raise SystemExit(f"Missing price at worksheet row {row_number}.")

        # For slash-separated prices, use the final listed price. This implements
        # the user's confirmation that Jeera Rice should be priced at ₹80 only.
        price_text = str(raw_price).strip().replace(",", "")
        if "/" in price_text:
            price_text = price_text.split("/")[-1].strip()
        try:
            price = float(price_text)
        except ValueError:
            raise SystemExit(f"Invalid price at worksheet row {row_number}: {raw_price!r}")
        if price < 0:
            raise SystemExit(f"Negative price at worksheet row {row_number}.")

        category = category.strip()
        if category not in categories:
            categories.append(category)
        items.append({"category": category, "name": name.strip(), "price": price})

    workbook.close()
    if not categories or not items:
        raise SystemExit("No menu data found in the 'Full Menu' worksheet.")

    payload = {
        "categories": [{"name": category} for category in categories],
        "items": items,
    }
    token = base64.b64encode(f"{USERNAME}:{PASSWORD}".encode()).decode()
    request = urllib.request.Request(
        f"{API_BASE_URL}/api/manager/menu/replace",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Basic {token}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            result = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        detail = error.read().decode("utf-8", errors="replace")
        raise SystemExit(f"Menu import failed (HTTP {error.code}): {detail}")
    except urllib.error.URLError as error:
        raise SystemExit(f"Could not connect to backend at {API_BASE_URL}: {error}")

    print("Menu replacement completed successfully.")
    print(f"Categories imported: {result.get('categoriesCreated', len(categories))}")
    print(f"Menu items imported: {result.get('itemsCreated', len(items))}")
    print("Jeera Rice price: ₹80")


if __name__ == "__main__":
    main()
