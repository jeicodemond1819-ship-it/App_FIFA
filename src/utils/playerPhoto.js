import defaultPlayerPhoto from '../../Player_P.webp'
import {isRealPlayer} from './playerOrigin'

export const DEFAULT_PLAYER_PHOTO = defaultPlayerPhoto

export function getPlayerPhoto(player){
  return isRealPlayer(player) && player.photo ? player.photo : DEFAULT_PLAYER_PHOTO
}

export function fallbackPlayerPhoto(event){
  event.currentTarget.onerror = null
  event.currentTarget.src = DEFAULT_PLAYER_PHOTO
}

export function readPlayerPhoto(file){
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada'))
    reader.onload = () => {
      const image = new Image()
      image.onerror = () => reject(new Error('El archivo seleccionado no es una imagen válida'))
      image.onload = () => {
        const max = 256
        const scale = Math.min(1, max / Math.max(image.width, image.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(image.width * scale)
        canvas.height = Math.round(image.height * scale)
        const context = canvas.getContext('2d')
        if(!context){
          reject(new Error('No se pudo procesar la imagen seleccionada'))
          return
        }
        context.drawImage(image, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', 0.85))
      }
      image.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}

export function readSeasonJerseyImage(file){
  return new Promise((resolve, reject) => {
    if(!file){
      reject(new Error('Selecciona una imagen de camiseta'))
      return
    }
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada'))
    reader.onload = () => {
      const image = new Image()
      image.onerror = () => reject(new Error('El archivo seleccionado no es una imagen válida'))
      image.onload = () => {
        const max = 640
        const scale = Math.min(1, max / Math.max(image.width, image.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(image.width * scale))
        canvas.height = Math.max(1, Math.round(image.height * scale))
        const context = canvas.getContext('2d')
        if(!context){
          reject(new Error('No se pudo procesar la imagen seleccionada'))
          return
        }
        context.drawImage(image, 0, 0, canvas.width, canvas.height)
        const compressedImage = canvas.toDataURL('image/webp', 0.88)
        resolve(compressedImage.startsWith('data:image/webp')
          ? compressedImage
          : canvas.toDataURL('image/png'))
      }
      image.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}
