import React from 'react'

export default class ErrorBoundary extends React.Component{
  constructor(props){
    super(props)
    this.state = { error: null, info: null }
  }
  componentDidCatch(error, info){
    console.error('[ErrorBoundary] caught', error, info)
    this.setState({ error, info })
  }
  render(){
    if(this.state.error){
      return (
        <div style={{padding:20}}>
          <h2>Se ha producido un error en la aplicación</h2>
          <pre style={{whiteSpace:'pre-wrap',color:'#ffb3b3'}}>{String(this.state.error && this.state.error.toString())}</pre>
          <details style={{whiteSpace:'pre-wrap',color:'#cfe8ff'}}>
            {this.state.info && this.state.info.componentStack}
          </details>
        </div>
      )
    }
    return this.props.children
  }
}
