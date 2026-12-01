#!/usr/bin/env python3
"""Capture the dsh-exit-proof result card with Playwright.

Usage (from the repository root, with a preview server already running):

    python scripts/capture-card.py http://127.0.0.1:3096/dsh-exit-proof/card docs/card.png

Playwright is a development-only dependency; the plugin itself is zero-dependency.
The card is rendered full-page at a 2x device scale factor for readable text.
"""

import asyncio
import sys
from pathlib import Path

from playwright.async_api import async_playwright


async def main() -> None:
    url = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3096/dsh-exit-proof/card"
    output = Path(sys.argv[2] if len(sys.argv) > 2 else "docs/card.png")
    output.parent.mkdir(parents=True, exist_ok=True)

    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch()
        page = await browser.new_page(
            viewport={"width": 1440, "height": 1000},
            device_scale_factor=2,
        )
        await page.goto(url, wait_until="networkidle")
        await page.wait_for_timeout(400)
        await page.screenshot(path=str(output), full_page=True)
        await browser.close()
    print(f"wrote {output}")


if __name__ == "__main__":
    asyncio.run(main())
