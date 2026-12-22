export const VIEWPORTS = [
  { width: 320, height: 640 },
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 744, height: 1133 },
  { width: 800, height: 1280 },
  { width: 820, height: 1180 },
  { width: 1024, height: 1366 },
  { width: 1180, height: 820 },
  { width: 1440, height: 1000 },
];

export const resizePage = async (page, viewport) => {
  await page.setViewportSize(viewport);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
  });
};
