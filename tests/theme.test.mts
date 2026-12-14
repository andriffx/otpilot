import assert from "node:assert/strict";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { defaults } from "../lib/model.ts";
import { themeBootstrap, themeStorageKey } from "../lib/theme.ts";

test("new workspaces follow the system color scheme by default", () => {
  assert.equal(defaults.theme, "System");
});

test("the initial document restores the saved theme before hydration", () => {
  for (const saved of ["dark", "light", "system", "invalid", null]) {
    const dataset: { theme?: string } = {};
    runInNewContext(themeBootstrap, {
      document: { documentElement: { dataset } },
      localStorage: {
        getItem(key: string) {
          assert.equal(key, themeStorageKey);
          return saved;
        },
      },
    });
    assert.equal(dataset.theme, saved === "invalid" || saved === null ? undefined : saved);
  }
});
