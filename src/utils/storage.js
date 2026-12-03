const STORAGE_KEY = 'fcm:careers'

export function loadAllCareers(){
  try{
    const raw = localStorage.getItem(STORAGE_KEY)
    if(!raw) return {}
    return JSON.parse(raw)
  }catch(e){
    console.error('Failed to load careers', e)
    return {}
  }
}

export function saveAllCareers(data){
  try{
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  }catch(e){
    console.error('Failed to save careers', e)
  }
}

export function saveAllCareersOrThrow(data){
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
}
