// One real satellite picture per lake for the Map page's picture sphere: the newest U-Net scene that was
// not skipped and was exported as a colour image. Lakes with no such picture are left out, never faked.
import type { SceneImage } from './api'

export interface LakePicture {
  lakeId: string
  name: string
  date: string
  url: string
}

/** Newest usable colour picture from a lake's scene list, or null. */
export function latestPicture(images: SceneImage[]): { date: string; url: string } | null {
  let best: SceneImage | null = null
  for (const img of images) {
    if (img.skipped || !img.rgb_url) continue
    if (!best || img.date > best.date) best = img
  }
  return best && best.rgb_url ? { date: best.date, url: best.rgb_url } : null
}
