import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import axios from 'axios'
import './index.css'
import App from './App.jsx'

// Configure axios defaults
axios.defaults.baseURL = 'http://localhost:5000/api'

// Add token to all requests if it exists
const token = localStorage.getItem('token')
if (token) {
  axios.defaults.headers.common['Authorization'] = `Bearer ${token}`
}

// Add response interceptor for token expiration
axios.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      window.location.href = '/'
    }
    return Promise.reject(error)
  }
)

// Remove StrictMode in production to prevent double renders
// For development, keep it but be aware of double API calls
createRoot(document.getElementById('root')).render(
  process.env.NODE_ENV === 'production' ? (
    <App />
  ) : (
    <StrictMode>
      <App />
    </StrictMode>
  )
)



// import { StrictMode } from 'react'
// import { createRoot } from 'react-dom/client'
// import axios from 'axios'
// import './index.css'
// import App from './App.jsx'

// // Configure axios defaults
// axios.defaults.baseURL = 'http://localhost:5000/api'

// // Add token to all requests if it exists
// const token = localStorage.getItem('token')
// if (token) {
//   axios.defaults.headers.common['Authorization'] = `Bearer ${token}`
// }

// // Add response interceptor for token expiration
// axios.interceptors.response.use(
//   (response) => response,
//   (error) => {
//     if (error.response?.status === 401) {
//       localStorage.removeItem('token')
//       localStorage.removeItem('user')
//       window.location.href = '/'
//     }
//     return Promise.reject(error)
//   }
// )

// createRoot(document.getElementById('root')).render(
//   <StrictMode>
//     <App />
//   </StrictMode>
// )