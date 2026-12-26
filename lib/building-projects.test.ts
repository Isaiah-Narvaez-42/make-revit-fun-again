import { afterEach, expect, it, vi } from "vitest";
import { ACTIVE_BUILDING_KEY, readActiveBuildingId, writeActiveBuildingId } from "./building-projects";

afterEach(() => vi.unstubAllGlobals());

it("opens Snowdon by default", () => {
  expect(readActiveBuildingId()).toBe("snowdon");
});

it("opens shared built-ins ahead of saved choices and preserves other URL parameters", () => {
  const replaceState = vi.fn();
  const setItem = vi.fn();
  const location = new URL("https://example.org/?mode=play&building=snowdon-archive");
  vi.stubGlobal("window", {
    location,
    history: { replaceState },
    localStorage: { getItem: () => "riverside-school", setItem },
  });
  expect(readActiveBuildingId()).toBe("snowdon");
  location.search = "?mode=play&building=snowdon";
  expect(readActiveBuildingId()).toBe("snowdon");
  writeActiveBuildingId("snowdon");
  expect(setItem).toHaveBeenCalledWith(ACTIVE_BUILDING_KEY, "snowdon");
  expect(replaceState.mock.calls[0][2].search).toBe("?mode=play&building=snowdon");
  location.search = "?building=invalid";
  expect(readActiveBuildingId()).toBe("riverside-school");
  writeActiveBuildingId("upload-local");
  expect(replaceState.mock.calls[1][2].search).toBe("");
});
