import { describe, expect, it } from "vitest";

import { autolink } from "@/lib/autolink";

describe("autolink", () => {
  it("links bare addresses, keeping a trailing full stop outside", () => {
    expect(autolink("Vendor Registration Link: https://ee.kobotoolbox.org/x/HZIEvIFe")).toBe("Vendor Registration Link: <https://ee.kobotoolbox.org/x/HZIEvIFe>");
    expect(autolink("Apply at https://lhinigeria.org/careers.")).toBe("Apply at <https://lhinigeria.org/careers>.");
    expect(autolink("https://a.org/x?y=1&z=2\nnext")).toBe("<https://a.org/x?y=1&z=2>\nnext");
  });

  it("leaves links that are already links, and code, alone", () => {
    for (const md of ["[form](https://a.org/f)", "<https://a.org/f>", "`https://a.org/f`", "![photo](https://a.org/p.jpg)"]) expect(autolink(md)).toBe(md);
  });
});
