// Loads one real satellite picture per lake (see lakePictures.ts) for the Map page's picture sphere.
import { useEffect, useState } from 'react'
import { getJSON, type LakeDetail, type SceneImage } from './api'
import { latestPicture, type LakePicture } from './lakePictures'

export function useLakePictures(lakes: LakeDetail[]): LakePicture[] {
  const [pictures, setPictures] = useState<LakePicture[]>([])
  const key = lakes.map((lk) => lk.lake_id).join('|')
  useEffect(() => {
    if (!lakes.length) return
    const ctrl = new AbortController()
    Promise.all(
      lakes.map(async (lk) => {
        const images = await getJSON<SceneImage[]>(`/api/lakes/${lk.lake_id}/images?method=unet_v2`, ctrl.signal)
        const pic = latestPicture(images)
        return pic ? { lakeId: lk.lake_id, name: lk.name, ...pic } : null
      }),
    )
      .then((all) => setPictures(all.filter((p): p is LakePicture => p !== null).sort((a, b) => a.name.localeCompare(b.name))))
      .catch((err: unknown) => {
        if ((err as Error).name !== 'AbortError') console.warn('Lake pictures not available:', err)
      })
    return () => ctrl.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return pictures
}
