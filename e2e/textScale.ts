import type { Page } from '@playwright/test'

/**
 * Sets the root text scale (1 is the browser default, 2 is 200% text) and waits until the whole
 * page uses it. Under reduced motion every property gets a tiny transition, so right after the
 * change the old size still reads back and a layout check would measure the page at 100% text.
 */
export async function setTextScale(page: Page, scale: 1 | 2) {
  await page.evaluate((rootScale) => {
    document.documentElement.style.fontSize = rootScale === 1 ? '' : `${rootScale * 100}%`
  }, scale)
  await page.waitForFunction(
    (rootSize) =>
      getComputedStyle(document.documentElement).fontSize === `${rootSize}px` &&
      !document
        .getAnimations()
        .some(
          (animation) =>
            animation instanceof CSSTransition && animation.transitionProperty === 'font-size',
        ),
    16 * scale,
  )
}

/** Resizes the viewport and waits two frames, so container queries and layout match the width. */
export async function resizeViewport(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height })
  await page.waitForFunction((expected) => window.innerWidth === expected, width)
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  )
}
