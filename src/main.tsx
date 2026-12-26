import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {CustomBackdropProvider} from './context/CustomBackdropContext.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <CustomBackdropProvider>
    <App />
  </CustomBackdropProvider>
);
