import React, { createContext, useContext, useState, useCallback } from 'react'

const ToastContext = createContext()

export function ToastProvider({children}){
  const [toasts, setToasts] = useState([])

  const showToast = useCallback((message, ttl=3000)=>{
    const id = Date.now().toString()
    setToasts(t => [...t, {id, message}])
    setTimeout(()=> setToasts(t => t.filter(x=>x.id!==id)), ttl)
  },[])

  return (
    <ToastContext.Provider value={{toasts, showToast, setToasts}}>
      {children}
    </ToastContext.Provider>
  )
}

export function useToast(){
  return useContext(ToastContext)
}
