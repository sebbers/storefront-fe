// @vitest-environment node
import { readdirSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

// The design system promise: every kit component has a Storybook story.
describe("UI kit stories", () => {
  const dir = path.resolve(import.meta.dirname);
  const files = readdirSync(dir);
  const components = files.filter((f) => f.endsWith(".tsx") && !f.includes(".stories.") && !f.includes(".test."));

  it.each(components)("%s has a story", (file) => {
    const story = file.replace(/\.tsx$/, ".stories.tsx");
    expect(files).toContain(story);
  });
});
