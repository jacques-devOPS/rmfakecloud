const { test, expect } = require("@playwright/test");

test("log in and see the build version", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("version")).not.toHaveText("dev");
  await page.getByPlaceholder("Username").fill("e2e");
  await page.getByPlaceholder("Password").fill("e2e-password");
  await page.getByRole("button", { name: "Login" }).click();
  await expect(page.locator("#userMenu")).toHaveText("deliberately-wrong");
});
