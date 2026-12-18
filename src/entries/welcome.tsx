import { createRoot } from 'react-dom/client'
import { Welcome } from '../pages/Welcome'
import '../style.css'
import '../welcome.css'

createRoot(document.getElementById('root')!).render(<Welcome />)
