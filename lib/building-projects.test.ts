import { afterEach, expect, it, vi } from "vitest";
import { ACTIVE_BUILDING_KEY, readActiveBuildingId, writeActiveBuildingId } from "./building-projects";

afterEach(() => vi.unstubAllGlobals());

it("opens the original Snowden Tower export by default", () => {
  expect(readActiveBuildingId()).toBe("riverside-school");
  const saved = new Map([[ACTIVE_BUILDING_KEY, "snowdon"]]);
  const location = new URL("https://example.org/");
  vi.stubGlobal("window", {location, localStorage: {
    getItem: (key: string) => saved.get(key),
    setItem: (key: string, value: string) => saved.set(key, value),
  }});
  expect(readActiveBuildingId()).toBe("riverside-school");
  saved.set(ACTIVE_BUILDING_KEY, "upload-local");
  expect(readActiveBuildingId()).toBe("upload-local");
  writeActiveBuildingId("snowdon");
  expect(readActiveBuildingId()).toBe("snowdon");
  location.search = "?building=snowden-tower";
  expect(readActiveBuildingId()).toBe("riverside-school");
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
