import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {ProjectorReceiver} from './components/ProjectorReceiver.tsx';
import {CustomBackdropProvider} from './context/CustomBackdropContext.tsx';
import {isProjectorWindow} from './utils/projectorSync.ts';
import './index.css';

const projectorMode = isProjectorWindow();

createRoot(document.getElementById('root')!).render(
  <CustomBackdropProvider>
    {projectorMode ? <ProjectorReceiver /> : <App />}
  </CustomBackdropProvider>
);
