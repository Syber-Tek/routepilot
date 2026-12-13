import type { DroneId } from '../lib/drones'
import cameraImage from '../assets/drone-camera.svg'
import cinematicImage from '../assets/drone-cinematic.svg'
import fpvImage from '../assets/drone-fpv.svg'
import heavyImage from '../assets/drone-heavylift.svg'
import racingImage from '../assets/drone-racing.svg'
import recordImage from '../assets/drone-record.svg'
import whoopImage from '../assets/drone-whoop.svg'

export const DRONE_IMAGES: Record<DroneId, string> = {
  fpv: fpvImage,
  racing: racingImage,
  cinematic: cinematicImage,
  whoop: whoopImage,
  heavy: heavyImage,
  'dji-mini': cameraImage,
  'dji-mavic': cameraImage,
  'dji-avata': whoopImage,
  'dji-fpv': fpvImage,
  record: recordImage,
}
